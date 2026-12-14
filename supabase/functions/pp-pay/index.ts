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
async function cf(e: string, method: string, path: string, body?: unknown) {
  const k = KEYS(e);
  if (!k.id || !k.secret) throw new Error(`Cashfree ${e} keys missing`);
  const r = await fetch(BASE[e] + path, {
    method,
    headers: { "content-type": "application/json", "x-api-version": API_VERSION, "x-client-id": k.id, "x-client-secret": k.secret },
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
  return { pay: { on: p.on === true || p.on === "true", env: p.env === "production" ? "production" : "sandbox" }, mem: m.membership || {} };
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
  if (!orderId.startsWith("PPP-")) return out({ ok: true, ignored: true });   // not a Pro order (e.g. gift cards later)
  const s = db();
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
  if (req.method !== "POST") return out({ ok: false, error: "POST only" }, 405);
  if (/\/webhook\/?$/.test(new URL(req.url).pathname)) return webhook(req);
  let body: Any = {};
  try { body = await req.json(); } catch { return out({ ok: false, error: "bad json" }, 400); }
  if (body.action === "ping") return out({ ok: true });
  const u = await userFrom(req);
  if (!u) return out({ ok: false, error: "sign in" }, 401);
  const s = db();

  if (body.action === "status") {
    const orderId = String(body.order || "").slice(0, 60);
    const { data: o } = await s.from("pp_pay_orders").select("user_id").eq("order_id", orderId).maybeSingle();
    if (!o || o.user_id !== u.id) return out({ ok: false, error: "no order" }, 404);
    try { return out(await settle(s, orderId, null, "status")); } catch (e) { return out({ ok: false, error: String((e as Error).message || e) }, 502); }
  }

  if (body.action !== "create") return out({ ok: false, error: "unknown action" }, 400);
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
  const offer = String(body.offer || "");
  const pm = METHODS[String(body.method || "")] || "";
  const o: Any = mem?.offers?.[offer];
  const amount = Number(o?.price), months = Number(o?.months);
  if (!o || !(amount > 0) || !(months > 0)) return out({ ok: false, error: "unknown offer" }, 400);
  const prof: Any = profR.data;
  const phone = String(prof?.mobile || "").replace(/\D/g, "").slice(-10);
  if (phone.length !== 10) return out({ ok: false, error: "mobile" }, 400);   // Cashfree needs a phone: the site asks to complete the profile
  const busy = await oneAtATime(s, u.id).catch(() => null);
  if (busy) return out({ ok: false, error: busy.block, order: busy.order }, 409);   // paid already / a payment still running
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
      order_meta: { return_url: `${site()}/#/pro/paid?order=${orderId}`, notify_url: `${env("SUPABASE_URL")}/functions/v1/pp-pay/webhook`, ...(pm ? { payment_methods: pm } : {}) },
      order_note: `PricePulse Pro ${months} months`,
      order_tags: { offer },
    });
    await s.from("pp_pay_orders").update({ cf_order_id: String(c.cf_order_id ?? ""), updated_at: new Date().toISOString() }).eq("order_id", orderId);
    return out({ ok: true, order: orderId, session: c.payment_session_id, mode: pay.env });
  } catch (e) {
    await s.from("pp_pay_orders").update({ status: "failed", info: { create_error: String((e as Error).message || e) }, updated_at: new Date().toISOString() }).eq("order_id", orderId);
    return out({ ok: false, error: "gateway" }, 502);
  }
});
