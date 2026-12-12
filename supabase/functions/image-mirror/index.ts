// PricePulse 4 Dec 2026: product photos on PricePulse's own storage (fast load, no broken photo when a store changes its link)
// + a quality check so the product page gallery (max 4 pictures) shows only clear, real product photos, each once.
//
// What it copies: every catalog product photo (pp_catalog_products: image_url, live_image_url, metadata.site_images primary/secondary)
// and the store photos the extension reads (pp_ext_product_details.images, the product page gallery).
// Each photo is checked first:
//   small  = shorter side under 450 px (looks blurry when shown big)          -> not copied, the gallery skips it
//   banner = more than 3x wider than tall (or taller than wide): an offer strip -> not copied, the gallery skips it
//            (a square offer picture with text on it can NOT be told apart from a product photo without AI)
//   dup    = same picture (same bytes) as one already copied                  -> points to that copy (the gallery shows it once)
//   ok     = copied to the public bucket "pp-product-images" (mirror/...), original URL -> our URL in pp_image_mirror
// Amazon photos are NEVER copied (Amazon Associates rules: show Amazon images from Amazon).
//
// It runs by itself: database triggers (supabase-image-mirror-v1.sql) call it the moment a photo is saved or changed
// (Admin, extension, API - any source):  {"product_id": "..."}  or  {"urls": ["...", ...]}.
// Without a body it goes through ALL products (first fill / repair), for up to ~120 s per call; call again while "left" > 0.
//   .../functions/v1/image-mirror?dry=1  = list what it would check, change nothing.   (JWT verification OFF)
// Secrets: none of its own. SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are there by default.
import { createClient } from "npm:@supabase/supabase-js@2";
const SB = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const BUCKET = "pp-product-images";
const BUDGET_MS = 120_000;
const MIN_SIDE = 450;
const MAX_RATIO = 3.0; /* real product shots go up to ~2.9:1 (keyboard, phone side view, laptop); offer strips are 3:1 or more */
const db = createClient(SB, KEY, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const NEVER = /(^|\.)amazon\.|media-amazon\.com|ssl-images-amazon\.com|images-amazon\.com|amzn\.to/i;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

async function sha1(d: string | Uint8Array) {
  const b = typeof d === "string" ? new TextEncoder().encode(d) : d;
  const h = await crypto.subtle.digest("SHA-1", b);
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
/* width x height straight from the file header (PNG, JPEG, WebP) */
function size(b: Uint8Array): [number, number] | null {
  if (b[0] === 0x89 && b[1] === 0x50) return [(b[16] << 24) | (b[17] << 16) | (b[18] << 8) | b[19], (b[20] << 24) | (b[21] << 16) | (b[22] << 8) | b[23]];
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1], len = (b[i + 2] << 8) | b[i + 3];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [(b[i + 7] << 8) | b[i + 8], (b[i + 5] << 8) | b[i + 6]];
      i += 2 + len;
    }
    return null;
  }
  if (b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) {
    const t = String.fromCharCode(b[12], b[13], b[14], b[15]);
    if (t === "VP8 ") return [((b[27] << 8) | b[26]) & 0x3fff, ((b[29] << 8) | b[28]) & 0x3fff];
    if (t === "VP8L") { const v = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; }
    if (t === "VP8X") return [1 + (b[24] | (b[25] << 8) | (b[26] << 16)), 1 + (b[27] | (b[28] << 8) | (b[29] << 16))];
  }
  return null;
}
function mainPhotos(p: any): string[] {
  const si = p?.metadata?.site_images || {};
  return [p.image_url, p.live_image_url, si?.primary?.url, si?.secondary?.url].map((u) => String(u || "").trim());
}
async function storePhotos(pid: string): Promise<string[]> {
  try {
    const { data: d, error } = await db.rpc("pp_ext_details_public", { p_product_id: pid });
    if (error) return [];
    return Array.isArray(d?.images) ? d.images.map((u: unknown) => String(u || "").trim()) : [];
  } catch { return []; }
}
async function save(row: Record<string, unknown>) {
  const { error } = await db.from("pp_image_mirror").upsert(row, { onConflict: "src_url" });
  return !error;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const t0 = Date.now();
  const dry = new URL(req.url).searchParams.get("dry") === "1";
  let body: any = {};
  try { body = (await req.json()) || {}; } catch { /* no body = all products */ }
  const own = new URL(SB).host;
  let urls: string[] = [];
  if (Array.isArray(body.urls)) urls = body.urls.map((u: unknown) => String(u || "").trim());
  else {
    let q = db.from("pp_catalog_products").select("product_id,image_url,live_image_url,metadata").in("status", ["active", "tracking"]);
    if (body.product_id) q = q.eq("product_id", String(body.product_id));
    const { data: prods, error: pe } = await q;
    if (pe) return json({ error: "products: " + pe.message }, 500);
    for (const p of prods || []) urls.push(...mainPhotos(p), ...(await storePhotos(p.product_id)));
  }
  const rows: any[] = [];
  for (let from = 0; ; from += 1000) { /* past the 1000-row page limit */
    const { data, error } = await db.from("pp_image_mirror").select("src_url,stored_url,content_hash,verdict,width,height").range(from, from + 999);
    if (error) return json({ error: "pp_image_mirror: " + error.message + " (run supabase-image-mirror-v1.sql first)" }, 500);
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  const ratio = (r: any) => (r.width && r.height ? Math.max(r.width / r.height, r.height / r.width) : 0);
  /* tried again: failed ones, and "banner" ones the current rule would now accept */
  const seen = new Set(rows.filter((r: any) => r.verdict !== "fail" && !(r.verdict === "banner" && ratio(r) <= MAX_RATIO)).map((r: any) => r.src_url));
  const byHash = new Map<string, string>(rows.filter((r: any) => r.verdict === "ok" && r.content_hash).map((r: any) => [r.content_hash, r.stored_url]));
  const todo: string[] = [];
  let amazon = 0;
  for (const u of urls) {
    if (!/^https:\/\//i.test(u)) continue;
    let host = "";
    try { host = new URL(u).host; } catch { continue; }
    if (host === own) continue;
    if (NEVER.test(host)) { amazon++; continue; }
    if (!seen.has(u) && !todo.includes(u)) todo.push(u);
  }
  if (dry) return json({ dry: true, to_check: todo.length, skipped_amazon: amazon, already: seen.size, sample: todo.slice(0, 10) });
  const out = { ok: 0, dup: 0, small: 0, banner: 0, fail: 0, skipped_amazon: amazon, left: 0, errors: [] as string[] };
  for (let i = 0; i < todo.length; i++) {
    if (Date.now() - t0 > BUDGET_MS) { out.left = todo.length - i; break; }
    const src = todo[i];
    try {
      const r = await fetch(src, { headers: { "User-Agent": "Mozilla/5.0 (PricePulse image copy)", Accept: "image/webp,image/jpeg,image/png,*/*" }, signal: AbortSignal.timeout(12000) });
      const type = (r.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
      const buf = r.ok && EXT[type] ? new Uint8Array(await r.arrayBuffer()) : null;
      if (buf && buf.byteLength < 2000) { out.small++; await save({ src_url: src, stored_url: "", verdict: "small", bytes: buf.byteLength }); continue; } /* a tiny thumbnail (e.g. JioMart resize-w:75) */
      if (!buf || buf.byteLength > 5_000_000) {
        out.fail++; out.errors.push(`${r.status} ${type || "?"} ${buf ? buf.byteLength + " bytes " : ""}${src.slice(0, 80)}`);
        await save({ src_url: src, stored_url: "", verdict: "fail" }); continue;
      }
      const wh = size(buf), w = wh?.[0] || 0, h = wh?.[1] || 0;
      if (w && h && Math.min(w, h) < MIN_SIDE) { out.small++; await save({ src_url: src, stored_url: "", verdict: "small", width: w, height: h, bytes: buf.byteLength }); continue; }
      if (w && h && Math.max(w / h, h / w) > MAX_RATIO) { out.banner++; await save({ src_url: src, stored_url: "", verdict: "banner", width: w, height: h, bytes: buf.byteLength }); continue; }
      const hash = await sha1(buf);
      const twin = byHash.get(hash);
      if (twin) { out.dup++; await save({ src_url: src, stored_url: twin, verdict: "dup", width: w, height: h, bytes: buf.byteLength, content_hash: hash }); continue; }
      const path = `mirror/${hash}.${EXT[type]}`;
      const up = await db.storage.from(BUCKET).upload(path, buf, { contentType: type, upsert: true, cacheControl: "31536000" });
      if (up.error) { out.fail++; out.errors.push(`upload ${up.error.message} ${src.slice(0, 80)}`); continue; }
      const stored = db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
      if (await save({ src_url: src, stored_url: stored, verdict: "ok", width: w, height: h, bytes: buf.byteLength, content_hash: hash })) { out.ok++; byHash.set(hash, stored); }
    } catch (e) { out.fail++; out.errors.push(`${(e as Error).message} ${src.slice(0, 80)}`); }
  }
  out.errors = out.errors.slice(0, 15);
  return json(out);
});
