// PricePulse V270: Cuelinks coupon sync -> pp_store_offers (source = 'cuelinks').
// Secrets (Supabase > Edge Functions > Secrets): CUELINKS_API_KEY (required),
//   CUELINKS_OFFERS_URL (optional, default below), CUELINKS_AUTH ('token' default, or 'bearer').
// Cron note: Supabase Cron times out after 5 s, but the sync still finishes (checked 29 Oct 2026).
// Test first:  .../functions/v1/cuelinks-sync?dry=1   (shows what it would save, saves nothing)
// Only coupons WITH a code. V300 (21 Nov 2026): ALL Cuelinks stores (no store list any more). Known store names map to our store keys
// (STORES), any other store gets a key made from its campaign name. The saved url is the PLAIN store page; the site adds the
// affiliate part only for stores the Admin auto-scan allows (ppAffOn / ppAffiliateUrl). A coupon you Hide in Admin stays hidden.
import postgres from "npm:postgres@3.4.4";

const STORES: [RegExp, string][] = [
  [/nykaa\s*fashion/i, "nykaa-fashion"], [/nykaa\s*man/i, "nykaa-man"], [/nykaa/i, "nykaa"],
  [/tata\s*cliq/i, "tata-cliq"], [/vijay\s*sales/i, "vijay-sales"], [/reliance\s*digital/i, "reliance-digital"],
  [/^\s*flipkart/i, "flipkart"], [/^\s*amazon\b(?!\s*(pay|prime|fresh))/i, "amazon"], [/myntra/i, "myntra"], [/^\s*ajio(?!\s*luxe)/i, "ajio"],
  [/croma/i, "croma"], [/jio\s*mart/i, "jiomart"], [/purplle/i, "purplle"], [/meesho/i, "meesho"], [/shopsy/i, "shopsy"],
  [/\bboat\b/i, "boat"], [/bewakoof/i, "bewakoof"], [/decathlon/i, "decathlon"], [/first\s*cry/i, "firstcry"], [/^\s*nike/i, "nike"],
  [/adidas/i, "adidas"], [/^\s*puma/i, "puma"], [/pepperfry/i, "pepperfry"], [/lenskart/i, "lenskart"], [/snapdeal/i, "snapdeal"],
  [/big\s*basket/i, "bigbasket"], [/^\s*samsung/i, "samsung"], [/xiaomi|^\s*mi\s*(store|\.com)/i, "xiaomi"], [/one\s*plus/i, "oneplus"],
  [/^\s*dell\b/i, "dell"], [/^\s*hp\b/i, "hp"], [/lenovo/i, "lenovo"], [/ikea/i, "ikea"], [/^\s*tira\b/i, "tira"],
  [/apollo\s*pharmacy/i, "apollo-pharmacy"], [/pharm\s*easy/i, "pharmeasy"],
];
/* any other store: a key from its campaign name ("Ajio Luxe - CPS (India)" -> "ajio-luxe") */
const cleanName = (n: string) => n.replace(/\(.*?\)|\[.*?\]/g, " ").split(/\s[-|–]\s/)[0]
  .replace(/\b(cps|cpa|cpl|cpi|cpr|cpo|india|in|app|apps|web|new|only|affiliate|campaign|program|offers?)\b/gi, " ").replace(/\s+/g, " ").trim();
const slugOf = (n: string) => STORES.find(([re]) => re.test(n))?.[1] ?? cleanName(n).toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
/* the plain store page: Cuelinks redirect links carry it in ?url= */
function plainUrl(o: any): string | null {
  for (const k of ["url", "landing_url", "destination_url", "affiliate_url"]) {
    let v = pick(o, k); if (!v) continue;
    try {
      let u = new URL(String(v));
      if (/(^|\.)(linksredirect\.com|clnk\.in|cuelinks\.com)$/i.test(u.hostname)) { const inner = u.searchParams.get("url"); if (!inner) continue; u = new URL(inner); }
      if (/^https?:$/.test(u.protocol)) return u.toString();
    } catch (_) { /* next field */ }
  }
  return null;
}
const URL_DEFAULT = "https://www.cuelinks.com/api/v2/offers.json";

