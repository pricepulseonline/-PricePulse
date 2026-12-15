// PricePulse Pro payments - Cashfree Payment Gateway (12 Dec 2026). Needs supabase-pay-v1.sql. Deploy with "Verify JWT" OFF
// (Cashfree's webhook has no Supabase login; every site call is checked here with the user's own token).
//
// Secrets (Supabase > Edge Functions > Secrets). NEVER in chat, in the site or in this file:
//   CF_TEST_APP_ID, CF_TEST_SECRET     Cashfree TEST environment keys (sandbox)
//   CF_LIVE_APP_ID, CF_LIVE_SECRET     Cashfree PRODUCTION keys (only when going live)
//   SITE_URL                           optional, default https://price-pulse.in
// Admin > PricePulse Pro > Payments picks ON/OFF and Test/Live (setting "payments"). Admins can pay while it is OFF (testing).
//
// 1) POST {action:"create", offer, method}  (Authorization: the user's token). method = upi / card (picked on our
//      checkout): the Cashfree window shows only that way to pay (order_meta.payment_methods). Unknown = all of them.
//      price + months come from the plan data "membership" (never from the browser) -> order saved (pp_pay_orders)
//      -> Cashfree order -> {ok, order, session, mode}. The site opens the Cashfree window with "session".
//      One payment at a time (oneAtATime): an earlier order paid -> {error:"paid"}, still running -> {error:"pending"},
//      untouched (or our row says failed) -> closed at Cashfree first. Every order ends at Cashfree after 20 minutes.
//      A 2nd paid order is never lost: it adds its months to Pro.
// 0) POST {action:"ping"} -> {ok:true} at once (no login, no database): the checkout page calls it when it opens so the
//      function is awake when Pay is pressed (13 Dec 2026, faster payment start).
// 2) POST {action:"status", order}  (Authorization) -> asks Cashfree for the order; PAID + same amount -> Pro added ONCE
//      (pp_pay_mark_paid) -> {ok, status}. The site calls it when the Cashfree window closes.
// 3) POST .../pp-pay/webhook  (Cashfree) -> signature checked (x-webhook-timestamp + raw body, HMAC-SHA256, base64)
//      -> the same check as 2 (order asked again from Cashfree, amount compared) -> Pro added ONCE. Always answers 200 when signed.
// AUTOPAY (14 Dec 2026, needs supabase-autopay-v1.sql). A Cashfree subscription (mandate, UPI AutoPay or card), plan PERIODIC:
// 4) POST {action:"sub_create", offer, method}  (Authorization) -> pp_autopay_new decides what this account gets:
//      trial  = 1 free month first: Re 1 check (returned by the bank), first charge when the free month ends
//      bonus  = has paid before: the price is taken with the approval, + 1 extra month      plain = the price is taken with the approval
//      then the price is taken by itself every 3 / 12 months (Cashfree runs the schedule and tells the shopper before each charge).
//      -> {ok, sub, session, mode, kind, first_charge_at}. The site opens the Cashfree page with "session"; afterwards Cashfree
//      sends the shopper to pp-pay/return?sub=... (it comes back with a POST), which sends them on to the site (#/pro/paid?sub=...).
// 5) POST {action:"sub_status", sub}  (Authorization) -> asks Cashfree for the subscription; approved + amount as asked ->
//      pp_autopay_activate ONCE -> {ok, status: active / open / pending / failed / expired, kind}.
// 6) POST {action:"sub_cancel"}  (Authorization) -> the mandate is cancelled at Cashfree first, then AutoPay is off here.
// 7) webhook SUBSCRIPTION_* -> the same check as 5; every charge that went through is read from Cashfree and added ONCE
//      (pp_autopay_charge); a failed charge -> mail; cancelled / paused in the UPI app or bank -> AutoPay off / paused here.
// 8) POST {action:"sweep"} (no login; the hourly database job): a renewal that never came -> the mandate is cancelled, AutoPay off.
// 9) POST {action:"sub_probe"} (admins): asks the Cashfree TEST environment whether it takes our 4 kinds of mandate. Nothing is charged.
// One thing at a time: pay once and AutoPay close each other's unfinished windows; an account with AutoPay on can not pay once.
// Mails (supabase-pay-v1.sql + supabase-emails-v1.sql): paid -> receipt at once (the database sends it). A real try that FAILED
//   (webhook PAYMENT_FAILED, or a FAILED payment on the order when the window closes) -> pp_pay_mark_failed queues the
//   "payment failed" mail for 2 minutes later; a 1 minute database job sends it then (pp_email_due_kick). Paid in between = no mail.
//   Window closed without trying (USER_DROPPED / nothing) = order 'failed', no mail.
import { createClient } from "npm:@supabase/supabase-js@2";

