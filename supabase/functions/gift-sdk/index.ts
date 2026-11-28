// PricePulse gift cards - partner checkout (Hubble SDK). V1, 22 Nov 2026. Deploy with Verify JWT OFF
// (the partner calls "verify" without a Supabase login; the site call is checked here with the user's own token).
// Secrets (Supabase > Edge Functions > Secrets, never in chat or in the site):
//   HUBBLE_CLIENT_ID, HUBBLE_APP_SECRET  - from Hubble (SDK credentials)
//   HUBBLE_PARTNER_SECRET                - the secret Hubble sends when it checks a login token
// Admin > Wallet & Rewards > Gift cards decides the mode (off / sdk), staging or production, and the brand link.
//
// 1) Site: POST {action:"url", brand:"<our brand id>"} with the user's Authorization header
//    -> {ok:true, url} = partner checkout link with a one-time login token (15 min) for this user.
// 2) Partner: POST {action:"verify", token} with header x-hubble-secret (or x-partner-secret) = HUBBLE_PARTNER_SECRET
//    -> {userId, email, name, phone}. NOTE: confirm the exact field names in Hubble's "SSO Setup" page and adjust USER() below.
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type, x-hubble-secret, x-partner-secret",
  "access-control-allow-methods": "POST, OPTIONS",
};
const out = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json" } });
const BASE: Record<string, string> = { staging: "https://sdk.dev.myhubble.money/", production: "https://sdk.myhubble.money/" };
const env = (k: string) => Deno.env.get(k) || "";
const db = () => createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const newToken = () => [...crypto.getRandomValues(new Uint8Array(32))].map((x) => x.toString(16).padStart(2, "0")).join("");
// equal-time compare, so the secret cannot be guessed by timing
const same = (a: string, b: string) => { if (!a || !b || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
// what we tell the partner about the user (adjust names here if Hubble's SSO page asks for others)
const USER = (row: any, u: any) => ({
  userId: row.user_id,
  email: row.email || u?.email || null,
  name: u?.user_metadata?.full_name || u?.user_metadata?.name || null,
  phone: u?.phone || null,
});

if (typeof Deno !== "undefined") Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return out({ ok: false, error: "POST only" }, 405);
  let body: any = {};
  try { body = await req.json(); } catch { return out({ ok: false, error: "bad json" }, 400); }
  const s = db();

  // ---- partner checks a login token ----
  if (body.action === "verify") {
    const sec = req.headers.get("x-hubble-secret") || req.headers.get("x-partner-secret") || "";
    if (!same(sec, env("HUBBLE_PARTNER_SECRET"))) return out({ ok: false, error: "forbidden" }, 403);
    const token = String(body.token || "").slice(0, 200);
    if (!/^[a-f0-9]{64}$/.test(token)) return out({ ok: false, error: "bad token" }, 400);
    const { data: row } = await s.from("pp_gift_sso").select("*").eq("token", token).maybeSingle();
    if (!row || Date.parse(row.expires_at) < Date.now()) return out({ ok: false, error: "expired" }, 401);
    const { data: ud } = await s.auth.admin.getUserById(row.user_id);
    return out({ ok: true, ...USER(row, ud?.user) });
  }

  // ---- site asks for the checkout link ----
  if (body.action === "url") {
    const auth = req.headers.get("authorization") || "";
    const jwt = auth.replace(/^Bearer\s+/i, "");
    if (!jwt) return out({ ok: false, error: "sign in" }, 401);
    const { data: ud, error: ue } = await s.auth.getUser(jwt);
    const u = ud?.user;
    if (ue || !u) return out({ ok: false, error: "sign in" }, 401);
    const { data: cf, error: ce } = await s.from("pp_gift_config").select("buy_mode,sdk_env,sdk_brand_link").eq("id", 1).maybeSingle();
    if (ce) return out({ ok: false, error: "config read failed: " + ce.message }, 500);
    if (!cf || cf.buy_mode !== "sdk") return out({ ok: false, error: "buying is off (db says: " + (cf ? cf.buy_mode : "no row") + ")" }, 409);
    // Demo (Admin > environment = Demo): our own fake checkout page, no partner, no keys, no money. The site opens gift-demo.html itself.
    if (cf.sdk_env === "demo") return out({ ok: true, url: "demo", env: "demo" });
    const cid = env("HUBBLE_CLIENT_ID"), sec = env("HUBBLE_APP_SECRET");
    if (!cid || !sec) return out({ ok: false, error: "partner keys missing" }, 500);
    // our brand id -> partner brand id (pp_gift_offers.vendor_brand_id)
    let pid = "";
    const brand = String(body.brand || "").slice(0, 80);
    if (brand) {
      const { data: of } = await s.from("pp_gift_offers").select("vendor_brand_id,status").eq("vendor", "hubble").eq("brand_id", brand).eq("status", "ACTIVE").limit(1).maybeSingle();
      if (!of) return out({ ok: false, error: "brand not available" }, 404);
      pid = of.vendor_brand_id;
    }
    // old tokens of this user go, a fresh one is made
    await s.from("pp_gift_sso").delete().lt("expires_at", new Date().toISOString());
    const token = newToken();
    const { error: ie } = await s.from("pp_gift_sso").insert({ token, user_id: u.id, email: u.email, expires_at: new Date(Date.now() + 15 * 60e3).toISOString() });
    if (ie) return out({ ok: false, error: "could not start" }, 500);
    const q = new URLSearchParams({ clientId: cid, appSecret: sec, token });
    const link = cf.sdk_brand_link && pid ? cf.sdk_brand_link.replace("{brand}", encodeURIComponent(pid)) : (BASE[cf.sdk_env] || BASE.staging);
    const url = link + (link.includes("?") ? "&" : "?") + q.toString();
    return out({ ok: true, url, env: cf.sdk_env });
  }
  return out({ ok: false, error: "unknown action" }, 400);
});