const pick = (o: any, ...keys: string[]) => { for (const k of keys) { const v = k.split(".").reduce((a: any, p) => a?.[p], o); if (v != null && v !== "") return v; } return null; };
const day = (v: any) => { const d = v ? new Date(v) : null; return d && !isNaN(+d) ? d.toISOString().slice(0, 10) : null; };
const BANKS = /\b(HDFC|ICICI|SBI|Axis|Kotak|IndusInd|Deutsche|AU|IDFC(?: First)?|YES|RBL|HSBC|Federal|OneCard|BOB|Citi|AmEx|American Express|Standard Chartered|Tata Neu|UPI|Paytm|PhonePe)\b/i;
const RS = "(?:₹|rs\\.?|inr)\\s*([\\d,]{2,7})";
const toNum = (m: RegExpMatchArray | null) => (m ? Number(m[1].replace(/,/g, "")) : null);
/* Only the part the CODE gives. Sale headlines ("Up to 75% off") are not the code, so they are ignored. */
function money(title: string, desc: string) {
  const all = title + " " + desc;
  let pct: number | null = null;
  const cands = [...title.matchAll(/(\d{1,2}(?:\.\d+)?)\s*%/g)].map((m) => ({ v: Number(m[1]), before: title.slice(Math.max(0, (m.index ?? 0) - 16), m.index ?? 0) }))
    .filter((c) => c.v > 0 && c.v <= 40 && !/up\s*to\s*$/i.test(c.before));
  const pref = cands.find((c) => /(extra|additional|bonus|flat|save|get|enjoy)\s*$/i.test(c.before));
  pct = (pref ?? cands[0])?.v ?? null;
  let flat: number | null = null;
  if (!pct) {
    for (const m of title.matchAll(new RegExp(RS, "ig"))) {
      const at = m.index ?? 0, before = title.slice(Math.max(0, at - 16), at), after = title.slice(at + m[0].length, at + m[0].length + 14);
      /* V300: a product PRICE is not a discount ("iPhone 17 from Rs. 94,900", "now Rs. 1999"): the amount must be followed by off / discount / cashback / savings */
      if (/(up\s*to|upto|max(?:imum)?|above|over|min(?:imum)?(?:\s*order)?(?:\s*of)?|worth|on|from|at|only|now|for|price[ds]?|starting|starts|just|@|costs?)\s*$/i.test(before)) continue;
      if (!/^\s*(extra\s*|instant\s*|flat\s*)?(off|discount|cash\s*back|savings?|less)\b/i.test(after)) continue;
      const v = Number(m[1].replace(/,/g, "")); if (v > 0 && v <= 25000) { flat = v; break; }
    }
  }
  const cap = pct ? toNum(all.match(new RegExp("(?:up\\s*to|upto|max(?:imum)?(?:\\s*discount)?(?:\\s*of)?)\\s*" + RS, "i"))) : null;
  const min = toNum(all.match(new RegExp("min(?:imum)?\\.?\\s*(?:order|purchase|cart|booking)?(?:\\s*value)?(?:\\s*of)?\\s*" + RS, "i"))) ?? toNum(all.match(new RegExp("(?:above|over|orders?\\s*of)\\s*" + RS, "i")))
    ?? toNum(all.match(new RegExp("(?:your|on\\s*(?:a|your)?|of)\\s*" + RS + "\\s*(?:purchase|order|cart|shopping|or\\s*more|\\+|and\\s*above)", "i")));
  return { pct, flat, cap, min };
}
/* category of the coupon, from Cuelinks' categories + title + code. Only one clear match is saved, else null (= every product). */
const CATS: [string, RegExp][] = [
  ["fashion", /\b(cloth\w*|apparel|fashion|ethnic|kurta\w*|saree\w*|dress\w*|shirts?|t-shirts?|jeans|footwear|shoes?|sneakers?|wardrobe|lingerie|men'?s|women'?s|wrogn|jewell?ery|handbags?|sarees?|westernwear|innerwear)\b/i],
  ["beauty", /\b(beauty|make-?up|skin\s*care|skincare|hair\s*care|haircare|fragrances?|perfumes?|lipsticks?|cosmetics?|grooming|serums?)\b/i],
  ["electronics", /\b(electronics?|mobiles?|smartphones?|phones?|laptops?|tvs?|televisions?|appliances?|gadgets?|headphones?|earbuds?|cameras?|smart\s*watch\w*)\b/i],
  ["home", /\b(home\s*decor|furniture|kitchen\w*|bedding|home\s*furnishing\w*)\b/i],
];
function catOf(o: any, title: string, code: string, slug: string): string | null {
  const c = o?.categories; const cn = Array.isArray(c) ? c.map((x: any) => (typeof x === "string" ? x : x?.name ?? "")).join(" ") : String(c ?? "");
  const text = `${cn} ${title} ${code.replace(/\d+/g, " ")}`;
  const hit = CATS.filter(([, re]) => re.test(text)).map(([k]) => k);
  if (hit.length === 1) return hit[0];
  return slug === "nykaa-fashion" ? "fashion" : null;
}
/* coupon, or a bank / card / UPI offer when the title is tied to a payment method */
function kindOf(title: string): { kind: string; bank: string | null } {
  const b = title.match(BANKS)?.[1] ?? null;
  const pay = /(card|bank|upi|debit|credit|emi|wallet)/i.test(title);
  if (/\bemi\b/i.test(title)) return { kind: "emi", bank: b };
  if (b && pay) return { kind: "bank", bank: b.replace(/^upi$/i, "UPI") };
  return { kind: "coupon", bank: null };
}
/* not shopping stores (foreign software / hosting tools): skipped */
const SKIP = /helium\s*10|omnisend|similarweb|namecheap|domain\.?com|pacdora|host\w*|\w*hosting|godaddy|semrush|\w*vpn\w*|nord\w*|grammarly|canva|\bwix\b|shopify|\bseo\b|chemicloud|cloudways|invideo|picwish|clevguard|wondershare|antivirus|norton|mcafee|kaspersky|bitdefender|\bsaas\b/i;
/* Cuelinks' own campaign categories: software / hosting / VPN stores are skipped too */
const SKIP_CAT = /hosting|software|vpn|web\s*(services?|tools?)|domains?|saas|antivirus|cyber\s*security|online\s*tools|b2b/i;
const catText = (o: any) => { const c = o?.categories; return Array.isArray(c) ? c.map((x: any) => (typeof x === "string" ? x : x?.name ?? "")).join(" ") : c && typeof c === "object" ? Object.values(c).join(" ") : String(c ?? ""); };
/* V300: a deal without a code ("Up to 60% off on shoes"): only the headline value, never counted in the net price (kind 'other') */
function dealMoney(title: string) {
  const p = [...title.matchAll(/(\d{1,2})\s*%\s*(?:off|discount)/gi)].map((m) => Number(m[1])).filter((v) => v > 0 && v <= 90);
  if (p.length) return { pct: Math.max(...p), flat: null as number | null };
  return { pct: null as number | null, flat: money(title, "").flat };
}
function mapOffer(o: any) {
  const store = String(pick(o, "campaign", "campaign_name", "campaign.name", "merchant", "store", "advertiser_name") ?? "");
  const slug = store.trim() ? slugOf(store) : "";
  const code = String(pick(o, "coupon_code", "code", "voucher_code") ?? "").trim();
  if (!slug || SKIP.test(store) || SKIP_CAT.test(catText(o)) || code.length > 30) return null;
  const noCode = !code || /no\s*code|not\s*required|^n\/?a$/i.test(code);
  const title = String(pick(o, "title", "name", "offer_title") ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
  const desc = String(pick(o, "description", "terms_and_condition", "terms") ?? "").replace(/<[^>]*>/g, " ").replace(/&nbsp;|&amp;/g, " ");
  const till = day(pick(o, "end_date", "expiry_date", "valid_till", "end_at"));
  if (!title || (till && till < new Date().toISOString().slice(0, 10))) return null;
  const link = decodeURIComponent(String(pick(o, "url", "affiliate_url") ?? ""));
  if (slug === "tata-cliq" && (/luxury\.tatacliq/i.test(link) || /\bluxury\b/i.test(title))) return null; // Tata CLiQ Luxury codes do not work on tatacliq.com
  const url = plainUrl(o);
  const k = kindOf(title);
  if (noCode) { /* no code: a bank offer keeps its value rules; anything else is a deal (kind 'other') */
    if (k.kind === "emi" || !url) return null;
    if (k.kind === "bank") { const m = money(title, desc); if (!m.pct && !m.flat) return null;
      return { store: slug, kind: "bank", bank: k.bank, title, code: null, pct: m.pct, flat: m.flat, cap: m.cap, min_order: m.min, valid_till: till, category: null, source: "cuelinks", ext_id: String(pick(o, "id", "offer_id") ?? `${slug}:${title}`), url }; }
    const d = dealMoney(title);
    return { store: slug, kind: "other", bank: null, title, code: null, pct: d.pct, flat: d.flat, cap: null, min_order: null, valid_till: till, category: catOf(o, title, "", slug),
      source: "cuelinks", ext_id: String(pick(o, "id", "offer_id") ?? `${slug}:${title}`), url };
  }
  const m = money(title, desc);
  if (!m.pct && !m.flat) return null; // the code's own value is not clear: skip, never guess
  return { store: slug, kind: k.kind, bank: k.bank, title, code, pct: m.pct, flat: m.flat, cap: m.cap, min_order: m.min, valid_till: till, category: k.kind === "coupon" ? catOf(o, title, code, slug) : null,
    source: "cuelinks", ext_id: String(pick(o, "id", "offer_id") ?? `${slug}:${code}`), url };
}

Deno.serve(async (req) => {
  const dry = new URL(req.url).searchParams.get("dry") === "1";
  const key = Deno.env.get("CUELINKS_API_KEY");
  if (!key) return Response.json({ ok: false, error: "Set CUELINKS_API_KEY in Edge Function secrets" }, { status: 500 });
  const base = Deno.env.get("CUELINKS_OFFERS_URL") || URL_DEFAULT;
  const auth = (Deno.env.get("CUELINKS_AUTH") || "token") === "bearer" ? `Bearer ${key}` : `Token token="${key}"`;
  const all: any[] = []; let raw0: any = null;
  for (let page = 1; page <= 60; page++) {
    const u = new URL(base); u.searchParams.set("page", String(page)); u.searchParams.set("per_page", "100");
    const r = await fetch(u, { headers: { Authorization: auth, Accept: "application/json" } });
    if (!r.ok) return Response.json({ ok: false, error: `Cuelinks ${r.status}`, body: (await r.text()).slice(0, 400) }, { status: 502 });
    const j = await r.json(); raw0 ??= j;
    const list = Array.isArray(j) ? j : (j.offers ?? j.data ?? j.coupons ?? j.results ?? []);
    if (!Array.isArray(list) || !list.length) break;
    all.push(...list);
    if (list.length < 100) break;
  }
  const rows = all.map(mapOffer).filter(Boolean) as any[];
  const ours = all.filter((o) => String(pick(o, "campaign", "campaign_name") ?? "").trim());
  const perStore = Object.entries(rows.reduce((a: any, r: any) => { a[r.store] = (a[r.store] || 0) + 1; return a; }, {})).sort((a: any, b: any) => b[1] - a[1]);
  if (dry) return Response.json({ ok: true, dry: true, fetched: all.length, our_stores: ours.length, with_code: ours.filter((o) => String(o.coupon_code ?? "").trim()).length, usable: rows.length, by_kind: rows.reduce((a: any, r: any) => { a[r.kind] = (a[r.kind] || 0) + 1; return a; }, {}), stores: perStore.length, per_store: perStore.slice(0, 60), our_sample: ours.slice(0, 3).map((o) => ({ campaign: o.campaign, title: o.title, code: o.coupon_code, end: o.end_date })), sample_raw: (Array.isArray(raw0) ? raw0 : (raw0?.offers ?? raw0?.data ?? raw0))?.slice?.(0, 3) ?? raw0, rows: rows.slice(0, 20) });
  // write straight to the database (no API keys needed). Same coupon id = update; "active" is never changed, so Hidden stays hidden.
  const dbUrl = Deno.env.get("SUPABASE_DB_URL");
  if (!dbUrl) return Response.json({ ok: false, error: "SUPABASE_DB_URL is missing" }, { status: 500 });
  const uniq = [...new Map(rows.map((r) => [r.ext_id, r])).values()];
  const sql = postgres(dbUrl, { prepare: false, max: 1 });
  try {
    if (uniq.length) {
      await sql`insert into public.pp_store_offers ${sql(uniq, "store", "kind", "bank", "title", "code", "pct", "flat", "cap", "min_order", "valid_till", "category", "source", "ext_id", "url")}
        on conflict (source, ext_id) where ext_id is not null do update set store = excluded.store, kind = excluded.kind, bank = excluded.bank,
        title = excluded.title, code = excluded.code, pct = excluded.pct, flat = excluded.flat, cap = excluded.cap, min_order = excluded.min_order,
        valid_till = excluded.valid_till, category = excluded.category, url = excluded.url, updated_at = now()`;
    }
    // a coupon Cuelinks no longer sends is ended (only when the feed looks complete, so a bad API day never wipes everything)
    let ended = 0;
    if (all.length >= 100 && uniq.length) {
      const r = await sql`update public.pp_store_offers set valid_till = (now() at time zone 'Asia/Kolkata')::date - 1, updated_at = now()
        where source = 'cuelinks' and ext_id is not null and not (ext_id = any(${sql.array(uniq.map((x) => x.ext_id))}))
        and (valid_till is null or valid_till >= (now() at time zone 'Asia/Kolkata')::date)`;
      ended = r.count;
    }
    return Response.json({ ok: true, fetched: all.length, usable: rows.length, saved: uniq.length, ended });
  } catch (e) {
    return Response.json({ ok: false, fetched: all.length, usable: rows.length, saved: 0, error: String((e as Error)?.message ?? e) }, { status: 500 });
  } finally {
    await sql.end({ timeout: 2 });
  }
});