type Any = any;
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
  "access-control-allow-methods": "POST, OPTIONS",
};
const out = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json" } });
const env = (k: string) => (globalThis as Any).Deno?.env.get(k) || "";
const db = () => createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const API_VERSION = "2023-08-01";
const SUB_VERSION = "2025-01-01";   // subscriptions (mandates)
const BASE: Record<string, string> = { sandbox: "https://sandbox.cashfree.com/pg", production: "https://api.cashfree.com/pg" };
const KEYS = (e: string) => e === "production" ? { id: env("CF_LIVE_APP_ID"), secret: env("CF_LIVE_SECRET") } : { id: env("CF_TEST_APP_ID"), secret: env("CF_TEST_SECRET") };
// our checkout's choice -> Cashfree payment_methods (the window shows only these)
const METHODS: Record<string, string> = { upi: "upi", card: "cc,dc" };
const site = () => (env("SITE_URL") || "https://price-pulse.in").replace(/\/+$/, "");
const enc = new TextEncoder();
const same = (a: string, b: string) => { if (!a || !b || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const b64 = (u: Uint8Array) => { let x = ""; for (const c of u) x += String.fromCharCode(c); return btoa(x); };
async function hmac64(secret: string, text: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64(new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(text))));
}
async function cf(e: string, method: string, path: string, body?: unknown, version = API_VERSION) {
  const k = KEYS(e);
  if (!k.id || !k.secret) throw new Error(`Cashfree ${e} keys missing`);
  const r = await fetch(BASE[e] + path, {
    method,
    headers: { "content-type": "application/json", "x-api-version": version, "x-client-id": k.id, "x-client-secret": k.secret },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j: Any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Cashfree ${r.status}: ${j?.message || "error"}`);
  return j;
}
async function userFrom(req: Request) {
  const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt) return null;
  const { data, error } = await db().auth.getUser(jwt);
  return error ? null : data?.user || null;
}
// "payments" switch + plan data "membership": read from the settings table, or (fallback) the same RPC the site uses
async function settings(s: Any) {
  const m: Any = {};
  const t = await s.from("pp_site_settings").select("key,value").in("key", ["payments", "membership"]);
  if (!t.error && Array.isArray(t.data) && t.data.length) for (const r of t.data) m[r.key] = r.value;
  if (!m.payments || !m.membership) {
    const r = await s.rpc("pp_public_settings");
    if (r.error && !m.payments) throw new Error("settings read failed: " + (t.error?.message || "") + " / " + r.error.message);
    const d: Any = typeof r.data === "string" ? JSON.parse(r.data) : (r.data || {});
    m.payments = m.payments || d.payments; m.membership = m.membership || d.membership;
  }
  const p = m.payments || {};
  return { pay: { on: p.on === true || p.on === "true", env: p.env === "production" ? "production" : "sandbox", autopay: !(p.autopay === false || p.autopay === "false") }, mem: m.membership || {} };
}

// asks Cashfree for the order, compares with ours, adds Pro once when paid
async function settle(s: Any, orderId: string, payId: string | null, from: string) {
  const { data: o } = await s.from("pp_pay_orders").select("*").eq("order_id", orderId).maybeSingle();
  if (!o) return { ok: false, error: "no order" };
  if (o.applied) return { ok: true, status: "paid" };
  const c: Any = await cf(o.env, "GET", "/orders/" + encodeURIComponent(orderId));
  const st = String(c?.order_status || "");
  if (st === "PAID") {
    if (Number(c.order_amount) !== Number(o.amount) || String(c.order_currency || "INR") !== "INR") {
      await s.from("pp_pay_orders").update({ info: { ...o.info, mismatch: { amount: c.order_amount, currency: c.order_currency } }, updated_at: new Date().toISOString() }).eq("order_id", orderId);
      return { ok: false, error: "amount mismatch" };   // never add Pro for a different amount; Admin sees it
    }
    const { data: r, error } = await s.rpc("pp_pay_mark_paid", { p_order: orderId, p_cf_payment_id: payId, p_info: { by: from, cf_order_id: c.cf_order_id ?? null } });
    if (error) return { ok: false, error: error.message };
    return { ok: true, status: "paid", result: r };
  }
  if (st === "EXPIRED" || st === "TERMINATED") {
    await s.from("pp_pay_orders").update({ status: "expired", updated_at: new Date().toISOString() }).eq("order_id", orderId).eq("status", "created");
    return { ok: true, status: "expired" };
  }
  // not paid. Failed = our webhook said so, or (webhook late / missed) the order has a FAILED payment and nothing still running.
  // open = no payment was tried on it (window closed / Back pressed): the site shows the checkout again at once.
  let failed = o.status === "failed", open = false;
  if (st === "ACTIVE") {
    const pays: Any = await cf(o.env, "GET", "/orders/" + encodeURIComponent(orderId) + "/payments").catch(() => null);
    const all: string[] = (Array.isArray(pays) ? pays : []).map((x: Any) => String(x?.payment_status || ""));
    if (!failed && all.includes("FAILED") && !all.some((x) => x === "SUCCESS" || x === "PENDING")) {
      await s.rpc("pp_pay_mark_failed", { p_order: orderId, p_reason: "payment FAILED (" + from + ")" });
      failed = true;
    }
    open = !failed && Array.isArray(pays) && all.length === 0;
  }
  return { ok: true, status: failed ? "failed" : open ? "open" : "pending" };
}

// ONE payment at a time per account (14 Dec): before a new order, every earlier open order of this account (last 30 min)
// is looked at Cashfree. Paid = Pro added, no new order. A payment still running = wait, no new order (no double charge).
// Nothing paid = the old order is closed at Cashfree, so an old tab / old window can no longer take money on it.
async function oneAtATime(s: Any, uid: string) {
  const since = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  // 'failed' too: a closed window / run-out QR marks our row failed, but at Cashfree the same order can still be paid
  const { data: prev } = await s.from("pp_pay_orders").select("order_id,env").eq("user_id", uid).in("status", ["created", "failed"]).eq("applied", false).gte("created_at", since);
  for (const p of prev || []) {
    const id = encodeURIComponent(p.order_id);
    const c: Any = await cf(p.env, "GET", "/orders/" + id).catch(() => null);
    if (!c) continue;
    if (String(c.order_status) === "PAID") { await settle(s, p.order_id, null, "create"); return { block: "paid", order: p.order_id }; }
    if (String(c.order_status) !== "ACTIVE") continue;
    const pays: Any = await cf(p.env, "GET", "/orders/" + id + "/payments").catch(() => null);
    const list: Any[] = Array.isArray(pays) ? pays : [];
    const st: string[] = list.map((x: Any) => String(x?.payment_status || ""));
    if (st.includes("SUCCESS")) { await settle(s, p.order_id, null, "create"); return { block: "paid", order: p.order_id }; }
    // a QR on screen is already "PENDING" at Cashfree. Started in the last 6 minutes = still open: wait (no double charge).
    // Older = left behind (a QR ends in 5 minutes): closed below, a new payment may start.
    const open = list.some((x: Any) => String(x?.payment_status) === "PENDING" && Date.now() - (Date.parse(x?.payment_time || "") || Date.now()) < 6 * 60 * 1000);
    if (open) return { block: "pending", order: p.order_id };
    await cf(p.env, "PATCH", "/orders/" + id, { order_status: "TERMINATED" }).catch(() => null);
    await s.from("pp_pay_orders").update({ status: "expired", updated_at: new Date().toISOString() }).eq("order_id", p.order_id).in("status", ["created", "failed"]);
  }
  return null;
}

// ------------------------------------------------------------------------------------------------------------------
// AUTOPAY
// ------------------------------------------------------------------------------------------------------------------
const subPath = (id: string) => "/subscriptions/" + encodeURIComponent(id);
// Cashfree wants India time with the offset, e.g. 2027-01-13T10:00:00+05:30
const istIso = (t: number) => new Date(t + 330 * 60 * 1000).toISOString().slice(0, 19) + "+05:30";
// Cashfree answers dates like 2025-06-01T22:14:58+0530 (no colon): -> a time the database takes, or null
const toIso = (v: unknown) => { const t = Date.parse(String(v || "").replace(/([+-]\d{2})(\d{2})$/, "$1:$2")); return isNaN(t) ? null : new Date(t).toISOString(); };
const LIVE = ["active", "paused"];
// a subscription status at Cashfree that ends AutoPay here: [our status, reason]
const DEAD: Record<string, [string, string]> = {
  CUSTOMER_CANCELLED: ["cancelled", "upi-app"], CANCELLED: ["cancelled", "cancelled"], COMPLETED: ["cancelled", "completed"],
  CARD_EXPIRED: ["cancelled", "card"], EXPIRED: ["cancelled", "mandate-ended"], LINK_EXPIRED: ["expired", "never-approved"],
};

// the Cashfree request for one mandate. ONE place: the real one and the probe send the same thing.
function subBody(id: string, n: Any, months: number, method: string, who: { name?: string; email?: string; phone: string }, ret: string, tags: Record<string, string>) {
  const year = months % 12 === 0;
  return {
    subscription_id: id,
    customer_details: { customer_name: who.name || undefined, customer_email: who.email, customer_phone: who.phone },
    plan_details: {
      plan_name: `PricePulse Pro ${months} months`, plan_type: "PERIODIC", plan_currency: "INR",
      plan_amount: Number(n.amount), plan_max_amount: Number(n.amount),
      plan_intervals: year ? months / 12 : months, plan_interval_type: year ? "YEAR" : "MONTH",
      plan_note: `PricePulse Pro, every ${months} months`,
    },
    authorization_details: { authorization_amount: Number(n.auth_amount), authorization_amount_refund: n.auth_refund === true, payment_methods: [method === "card" ? "card" : "upi"] },
    subscription_meta: { return_url: ret, session_id_expiry: istIso(Date.now() + 20 * 60 * 1000) },   // an old tab can never approve it later
    subscription_first_charge_time: istIso(Date.parse(n.first_charge_at)),
    subscription_tags: { psp_note: `PricePulse Pro ${months}M`, ...tags },   // same note as Pay once in the UPI app
  };
}
async function subCreateAtCf(e: string, body: Any) {
  try { return await cf(e, "POST", "/subscriptions", body, SUB_VERSION); }
  catch (err) {
    // the 20 minute window end is an extra safety: if this Cashfree account does not take the field, go on without it
    if (!/session_id_expiry/i.test(String((err as Error).message))) throw err;
    const { session_id_expiry: _x, ...meta } = body.subscription_meta;
    return await cf(e, "POST", "/subscriptions", { ...body, subscription_meta: meta }, SUB_VERSION);
  }
}
// cancel a mandate at Cashfree. true = it can take no money any more (cancelled now, or it was never / is no longer live).
async function cancelAtCf(e: string, id: string) {
  if (e === "sim") return true;   // Admin test mandate: nothing at Cashfree
  try { await cf(e, "POST", subPath(id) + "/manage", { subscription_id: id, action: "CANCEL" }, SUB_VERSION); return true; }
  catch (_e) {
    const c: Any = await cf(e, "GET", subPath(id), undefined, SUB_VERSION).catch(() => null);
    const st = String(c?.subscription_status || "");
    return !!c && !["ACTIVE", "ON_HOLD", "CUSTOMER_PAUSED", "BANK_APPROVAL_PENDING"].includes(st);
  }
}
// windows that were opened and never approved: closed at Cashfree and here, before a new payment of any kind starts
async function closeOpenSubs(s: Any, uid: string) {
  const { data: open } = await s.from("pp_autopay").select("sub_id,env").eq("user_id", uid).eq("status", "created");
  for (const a of open || []) {
    await cancelAtCf(a.env, a.sub_id).catch(() => null);
    await s.from("pp_autopay").update({ status: "expired", ended_at: new Date().toISOString(), end_reason: "replaced", updated_at: new Date().toISOString() }).eq("sub_id", a.sub_id).eq("status", "created");
  }
}
// renewals that never came (charge day passed, Pro ended): the mandate is cancelled so nothing is taken months later
async function sweep(s: Any, uid?: string) {
  const { data: list } = await s.rpc("pp_autopay_lapsed");
  let rows: Any[] = Array.isArray(list) ? list : [];
  if (uid && rows.length) {
    const { data: mine } = await s.from("pp_autopay").select("sub_id").eq("user_id", uid).in("status", LIVE);
    const ids = new Set((mine || []).map((x: Any) => x.sub_id));
    rows = rows.filter((x) => ids.has(x.sub_id));
  }
  let n = 0;
  for (const a of rows) {
    if (!(await cancelAtCf(a.env, a.sub_id))) continue;   // not cancelled at Cashfree = stays on here too; the next run tries again
    await s.rpc("pp_autopay_end", { p_sub: a.sub_id, p_status: "failed", p_reason: "failed" });
    n++;
  }
  return n;
}
// true = this account has AutoPay running (after closing a renewal that never came)
async function hasAutopay(s: Any, uid: string) {
  await sweep(s, uid).catch(() => null);
  const { data } = await s.from("pp_autopay").select("sub_id").eq("user_id", uid).in("status", LIVE).limit(1);
  return !!(data && data.length);
}

// asks Cashfree for the mandate, compares with ours: approved -> AutoPay on ONCE; charges -> added ONCE each; ended -> off here
async function subSettle(s: Any, subId: string, from: string, evt = "", why = "") {
  const { data: a } = await s.from("pp_autopay").select("*").eq("sub_id", subId).maybeSingle();
  if (!a) return { ok: false, error: "no sub" };
  if (a.env === "sim") return { ok: true, status: LIVE.includes(a.status) ? "active" : "expired", kind: a.kind };
  const c: Any = await cf(a.env, "GET", subPath(subId), undefined, SUB_VERSION);
  const st = String(c?.subscription_status || "");
  const au: Any = c?.authorization_details || c?.authorisation_details || {};
  const next = toIso(c?.next_schedule_date);
  let row = String(a.status), approved = !!a.activated_at;

  if (st === "ACTIVE" && !approved && (row === "created" || row === "expired")) {
    const want = a.kind === "trial" ? 1 : Number(a.amount);
    const asked = Number(au?.authorization_amount);
    if (!isNaN(asked) && asked !== want) {   // never switch on for a different amount; Admin sees it
      await s.from("pp_autopay").update({ info: { ...a.info, mismatch: { authorization_amount: au?.authorization_amount } }, updated_at: new Date().toISOString() }).eq("sub_id", subId);
      return { ok: false, error: "amount mismatch" };
    }
    const note: Any = { by: from, cf_sub_id: c?.cf_subscription_id ?? null, payment_id: au?.payment_id != null ? String(au.payment_id) : null };
    if (a.kind !== "trial" && au?.authorization_amount_refund === true) note.warn = "Cashfree says the approval amount is refunded";
    const { data: r, error } = await s.rpc("pp_autopay_activate", { p_sub: subId, p_method: a.method, p_next: next, p_info: note });
    if (error) return { ok: false, error: error.message };
    const on = r?.ok === true && r?.live !== false;
    if (!on) await cancelAtCf(a.env, subId).catch(() => null);   // a 2nd mandate / free month already used: this one is closed
    row = on ? "active" : "cancelled"; approved = r?.ok === true;
    if (c?.cf_subscription_id != null) await s.from("pp_autopay").update({ cf_sub_id: String(c.cf_subscription_id) }).eq("sub_id", subId);
  } else if (st === "ACTIVE" && row === "paused") { await s.rpc("pp_autopay_pause", { p_sub: subId, p_paused: false }); row = "active"; }
  else if (st === "CUSTOMER_PAUSED" && row === "active") { await s.rpc("pp_autopay_pause", { p_sub: subId, p_paused: true }); row = "paused"; }
  else if (DEAD[st] && ["created", "active", "paused"].includes(row)) {
    const [to, reason] = DEAD[st];
    await s.rpc("pp_autopay_end", { p_sub: subId, p_status: row === "created" ? "expired" : to, p_reason: reason });
    row = row === "created" ? "expired" : to;
  }

  let waiting = false;
  const pays: Any = await cf(a.env, "GET", subPath(subId) + "/payments", undefined, SUB_VERSION).catch(() => null);
  const list: Any[] = Array.isArray(pays) ? pays : [];
  if (approved) {
    // every charge that went through (not the approval payment): months are added once per payment, even after AutoPay was switched off
    for (const p of list) {
      if (String(p?.payment_type || "").toUpperCase() === "AUTH" || String(p?.payment_status) !== "SUCCESS") continue;
      const pid = p?.cf_payment_id ?? p?.payment_id;
      if (pid == null) continue;
      const { error } = await s.rpc("pp_autopay_charge", { p_sub: subId, p_pay_id: String(pid), p_amount: Number(p?.payment_amount), p_next: next, p_info: { by: from } });
      if (error) throw new Error(error.message);
    }
    if (/PAYMENT_FAILED/.test(evt) || (st === "ON_HOLD" && /STATUS_CHANGED/.test(evt))) await s.rpc("pp_autopay_failed", { p_sub: subId, p_reason: (why || st).slice(0, 200) });
  } else waiting = list.some((p) => ["PENDING", "INITIALIZED"].includes(String(p?.payment_status)));
  const authFailed = String(au?.authorization_status || "") === "FAILED" || (list.length > 0 && list.every((p) => ["FAILED", "CANCELLED"].includes(String(p?.payment_status))));
  const status = LIVE.includes(row) ? "active"
    : row !== "created" ? (row === "failed" ? "failed" : "expired")
    : st === "BANK_APPROVAL_PENDING" || waiting ? "pending"
    : authFailed ? "failed" : "open";
  return { ok: true, status, kind: a.kind };
}

// admins: does the Cashfree TEST environment take our 4 kinds of mandate? Nothing is charged; each one is cancelled again.
async function subProbe(mem: Any, who: { name?: string; email?: string; phone: string }) {
  const res: Any[] = [];
  const day = 86400000, stamp = Date.now().toString(36).toUpperCase();
  for (const [offer, o] of Object.entries<Any>(mem?.offers || {})) {
    const months = Number(o?.months), amount = Number(o?.price);
    if (!(months > 0) || !(amount > 0)) continue;
    const kinds: [string, Any][] = [
      ["free month first", { amount, auth_amount: 1, auth_refund: true, first_charge_at: new Date(Date.now() + 30 * day).toISOString() }],
      ["pay now + 1 extra month", { amount, auth_amount: amount, auth_refund: false, first_charge_at: new Date(Date.now() + (months + 1) * 30.5 * day).toISOString() }],
    ];
    for (const [kind, n] of kinds) for (const method of ["upi", "card"]) {
      const id = `PPS-PROBE-${stamp}-${res.length}`;
      const body = subBody(id, n, months, method, who, `${site()}/#/pro`, { probe: "1" });
      try {
        const c: Any = await subCreateAtCf("sandbox", body);
        res.push({ offer, kind, method, ok: true, status: c?.subscription_status, session: !!c?.subscription_session_id, first_charge: c?.subscription_first_charge_time, next: c?.next_schedule_date, plan: `${c?.plan_details?.plan_intervals} ${c?.plan_details?.plan_interval_type}`, auth: `${c?.authorization_details?.authorization_amount ?? c?.authorisation_details?.authorization_amount}` });
        await cancelAtCf("sandbox", id).catch(() => null);
      } catch (e) { res.push({ offer, kind, method, ok: false, error: String((e as Error).message || e) }); }
    }
  }
  return res;
}

