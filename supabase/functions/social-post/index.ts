// PricePulse 4 Dec 2026 · "social-post" Edge Function: posts the Admin "📣 Social posts" pictures to Instagram, Facebook Page and Telegram.
// Linked to: Admin card (admin-ai-v1.js "Social posts") -> this function -> Meta Graph API (System User "PricePulseGuru",
// app "PricePulse Social") + Telegram Bot API (@PricePulseGuruBot) ; tables pp_social_settings + pp_social_queue (supabase-social-v1.sql).
// Replaces the old "telegram-deals" function (Telegram auto deals): delete that one in Supabase > Edge Functions.
//
// Calls (POST JSON):
//   {action:"status"}                       admin: settings + today's/latest queue
//   {action:"save", settings:{...}}         admin: on/off per platform, auto on/off, day schedule
//   {action:"upload", images:[dataURL]}     admin: JPEG pictures -> public bucket pp-product-images/social/... -> URLs
//   {action:"post", item:{...}}             admin: post now (manual 1-click)
//   {action:"queue", items:[{...}]}         admin: put today's planned posts in the queue (auto)
//   {action:"cancel", id}                   admin: cancel one queued post
//   {action:"run"}  (or ?run=1)             cron every 5 min: posts queued items whose time has come (no login needed)
// item = {kind:"post"|"story"|"carousel", images:[url], captions:{ig,fb,tg}, platforms:["ig","fb","tg"], fmt, run_at, checks:[{id,price}]}
// Before any queued post goes out, every product price on it is checked again: if the verified best price changed -> "skipped".
// Secrets: META_TOKEN (System User token, never expires), TELEGRAM_BOT_TOKEN. Deploy with "Verify JWT" OFF (cron calls it).
import { createClient } from "npm:@supabase/supabase-js@2";
const SB = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const META = Deno.env.get("META_TOKEN") || "";
const TG = Deno.env.get("TELEGRAM_BOT_TOKEN") || "";
const GV = "https://graph.facebook.com/v25.0";
const BUCKET = "pp-product-images";
const db = createClient(SB, KEY, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function isAdmin(req: Request) {
  const auth = req.headers.get("authorization") || "";
  if (!auth) return false;
  try {
    const as = createClient(SB, ANON, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data } = await as.rpc("pp_ext_is_admin");
    return data === true;
  } catch { return false; }
}
async function settings() {
  const { data } = await db.from("pp_social_settings").select("*").eq("id", 1).maybeSingle();
  return data || {};
}

/* ---------------- Meta (Instagram + Facebook Page) ---------------- */
async function graph(path: string, params: Record<string, unknown> = {}, method = "POST", token = META) {
  const u = new URL(GV + path);
  let body: string | undefined;
  if (method === "GET") { for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v)); u.searchParams.set("access_token", token); }
  else body = JSON.stringify({ ...params, access_token: token });
  const r = await fetch(u, { method, headers: { "content-type": "application/json" }, body });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error?.message || `Meta HTTP ${r.status}`);
  return j;
}
/* the Page + its Instagram account + a Page token, found once from the System User token and kept in settings */
async function metaIds(s: any) {
  if (s.fb_page_id && s.ig_user_id && s.fb_page_token) return s;
  const me = await graph("/me/accounts", { fields: "id,name,access_token,instagram_business_account" }, "GET");
  const page = (me.data || [])[0];
  if (!page) throw new Error("The Meta token sees no Facebook Page (check System User assets)");
  const upd = { fb_page_id: page.id, fb_page_token: page.access_token, ig_user_id: page.instagram_business_account?.id || "" };
  await db.from("pp_social_settings").update(upd).eq("id", 1);
  return { ...s, ...upd };
}
async function igWait(id: string) {
  for (let i = 0; i < 20; i++) {
    const st = await graph(`/${id}`, { fields: "status_code" }, "GET").catch(() => ({ status_code: "" }));
    if (st.status_code === "FINISHED" || !st.status_code) return;
    if (st.status_code === "ERROR") throw new Error("Instagram could not process the picture");
    await sleep(1500);
  }
}
async function postIG(s: any, it: any) {
  const ig = s.ig_user_id;if (!ig) throw new Error("No Instagram account linked to the Page");
  let creation: string;
  if (it.kind === "carousel") {
    /* all slides at once (one by one ran past the function time limit) */
    const kids: string[] = (await Promise.all(it.images.slice(0, 10).map((url: string) => graph(`/${ig}/media`, { image_url: url, is_carousel_item: true })))).map((c: any) => c.id);
    await Promise.all(kids.map(igWait));
    creation = (await graph(`/${ig}/media`, { media_type: "CAROUSEL", children: kids.join(","), caption: it.captions?.ig || "" })).id;
  } else if (it.kind === "story") creation = (await graph(`/${ig}/media`, { image_url: it.images[0], media_type: "STORIES" })).id;
  else creation = (await graph(`/${ig}/media`, { image_url: it.images[0], caption: it.captions?.ig || "" })).id;
  await igWait(creation);
  const pub = await graph(`/${ig}/media_publish`, { creation_id: creation });
  return pub.id;
}
async function postFB(s: any, it: any) {
  const pg = s.fb_page_id, tk = s.fb_page_token;if (!pg || !tk) throw new Error("No Facebook Page");
  if (it.kind === "story") {
    const ph = await graph(`/${pg}/photos`, { url: it.images[0], published: false }, "POST", tk);
    const st = await graph(`/${pg}/photo_stories`, { photo_id: ph.id }, "POST", tk);
    return st.post_id || st.id || "story";
  }
  if (it.kind === "carousel") {
    const ids: string[] = (await Promise.all(it.images.slice(0, 10).map((url: string) => graph(`/${pg}/photos`, { url, published: false }, "POST", tk)))).map((x: any) => x.id);
    const f = await graph(`/${pg}/feed`, { message: it.captions?.fb || "", attached_media: ids.map((x) => ({ media_fbid: x })) }, "POST", tk);
    return f.id;
  }
  const p = await graph(`/${pg}/photos`, { url: it.images[0], caption: it.captions?.fb || "" }, "POST", tk);
  return p.post_id || p.id;
}

