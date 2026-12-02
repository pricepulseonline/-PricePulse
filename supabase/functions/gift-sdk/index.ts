// PricePulse gift cards - partner checkout (Hubble SDK). V6, 2 Dec 2026 (JWT SSO + webhook + store API sync + fresh rate/amounts + card codes + one row per order). Deploy with Verify JWT OFF
// (Hubble's webhook has no Supabase login; the site call is checked here with the user's own token).
// Secrets (Supabase > Edge Functions > Secrets, never in chat or in the site):
//   HUBBLE_CLIENT_ID, HUBBLE_APP_SECRET - SDK credentials (staging and production are different)
//   HUBBLE_JWT_PRIVATE_KEY              - our RSA private key (PEM). Its public key is uploaded in Hubble's Integration Portal
//   HUBBLE_WEBHOOK_SECRET               - from Hubble, checks the X-Verify signature of webhooks
//   GIFT_CODE_KEY                       - any long random text (32+ characters); locks the card number + PIN we keep for the shopper
//   GIFT_SYNC_KEY                       - any long random text; the daily Cron job sends it in header x-sync-key
// Admin > Wallet & Rewards > Gift cards decides the mode (off / sdk) and the environment (staging / production / demo).
//
// 1) Site: POST {action:"url", brand:"<our brand id>", amount} with the user's Authorization header
//    -> {ok:true, url} = Hubble checkout link with a fresh login JWT (RS256, 60 s). No mobile -> {ok:false, error:"mobile"}.
// 2) Hubble: POST .../gift-sdk/webhook with header X-Verify (Base64 HMAC-SHA256 of the raw body)
//    transaction -> order status in pp_gift_orders; brand event -> pp_gift_offers. Voucher codes/PINs are NEVER stored.
//    USER_DISCOUNT_UPDATED -> user_disc (User %, what the site shows), PARTNER_DISCOUNT_UPDATED -> buy_disc (Client %),
//    BRAND_DISABLED -> INACTIVE, NEW_BRAND_CREATED -> brand sync.
// 3) Sync: POST .../gift-sdk/sync (daily Cron with x-sync-key, or Admin "Sync from Hubble" with an admin login)
//    -> Hubble public store API (header X-CLIENT-ID = HUBBLE_CLIENT_ID, no login) -> every ACTIVE brand with OUR User %
//    -> pp_gift_hubble_upsert: new brands added, User % updated, missing ones hidden.
// 4) Rate: POST {action:"rate", brand:"<our brand id>"} (no login) -> fresh User %, min/max from Hubble voucher-product,
//    saved to pp_gift_offers only in production (staging rates are test data). The brand page calls it before Buy.
// 5) Codes: POST {action:"codes", ref} with the user's Authorization -> that user's own card number + PIN (AES-GCM, key GIFT_CODE_KEY).
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
  "access-control-allow-methods": "POST, OPTIONS",
};
const out = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json" } });
const BASE: Record<string, string> = { staging: "https://sdk.dev.myhubble.money/", production: "https://sdk.myhubble.money/" };
const env = (k: string) => Deno.env.get(k) || "";
const db = () => createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const enc = new TextEncoder();
// equal-time compare, so a signature cannot be guessed by timing
const same = (a: string, b: string) => { if (!a || !b || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const b64 = (u: Uint8Array) => { let x = ""; for (const c of u) x += String.fromCharCode(c); return btoa(x); };
const b64u = (u: Uint8Array | string) => b64(typeof u === "string" ? enc.encode(u) : u).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

// ---- JWT (RS256). Key from the Mac's openssl may be PKCS#1 ("BEGIN RSA PRIVATE KEY") or PKCS#8; WebCrypto needs PKCS#8 ----
const derLen = (n: number) => n < 128 ? [n] : n < 256 ? [0x81, n] : n < 65536 ? [0x82, n >> 8, n & 255] : [0x83, n >> 16, (n >> 8) & 255, n & 255];
function pkcs8(pem: string): Uint8Array {
  const rsa = /BEGIN RSA PRIVATE KEY/.test(pem);
  const raw = Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, "").replace(/\\n/g, "").replace(/\s+/g, "")), (c) => c.charCodeAt(0));
  if (!rsa) return raw;
  const head = [0x02, 0x01, 0x00, 0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00, 0x04, ...derLen(raw.length)];
  const all = new Uint8Array([0x30, ...derLen(head.length + raw.length), ...head]);
  const res = new Uint8Array(all.length + raw.length); res.set(all); res.set(raw, all.length); return res;
}
let KEY: CryptoKey | null = null;
async function signJwt(claims: Record<string, unknown>) {
  KEY ||= await crypto.subtle.importKey("pkcs8", pkcs8(env("HUBBLE_JWT_PRIVATE_KEY")), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const data = b64u(JSON.stringify({ alg: "RS256", typ: "JWT" })) + "." + b64u(JSON.stringify(claims));
  return data + "." + b64u(new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", KEY, enc.encode(data))));
}
async function hmac(body: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode(env("HUBBLE_WEBHOOK_SECRET")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64(new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(body))));
}
const STATUS: Record<string, string> = { COMPLETED: "delivered", FAILED: "failed", REVERSED: "refunded" };

// ---- brand sync + fresh rate: Hubble public store API (X-CLIENT-ID only). discountPercentage there = our User % ----
const API: Record<string, string> = { staging: "https://api.dev.myhubble.money", production: "https://api.myhubble.money" };
async function apiBase(s: any) { const { data: cf } = await s.from("pp_gift_config").select("sdk_env").eq("id", 1).maybeSingle(); return API[cf?.sdk_env] || API.staging; }
const hget = (base: string, path: string) => fetch(base + path, { headers: { "X-CLIENT-ID": env("HUBBLE_CLIENT_ID"), "X-REQUEST-ID": crypto.randomUUID() } });
const num = (v: any) => v != null && v !== "" && isFinite(Number(v)) ? Number(v) : null;
export const storeItem = (p: any) => {
  const vp = p.voucherProduct || {};
  return { vid: String(p.id || ""), name: String(vp.title || ""), status: vp.status, user_disc: num(vp.discountPercentage ?? vp.rewardDetails?.[0]?.discountPercentage),
    thumb: vp.iconImageUrl || "", logo: vp.sqLogoUrl || vp.logoUrl || "" };
};
async function syncBrands(s: any) {
  if (!env("HUBBLE_CLIENT_ID")) return { ok: false, error: "HUBBLE_CLIENT_ID missing" };
  const base = await apiBase(s), all: any[] = [];
  for (let pg = 0; pg < 40; pg++) {
    const r = await hget(base, "/v3/store/products/search?pageNo=" + pg + "&limit=100");
    const j: any = await r.json().catch(() => null);
    if (!r.ok || !j) return { ok: false, error: "Hubble store list failed (" + r.status + ", page " + pg + ")" };
    const got = (j.data || []).flatMap((d: any) => d.products || []).filter((p: any) => p.type === "VOUCHER");
    all.push(...got);
    if (!got.length || !j.nextCursor) break;
  }
  // guard (1 Dec): staging once gave Hubble's own default list (380) instead of ours (470) -> 210 hidden, 117 added, % overwritten.
  // Apply only when the list matches ours: at least 90% of our ACTIVE brands present and at most 10% unknown ids. Else nothing is written.
  const { data: mine } = await s.from("pp_gift_offers").select("vendor_brand_id,status").eq("vendor", "hubble");
  const act = new Set((mine || []).filter((o: any) => o.status === "ACTIVE").map((o: any) => o.vendor_brand_id)), known = new Set((mine || []).map((o: any) => o.vendor_brand_id));
  const ids = all.map((p: any) => String(p.id || "")), hit = ids.filter((i) => act.has(i)).length, unk = ids.filter((i) => !known.has(i)).length;
  if (act.size && (hit < act.size * 0.9 || unk > ids.length * 0.1)) return { ok: false, error: "Hubble list does not match ours (" + ids.length + " in list, " + hit + " of our " + act.size + " active found, " + unk + " unknown). Nothing changed." };
  const { data, error } = await s.rpc("pp_gift_hubble_upsert", { p_items: all.map(storeItem), p_full: true, p_source: "store-api" });
  if (error) return { ok: false, error: error.message };
  return data;
}
async function freshRate(s: any, brand: string) {
  const { data: of } = await s.from("pp_gift_offers").select("vendor_brand_id,user_disc,min_value,max_value,status").eq("vendor", "hubble").eq("brand_id", brand).limit(1).maybeSingle();
  if (!of) return { ok: false, error: "brand not found" };
  const r = await hget(await apiBase(s), "/v1/store/products/voucher-product/" + encodeURIComponent(of.vendor_brand_id));
  const v: any = await r.json().catch(() => null);
  if (!r.ok || !v?.externalId) return { ok: true, fresh: false, user_disc: of.user_disc, min: of.min_value, max: of.max_value, status: of.status };
  const ac = v.amountConditions || {}, ud = num(v.rewardDetails?.[0]?.discountPercentage);
  const st = String(v.status || "").toUpperCase() === "ACTIVE" ? "ACTIVE" : "INACTIVE";
  const row: Record<string, unknown> = { status: st, synced_at: new Date().toISOString(), updated_at: new Date().toISOString() };
  if (ud != null) row.user_disc = ud; if (num(ac.minAmount) != null) row.min_value = num(ac.minAmount); if (num(ac.maxAmount) != null) row.max_value = num(ac.maxAmount);
  const { data: cf } = await s.from("pp_gift_config").select("sdk_env").eq("id", 1).maybeSingle();
  if (cf?.sdk_env === "production") await s.from("pp_gift_offers").update(row).eq("vendor", "hubble").eq("vendor_brand_id", of.vendor_brand_id);  // staging = shown only, never saved
  // V6: the partner's fixed amounts too (empty = any amount between min and max), so the site never offers an amount the partner refuses
  const dn = Array.isArray(ac.denominations) ? ac.denominations.map(num).filter((x: any) => x != null && x > 0) : [];
  return { ok: true, fresh: true, user_disc: ud ?? of.user_disc, min: num(ac.minAmount) ?? of.min_value, max: num(ac.maxAmount) ?? of.max_value, denoms: dn, status: st };
}
// ---- card codes: locked with AES-GCM before they reach the database; only the order's own user can open them ----
let CK: CryptoKey | null = null;
async function codeKey() { CK ||= await crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", enc.encode(env("GIFT_CODE_KEY"))), "AES-GCM", false, ["encrypt", "decrypt"]); return CK; }
async function lockCodes(v: any[]) {
  if (!env("GIFT_CODE_KEY")) return null;
  const list = v.map((x) => ({ n: String(x.cardNumber ?? x.voucherCode ?? x.code ?? ""), p: String(x.cardPin ?? x.pin ?? ""), t: x.validTill ?? null, a: x.amount ?? null })).filter((x) => x.n);
  if (!list.length) return null;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await codeKey(), enc.encode(JSON.stringify(list))));
  return b64(iv) + "." + b64(ct);
}
async function openCodes(t: string) {
  const [a, b] = String(t || "").split("."); if (!a || !b) return null;
  const un = (x: string) => Uint8Array.from(atob(x), (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: un(a) }, await codeKey(), un(b))));
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function webhook(req: Request) {
  const raw = await req.text();
  if (!env("HUBBLE_WEBHOOK_SECRET") || !same(req.headers.get("x-verify") || "", await hmac(raw))) return out({ ok: false, error: "bad signature" }, 401);
  let b: any = {};
  try { b = JSON.parse(raw); } catch { return out({ ok: false, error: "bad json" }, 400); }
  const s = db();
  // brand events: User % and Client % are kept apart (SDK shows only User %)
  if (b.event) {
    const d = b.details || {}, id = String(d.id || d.brandId || d.productId || ""), now = new Date().toISOString();
    const pct = (...k: string[]) => { for (const x of k) if (d[x] != null && d[x] !== "" && isFinite(Number(d[x]))) return Number(d[x]); return null; };
    const set = (row: Record<string, unknown>) => s.from("pp_gift_offers").update({ ...row, updated_at: now }).eq("vendor", "hubble").eq("vendor_brand_id", id);
    let did = "";
    if (b.event === "NEW_BRAND_CREATED") { const r: any = await syncBrands(s); did = r.ok ? "sync +" + r.added : "sync failed: " + r.error; }
    else if (id && b.event === "USER_DISCOUNT_UPDATED") { const v = pct("userDiscount", "userDiscountPercentage", "discountPercentage", "discount"); if (v != null) { await set({ user_disc: v }); did = "user " + v; } }
    else if (id && b.event === "PARTNER_DISCOUNT_UPDATED") { const v = pct("partnerDiscount", "clientDiscount", "clientDiscountPercentage", "discountPercentage", "discount"); if (v != null) { await set({ buy_disc: v }); did = "client " + v; } }
    else if (id && b.event === "BRAND_DISABLED") { await set({ status: "INACTIVE" }); did = "off"; }
    console.log("[gift hook] brand", b.event, id, did || "no change", did ? "" : JSON.stringify(d).slice(0, 300));
    return out({ ok: true });
  }
  // API-style "brand updated" (id + status, no order): Hubble switched a brand on or off
  if (!b.transactionReferenceId && b.id && b.status) {
    const st = String(b.status).toUpperCase() === "ACTIVE" ? "ACTIVE" : "INACTIVE";
    await s.from("pp_gift_offers").update({ status: st, updated_at: new Date().toISOString() }).eq("vendor", "hubble").eq("vendor_brand_id", String(b.id));
    console.log("[gift hook] brand status", b.id, st);
    return out({ ok: true });
  }
  // transaction events (Hubble may retry: same transactionReferenceId = same row)
  const ref = String(b.transactionReferenceId || "").slice(0, 120), st = STATUS[String(b.orderStatus || "").toUpperCase()];
  if (!ref || !st) return out({ ok: true, skipped: true });
  const v = Array.isArray(b.vouchers) ? b.vouchers : [];
  const hook = { status: b.orderStatus, amount: b.amount ?? null, discount: b.discountAmount ?? null, brand: b.brandName ?? null, at: b.timestamp ?? null, cards: v.length, valid_till: v[0]?.validTill ?? null };
  const uid = UUID.test(String(b.userId || "")) ? String(b.userId) : "";
  // brand: voucher's brandId, else the order's own brand/product id, else the brand name (vouchers can be missing while the card is still being made)
  const pbid = String(v[0]?.brandId || v[0]?.productId || b.brandId || b.productId || "");
  let brand = "";
  if (pbid) { const { data: of } = await s.from("pp_gift_offers").select("brand_id").eq("vendor", "hubble").eq("vendor_brand_id", pbid).limit(1).maybeSingle(); brand = of?.brand_id || ""; }
  if (!brand && b.brandName) { const { data: br } = await s.from("pp_gift_brands").select("id").ilike("name", String(b.brandName)).limit(1).maybeSingle(); brand = br?.id || ""; }
  let { data: row } = await s.from("pp_gift_orders").select("id,info,ref,brand_id").eq("ref", ref).limit(1).maybeSingle();
  // the site logged the order first with its own reference -> latest unconfirmed order of this user (last 2 h)
  if (!row && uid) {
    let q = s.from("pp_gift_orders").select("id,info,ref,brand_id").eq("user_id", uid).eq("status", "reported").not("ref", "like", "DEMO-%").is("info->hook", null).gte("created_at", new Date(Date.now() - 2 * 3600e3).toISOString());
    if (brand) q = q.eq("brand_id", brand);
    ({ data: row } = await q.order("created_at", { ascending: false }).limit(1).maybeSingle());
  }
  const pay = b.amount != null && b.discountAmount != null ? Number(b.amount) - Number(b.discountAmount) : null;
  const codes = st === "delivered" && v.length ? await lockCodes(v).catch((e) => { console.log("[gift hook] code lock failed", ref, (e as Error).message); return null; }) : null;
  if (st === "delivered" && !codes) console.log("[gift hook] delivered without code", ref, "cards:", v.length, "voucher keys:", v[0] ? Object.keys(v[0]).filter((k) => !/pin|cardnumber|code/i.test(k)).join(",") : "none", "key set:", !!env("GIFT_CODE_KEY"));
  if (row) {
    const info = { ...(row.info || {}), hook, ...(row.ref && row.ref !== ref ? { site_ref: row.ref } : {}) };
    const { error } = await s.from("pp_gift_orders").update({ status: st, ref, info, ...(pay != null ? { pay } : {}), ...(b.amount != null ? { amount: b.amount } : {}), ...(codes ? { codes_enc: codes } : {}), ...(brand && String(row.brand_id || "").startsWith("hubble:") ? { brand_id: brand } : {}) }).eq("id", row.id);
    if (error) { console.log("[gift hook] update failed", ref, error.message); return out({ ok: false, error: error.message }, 500); }
  } else if (uid) {
    // brand not known yet = still save the order (My orders + Admin count); brand_id shows Hubble's name until a later event fills it
    const { error } = await s.from("pp_gift_orders").insert({ user_id: uid, brand_id: brand || "hubble:" + String(b.brandName || pbid || "unknown").slice(0, 60), amount: b.amount ?? null, pay, mode: "sdk", status: st, ref, info: { hook }, ...(codes ? { codes_enc: codes } : {}) });
    if (error) { console.log("[gift hook] insert failed", ref, error.message); return out({ ok: false, error: error.message }, 500); }
  }
  // V6: the site may have saved the same purchase at the same moment -> one row (the partner's), see pp_gift_order_merge
  if (uid) { const { error: me } = await s.rpc("pp_gift_order_merge", { p_user: uid }); if (me) console.log("[gift hook] merge failed", ref, me.message); } else console.log("[gift hook] no match", ref, b.orderStatus, "keys:", Object.keys(b).join(","), "user:", String(b.userId || "").slice(0, 8), "voucher keys:", v[0] ? Object.keys(v[0]).filter((k) => !/pin|cardnumber|code/i.test(k)).join(",") : "none");
  return out({ ok: true });
}