async function webhook(req: Request) {
  const raw = await req.text();
  const ts = req.headers.get("x-webhook-timestamp") || "", sig = req.headers.get("x-webhook-signature") || "";
  if (!ts || !sig) return out({ ok: false }, 400);
  // signed with the secret of the environment it came from: try test and live
  let good = false;
  for (const e of ["sandbox", "production"]) { const k = KEYS(e); if (k.secret && same(await hmac64(k.secret, ts + raw), sig)) { good = true; break; } }
  if (!good) return out({ ok: false, error: "bad signature" }, 401);
  let j: Any = {};
  try { j = JSON.parse(raw); } catch { return out({ ok: true }); }
  const type = String(j?.type || ""), orderId = String(j?.data?.order?.order_id || ""), payId = j?.data?.payment?.cf_payment_id != null ? String(j.data.payment.cf_payment_id) : null;
  const s = db();
  if (/^SUBSCRIPTION_/.test(type)) {   // AutoPay: the payload only says WHICH mandate; everything else is asked from Cashfree again
    const subId = String(j?.data?.subscription_id || j?.data?.subscription_details?.subscription_id || j?.data?.subscriptionId || "");
    if (!subId.startsWith("PPS-") || subId.startsWith("PPS-PROBE-")) return out({ ok: true, ignored: true });
    try {
      const r: Any = await subSettle(s, subId, "webhook", type, String(j?.data?.failure_details?.failure_reason || j?.data?.payment_remarks || ""));
      if (!r.ok && r.error !== "no sub") console.error("pp-pay sub webhook", subId, type, r.error);
    } catch (e) { console.error("pp-pay sub webhook", subId, String(e)); return out({ ok: false }, 500); }   // 500 = Cashfree retries
    return out({ ok: true });
  }
  if (!orderId.startsWith("PPP-")) return out({ ok: true, ignored: true });   // not a Pro order (e.g. gift cards later)
  try {
    if (/PAYMENT_SUCCESS/.test(type)) await settle(s, orderId, payId, "webhook");
    else if (/PAYMENT_FAILED/.test(type)) {   // a real try that failed: order 'failed' + the mail (once a day per person)
      const { error } = await s.rpc("pp_pay_mark_failed", { p_order: orderId, p_reason: String(j?.data?.payment?.payment_message || j?.data?.error_details?.error_description || type).slice(0, 200) });
      if (error) throw new Error(error.message);
    }
    else if (/PAYMENT_USER_DROPPED/.test(type)) await s.from("pp_pay_orders").update({ status: "failed", updated_at: new Date().toISOString() }).eq("order_id", orderId).eq("status", "created");   // closed without paying: no mail
  } catch (e) { console.error("pp-pay webhook", orderId, String(e)); return out({ ok: false }, 500); }   // 500 = Cashfree retries
  return out({ ok: true });
}