/* ---------------- Telegram (channel) ---------------- */
async function tg(method: string, body: unknown) {
  const r = await fetch(`https://api.telegram.org/bot${TG}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw new Error(j.description || "Telegram error");
  return j.result;
}
async function postTG(s: any, it: any) {
  if (!TG) throw new Error("TELEGRAM_BOT_TOKEN missing");
  const chat = s.tg_chat_id || "@pricepulsealerts", cap = String(it.captions?.tg || "").slice(0, 1024);
  if (it.kind === "story") return "skip (Telegram has no stories)";
  if (it.kind === "carousel") {
    const r = await tg("sendMediaGroup", { chat_id: chat, media: it.images.slice(0, 10).map((u: string, i: number) => ({ type: "photo", media: u, ...(i === 0 ? { caption: cap } : {}) })) });
    return String(r?.[0]?.message_id || "");
  }
  const r = await tg("sendPhoto", { chat_id: chat, photo: it.images[0], caption: cap });
  return String(r.message_id);
}

/* one item to its platforms; returns {ig:{ok,id|error},...} */
async function publish(it: any) {
  let s = await settings();
  const res: Record<string, unknown> = {};
  const want = (it.platforms || []).filter((p: string) => s[`${p}_on`] !== false);
  if (want.some((p: string) => p !== "tg")) { if (!META) return { error: "META_TOKEN missing" }; try { s = await metaIds(s); } catch (e) { return { error: String((e as Error).message) }; } }
  /* the platforms at the same time */
  await Promise.all(want.map(async (p: string) => {
    try { res[p] = { ok: true, id: p === "ig" ? await postIG(s, it) : p === "fb" ? await postFB(s, it) : await postTG(s, it) }; }
    catch (e) { res[p] = { ok: false, error: String((e as Error).message).slice(0, 300) }; }
  }));
  return res;
}
/* every product on the picture must still have the same verified best price */
async function pricesSame(checks: any[]) {
  if (!checks?.length) return true;
  const now = new Date().toISOString();
  const { data } = await db.from("pp_retailer_prices").select("product_id,price,availability").in("product_id", checks.map((c) => c.id)).eq("published", true).gt("expires_at", now);
  const best: Record<string, number> = {};
  for (const r of data || []) { if (r.availability !== "in_stock") continue; const p = Number(r.price); if (!(best[r.product_id] <= p)) best[r.product_id] = p; }
  return checks.every((c) => Math.round(best[c.id]) === Math.round(Number(c.price)));
}
async function runDue() {
  const s = await settings();
  if (!s.auto_on) return { ok: true, auto: "off" };
  const { data: due } = await db.from("pp_social_queue").select("*").eq("status", "queued").lte("run_at", new Date().toISOString()).order("run_at").limit(3);
  const out: unknown[] = [];
  for (const q of due || []) {
    await db.from("pp_social_queue").update({ status: "posting" }).eq("id", q.id);
    if (Date.now() - Date.parse(q.run_at) > 3 * 3600e3) { await db.from("pp_social_queue").update({ status: "skipped", error: "missed by more than 3 hours" }).eq("id", q.id); continue; }
    if (!(await pricesSame(q.checks))) { await db.from("pp_social_queue").update({ status: "skipped", error: "price changed since the picture was made" }).eq("id", q.id); continue; }
    const r: any = await publish(q);
    const okAny = !r.error && Object.values(r).some((x: any) => x?.ok);
    await db.from("pp_social_queue").update({ status: okAny ? "done" : "failed", result: r, error: r.error || null, posted_at: new Date().toISOString() }).eq("id", q.id);
    out.push({ id: q.id, r });
  }
  return { ok: true, posted: out };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = new URL(req.url);
  let body: any = {};
  try { body = req.method === "POST" ? await req.json() : {}; } catch { body = {}; }
  const action = url.searchParams.get("run") ? "run" : String(body.action || "");
  if (action === "run") return json(await runDue());
  if (!(await isAdmin(req))) return json({ ok: false, error: "admin only" }, 403);

  if (action === "status") {
    const s: any = await settings();
    const since = new Date(Date.now() - 2 * 864e5).toISOString();
    const { data: q } = await db.from("pp_social_queue").select("id,created_at,run_at,plan_day,fmt,kind,platforms,images,status,error,result,source,posted_at").gte("run_at", since).order("run_at", { ascending: false }).limit(60);
    return json({ ok: true, settings: { ig_on: s.ig_on, fb_on: s.fb_on, tg_on: s.tg_on, auto_on: s.auto_on, schedule: s.schedule || [], tg_chat_id: s.tg_chat_id, linked: { page: !!s.fb_page_id, ig: !!s.ig_user_id } }, queue: q || [], secrets: { meta: !!META, tg: !!TG } });
  }
  if (action === "save") {
    const x = body.settings || {}, upd: Record<string, unknown> = { updated_at: new Date().toISOString() };
    for (const k of ["ig_on", "fb_on", "tg_on", "auto_on"]) if (typeof x[k] === "boolean") upd[k] = x[k];
    if (Array.isArray(x.schedule)) upd.schedule = x.schedule.slice(0, 12).map((r: any) => ({ time: String(r.time || "").slice(0, 5), fmt: String(r.fmt || "day").slice(0, 12), kind: r.kind === "story" ? "story" : "post", platforms: (Array.isArray(r.platforms) ? r.platforms : []).filter((p: string) => ["ig", "fb", "tg"].includes(p)) })).filter((r: any) => /^\d\d:\d\d$/.test(r.time));
    if (typeof x.tg_chat_id === "string") upd.tg_chat_id = x.tg_chat_id.trim().slice(0, 80);
    const { error } = await db.from("pp_social_settings").update(upd).eq("id", 1);
    return json({ ok: !error, error: error?.message });
  }
  if (action === "upload") {
    const urls: string[] = [];
    const day = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
    for (const d of (body.images || []).slice(0, 12)) {
      const m = /^data:image\/jpeg;base64,(.+)$/.exec(String(d));
      if (!m) return json({ ok: false, error: "pictures must be JPEG" }, 400);
      const buf = Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0));
      const path = `social/${day}/${crypto.randomUUID()}.jpg`;
      const up = await db.storage.from(BUCKET).upload(path, buf, { contentType: "image/jpeg", cacheControl: "31536000" });
      if (up.error) return json({ ok: false, error: up.error.message }, 500);
      urls.push(db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl);
    }
    return json({ ok: true, urls });
  }
  if (action === "post") {
    const it = body.item || {};
    if (!it.images?.length || !it.platforms?.length) return json({ ok: false, error: "nothing to post" }, 400);
    const r: any = await publish(it);
    const okAny = !r.error && Object.values(r).some((x: any) => x?.ok);
    await db.from("pp_social_queue").insert({ run_at: new Date().toISOString(), fmt: it.fmt || "", kind: it.kind, platforms: it.platforms, images: it.images, captions: it.captions || {}, checks: it.checks || [], status: okAny ? "done" : "failed", result: r, error: r.error || null, source: "manual", posted_at: new Date().toISOString() });
    return json({ ok: okAny, result: r });
  }
  if (action === "queue") {
    const rows = (body.items || []).slice(0, 12).map((it: any) => ({ run_at: it.run_at, fmt: it.fmt || "", kind: it.kind, platforms: it.platforms, images: it.images, captions: it.captions || {}, checks: it.checks || [], status: "queued", source: "auto", plan_day: it.plan_day || null }));
    const { error } = await db.from("pp_social_queue").insert(rows);
    return json({ ok: !error, error: error?.message, queued: rows.length });
  }
  if (action === "cancel") {
    const { error } = await db.from("pp_social_queue").update({ status: "cancelled" }).eq("id", Number(body.id)).eq("status", "queued");
    return json({ ok: !error, error: error?.message });
  }
  return json({ ok: false, error: "unknown action" }, 400);
});