if (typeof Deno !== "undefined") Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return out({ ok: false, error: "POST only" }, 405);
  const path = new URL(req.url).pathname;
  if (/\/webhook\/?$/.test(path)) return webhook(req);
  if (/\/sync\/?$/.test(path)) {
    const key = req.headers.get("x-sync-key") || "", jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    let ok = !!env("GIFT_SYNC_KEY") && same(key, env("GIFT_SYNC_KEY"));
    if (!ok && jwt) { const { data } = await createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { auth: { persistSession: false }, global: { headers: { Authorization: "Bearer " + jwt } } }).rpc("pp_ext_is_admin"); ok = data === true; }
    if (!ok) return out({ ok: false, error: "not allowed" }, 401);
    const r: any = await syncBrands(db());
    return out(r, r.ok ? 200 : 502);
  }
  let body: any = {};
  try { body = await req.json(); } catch { return out({ ok: false, error: "bad json" }, 400); }
  if (body.action === "rate") return out(await freshRate(db(), String(body.brand || "").slice(0, 80)));
  if (body.action === "codes") {
    const s = db(), jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: ud } = jwt ? await s.auth.getUser(jwt) : { data: null };
    const uid = ud?.user?.id; if (!uid) return out({ ok: false, error: "sign in" }, 401);
    let q = s.from("pp_gift_orders").select("id,ref,status,codes_enc,info,brand_id,created_at").eq("user_id", uid);
    q = body.id ? q.eq("id", Number(body.id)) : q.eq("brand_id", String(body.brand || "")).gte("created_at", new Date(Date.now() - 2 * 3600e3).toISOString());
    const { data: o } = await q.order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!o) return out({ ok: true, status: "none" });
    if (!o.codes_enc) return out({ ok: true, status: o.status, id: o.id });
    try { return out({ ok: true, status: o.status, id: o.id, cards: await openCodes(o.codes_enc), till: o.info?.hook?.valid_till ?? null }); }
    catch { return out({ ok: false, error: "code key changed" }, 500); }
  }
  if (body.action !== "url") return out({ ok: false, error: "unknown action" }, 400);

  // ---- site asks for the checkout link ----
  const s = db();
  const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt) return out({ ok: false, error: "sign in" }, 401);
  const { data: ud, error: ue } = await s.auth.getUser(jwt);
  const u = ud?.user;
  if (ue || !u) return out({ ok: false, error: "sign in" }, 401);
  const { data: cf, error: ce } = await s.from("pp_gift_config").select("buy_mode,sdk_env").eq("id", 1).maybeSingle();
  if (ce) return out({ ok: false, error: "config read failed: " + ce.message }, 500);
  if (!cf || cf.buy_mode !== "sdk") return out({ ok: false, error: "buying is off (db says: " + (cf ? cf.buy_mode : "no row") + ")" }, 409);
  // Demo (Admin > environment = Demo): our own fake checkout page, no partner, no keys, no money. The site opens gift-demo.html itself.
  if (cf.sdk_env === "demo") return out({ ok: true, url: "demo", env: "demo" });
  const cid = env("HUBBLE_CLIENT_ID"), sec = env("HUBBLE_APP_SECRET");
  if (!cid || !sec || !env("HUBBLE_JWT_PRIVATE_KEY")) return out({ ok: false, error: "partner keys missing" }, 500);
  // our brand id -> partner brand id
  let pid = "";
  const brand = String(body.brand || "").slice(0, 80);
  if (brand) {
    const { data: of } = await s.from("pp_gift_offers").select("vendor_brand_id").eq("vendor", "hubble").eq("brand_id", brand).eq("status", "ACTIVE").limit(1).maybeSingle();
    if (!of) return out({ ok: false, error: "brand not available" }, 404);
    pid = of.vendor_brand_id;
  }
  // Hubble needs the 10-digit mobile (profile has +91XXXXXXXXXX)
  const { data: pr } = await s.from("profiles").select("full_name,mobile").eq("id", u.id).maybeSingle();
  const phone = String(pr?.mobile || u.phone || "").replace(/\D/g, "").slice(-10);
  if (!/^[6-9]\d{9}$/.test(phone)) return out({ ok: false, error: "mobile" });
  const iat = Math.floor(Date.now() / 1000);
  let token = "";
  try {
    token = await signJwt({ sub: u.id, iss: cid, iat, exp: iat + 60, phoneNumber: phone, ...(pr?.full_name ? { name: pr.full_name } : {}), ...(u.email ? { email: u.email } : {}) });
  } catch (e) { return out({ ok: false, error: "key error: " + (e as Error).message }, 500); }
  const q = new URLSearchParams({ clientId: cid, appSecret: sec, token });
  const amt = Math.round(Number(body.amount) || 0);
  if (pid) { if (amt > 0 && amt <= 10000) { q.set("amount", String(amt)); q.set("skipToPayment", "true"); } q.set("showBackButton", "true"); q.set("exitOnBack", "true"); }
  const url = (BASE[cf.sdk_env] || BASE.staging) + (pid ? "buy/" + encodeURIComponent(pid) : "") + "?" + q.toString();
  return out({ ok: true, url, env: cf.sdk_env });
});