if (typeof (globalThis as Any).Deno !== "undefined") (globalThis as Any).Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  // back from Cashfree's page (15 Dec 2026), AutoPay and Pay once. Cashfree may come back with a POST, which the static site
  // can not take (HTTP 405), so it comes here (GET or POST) and is sent on to the site at once (#/pro/paid checks it there).
  if (/\/return\/?$/.test(new URL(req.url).pathname)) {
    const q = new URL(req.url).searchParams;
    const sub = String(q.get("sub") || "").toUpperCase(), ord = String(q.get("order") || "").toUpperCase();
    const to = /^PPS-[A-Z0-9-]{6,60}$/.test(sub) ? `${site()}/#/pro/paid?sub=${sub}` : /^PPP-[A-Z0-9-]{6,60}$/.test(ord) ? `${site()}/#/pro/paid?order=${ord}` : `${site()}/#/pro`;
    return new Response(null, { status: 303, headers: { location: to, "cache-control": "no-store" } });
  }
  if (req.method !== "POST") return out({ ok: false, error: "POST only" }, 405);
  if (/\/webhook\/?$/.test(new URL(req.url).pathname)) return webhook(req);
  let body: Any = {};
  try { body = await req.json(); } catch { return out({ ok: false, error: "bad json" }, 400); }
  if (body.action === "ping") return out({ ok: true });
  if (body.action === "sweep") { try { return out({ ok: true, ended: await sweep(db()) }); } catch (e) { return out({ ok: false, error: String((e as Error).message || e) }, 500); } }
  const u = await userFrom(req);
  if (!u) return out({ ok: false, error: "sign in" }, 401);
  const s = db();

  if (body.action === "sub_status") {
    const subId = String(body.sub || "").slice(0, 60);
    const { data: a } = await s.from("pp_autopay").select("user_id").eq("sub_id", subId).maybeSingle();
    if (!a || a.user_id !== u.id) return out({ ok: false, error: "no sub" }, 404);
    try { return out(await subSettle(s, subId, "status")); } catch (e) { return out({ ok: false, error: String((e as Error).message || e) }, 502); }
  }

  if (body.action === "sub_cancel") {
    const { data: a } = await s.from("pp_autopay").select("sub_id,env").eq("user_id", u.id).in("status", LIVE).maybeSingle();
    if (!a) return out({ ok: true, none: true });
    // Cashfree first: AutoPay is "off" here only when the mandate really can take no money any more
    if (!(await cancelAtCf(a.env, a.sub_id))) return out({ ok: false, error: "gateway" }, 502);
    const { error } = await s.rpc("pp_autopay_end", { p_sub: a.sub_id, p_status: "cancelled", p_reason: "user" });
    if (error) return out({ ok: false, error: error.message }, 500);
    return out({ ok: true });
  }

  if (body.action === "status") {
    const orderId = String(body.order || "").slice(0, 60);
    const { data: o } = await s.from("pp_pay_orders").select("user_id").eq("order_id", orderId).maybeSingle();
    if (!o || o.user_id !== u.id) return out({ ok: false, error: "no order" }, 404);
    try { return out(await settle(s, orderId, null, "status")); } catch (e) { return out({ ok: false, error: String((e as Error).message || e) }, 502); }
  }

  if (!["create", "sub_create", "sub_probe"].includes(body.action)) return out({ ok: false, error: "unknown action" }, 400);
  // settings, admin check and profile are read at the same time (one wait instead of three)
  let pay: Any, mem: Any;
  const [st, admR, profR] = await Promise.all([
    settings(s).then((x) => ({ x }), (e) => ({ e })),
    s.from("pp_price_admins").select("user_id").eq("user_id", u.id).maybeSingle(),
    s.from("profiles").select("full_name,email,mobile").eq("id", u.id).maybeSingle(),
  ]);
  if ((st as Any).e) return out({ ok: false, error: "setup", detail: String(((st as Any).e as Error).message || (st as Any).e) }, 500);
  ({ pay, mem } = (st as Any).x);
  if (!pay.on && !admR.data) return out({ ok: false, error: "payments off" }, 409);   // admins may test while it is off
  const prof: Any = profR.data;
  const phone = String(prof?.mobile || "").replace(/\D/g, "").slice(-10);
  const who = { name: prof?.full_name || undefined, email: prof?.email || u.email || undefined, phone };
  if (body.action === "sub_probe") {
    if (!admR.data) return out({ ok: false, error: "admin only" }, 403);
    return out({ ok: true, results: await subProbe(mem, { ...who, phone: phone.length === 10 ? phone : "9999999999" }) });
  }
  if (phone.length !== 10) return out({ ok: false, error: "mobile" }, 400);   // Cashfree needs a phone: the site asks to complete the profile
  const offer = String(body.offer || "");
  const pm = METHODS[String(body.method || "")] || "";
  const o: Any = mem?.offers?.[offer];
  const amount = Number(o?.price), months = Number(o?.months);
  if (!o || !(amount > 0) || !(months > 0)) return out({ ok: false, error: "unknown offer" }, 400);
  const sub = body.action === "sub_create";
  if (sub && !pay.autopay) return out({ ok: false, error: "autopay off" }, 409);
  if (sub && !who.email) return out({ ok: false, error: "email" }, 400);
  const busy = await oneAtATime(s, u.id).catch(() => null);
  if (busy) return out({ ok: false, error: busy.block, order: busy.order }, 409);   // paid already / a payment still running
  if (await hasAutopay(s, u.id)) return out({ ok: false, error: "autopay" }, 409);   // AutoPay is on: Pro renews by itself
  await closeOpenSubs(s, u.id).catch(() => null);   // an AutoPay window opened earlier and never approved can not be approved later

  if (sub) {
    const subId = "PPS-" + new Date().toISOString().slice(0, 10).replace(/-/g, "") + "-" + crypto.randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase();
    const method = String(body.method) === "card" ? "card" : "upi";
    const { data: n, error: ne } = await s.rpc("pp_autopay_new", { p_uid: u.id, p_sub: subId, p_offer: offer, p_method: method, p_env: pay.env });
    if (ne) return out({ ok: false, error: "order save failed" }, 500);
    if (!n?.ok) return out({ ok: false, error: n?.why === "has" ? "autopay" : "unknown offer" }, n?.why === "has" ? 409 : 400);
    try {
      const c: Any = await subCreateAtCf(pay.env, subBody(subId, n, Number(n.months), method, who, `${env("SUPABASE_URL")}/functions/v1/pp-pay/return?sub=${subId}`, { offer, kind: String(n.kind) }));
      if (!c?.subscription_session_id) throw new Error("no session");
      await s.from("pp_autopay").update({ cf_sub_id: String(c.cf_subscription_id ?? ""), updated_at: new Date().toISOString() }).eq("sub_id", subId);
      return out({ ok: true, sub: subId, session: c.subscription_session_id, mode: pay.env, kind: n.kind, amount: n.amount, months: n.months, bonus_months: n.bonus_months, first_charge_at: n.first_charge_at });
    } catch (e) {
      const msg = String((e as Error).message || e);
      await s.from("pp_autopay").update({ status: "expired", ended_at: new Date().toISOString(), end_reason: "gateway", info: { create_error: msg }, updated_at: new Date().toISOString() }).eq("sub_id", subId);
      return out({ ok: false, error: "gateway", ...(admR.data ? { detail: msg } : {}) }, 502);
    }
  }
  s.rpc("pp_pay_expire_old").then(() => null, () => null);   // old open orders -> expired; not waited for
  const orderId = "PPP-" + new Date().toISOString().slice(0, 10).replace(/-/g, "") + "-" + crypto.randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase();
  const { error: ie } = await s.from("pp_pay_orders").insert({ order_id: orderId, user_id: u.id, offer, amount, months, env: pay.env, info: pm ? { method: String(body.method) } : {} });
  if (ie) return out({ ok: false, error: "order save failed" }, 500);
  try {
    const c: Any = await cf(pay.env, "POST", "/orders", {
      order_id: orderId,
      order_amount: amount,
      order_currency: "INR",
      order_expiry_time: new Date(Date.now() + 20 * 60 * 1000).toISOString(),   // an old tab can never pay it later (Cashfree default = 30 days)
      customer_details: { customer_id: u.id.replace(/-/g, "").slice(0, 50), customer_phone: phone, customer_email: prof?.email || u.email || undefined, customer_name: prof?.full_name || undefined },
      order_meta: { return_url: `${env("SUPABASE_URL")}/functions/v1/pp-pay/return?order=${orderId}`, notify_url: `${env("SUPABASE_URL")}/functions/v1/pp-pay/webhook`, ...(pm ? { payment_methods: pm } : {}) },
      order_note: `PricePulse Pro ${months}M`,   // the note the UPI app shows (owner 15 Dec 2026: "PricePulse Pro 3M" / "12M")
      order_tags: { offer },
    });
    await s.from("pp_pay_orders").update({ cf_order_id: String(c.cf_order_id ?? ""), updated_at: new Date().toISOString() }).eq("order_id", orderId);
    return out({ ok: true, order: orderId, session: c.payment_session_id, mode: pay.env });
  } catch (e) {
    await s.from("pp_pay_orders").update({ status: "failed", info: { create_error: String((e as Error).message || e) }, updated_at: new Date().toISOString() }).eq("order_id", orderId);
    return out({ ok: false, error: "gateway" }, 502);
  }
});
