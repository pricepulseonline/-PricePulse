// PricePulse MAILER V3 (13 Nov 2026) - one Edge Function for all PricePulse emails, one locked design (claude/EMAIL-PLAN.md).
//   1) price alerts waiting in pp_deal_alert_notifications (as before)
//   1b) back in stock (Q10, supabase-stock-alerts-v2.sql): catalog alert = the site shows it in stock (verified); link alert (not in the
//       catalog, set from the extension / Find page) = PricePulse data saw it in stock -> email (+ Telegram if linked), once
//   1c) M: triggered price alerts -> Telegram (users who linked Telegram; even when email is off), once per trigger
//   2) weekly price email on Sunday after 10:00 IST (opt-in; moved here from alerts-extra)
//   2b) R4 monthly report on the 1st after 10:00 IST (found lower prices + watchlist + right time to buy + ₹100 invite; 1 Jan = the year; supabase-monthly-report-v1.sql)
//   3) everything in pp_email_queue: welcome, upgrade, support auto-reply, receipt (welcome to Pro / renewed), payment failed,
//      renew, expired, support reply. A queue mail is claimed first (pending -> sent), so two runs never send it twice.
//   ?quick=1 = only step 3, right now (the database calls it after a payment: pp_email_kick, supabase-emails-v1.sql)
//   GET/POST ?unsub=<token>  -> one-click unsubscribe from marketing mails (weekly + upgrade + report)
// Needs supabase-emails-v1.sql. Login code (OTP) mail is a Supabase Auth template, not sent from here.
// Secrets (Supabase > Edge Functions > Secrets). Never put keys in chat or code:
//   BREVO_API_KEY    (required)
//   ALERT_FROM       (required)  PricePulse <no-reply@price-pulse.in>
//   MARKETING_FROM   (optional)  PricePulse <hello@price-pulse.in>    weekly + upgrade   (falls back to ALERT_FROM)
//   SUPPORT_FROM     (optional)  PricePulse Support <support@price-pulse.in>             (falls back to ALERT_FROM)
//   SITE_URL         (optional)  default https://price-pulse.in
//   TELEGRAM_BOT_TOKEN (optional) price alerts (1c) + back in stock (1b) on Telegram for users who linked it (M, 5 Dec 2026;
//                      was the hourly alerts-extra function, now every 10 min here)
// Deploy with "Verify JWT" OFF (cron + unsubscribe links call it). A mail is sent once.
// Test without sending: .../functions/v1/send-deal-alerts?dry=1
import postgres from "npm:postgres@3.4.4";

// RENDER-START
type Any = any;
type Mail = { subject: string; html: string; text: string };
const LINKS = {
  telegram: "https://t.me/pricepulsealerts",
  instagram: "https://www.instagram.com/pricepulseindia",
  whatsapp: "https://whatsapp.com/channel/0029Vb99ErHLdQejMXVhxi0q",
};
const SUPPORT = "support@price-pulse.in";
// Plan data (12 Dec 2026): the public setting "membership" (supabase-plans-v3.sql), read once per run. Mails never hard-code prices.
let PLAN: Any = {};
const planFreeAlerts = () => Number(PLAN?.plans?.free?.alerts) || 12;
const planPrice = (code: string) => `₹${Number(PLAN?.offers?.[code]?.price) || (code === "pro_3m" ? 99 : 199)}`;
const planMonths = (code: string) => Number(PLAN?.offers?.[code]?.months) || (code === "pro_3m" ? 3 : 12);
const planTrialDays = () => Number(PLAN?.trial_days) || 30;
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" } as Any)[c]);
const inr = (n: unknown) => "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });
const okUrl = (u: unknown): u is string => typeof u === "string" && /^https:\/\/[^\s"'<>]+$/.test(u.trim());
const day = (d: unknown) => {
  const t = new Date(String(d));
  return isNaN(t.getTime()) ? "" : t.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
};
const parseFrom = (v: string) => {
  const m = v.match(/^\s*(?:"?([^"<]*?)"?\s*)?<([^>]+)>\s*$/);
  return m ? { name: (m[1] || "PricePulse").trim() || "PricePulse", email: m[2].trim() } : { name: "PricePulse", email: v.trim() };
};
// long store titles -> short name
const shortName = (s: unknown) => {
  let t = String(s || "Product").replace(/\s+/g, " ").trim();
  const cut = t.search(/\s[|(\[]|,|\s[-–]\s/);
  if (cut > 12) t = t.slice(0, cut).trim();
  if (t.length > 70) t = t.slice(0, 67).replace(/\s+\S*$/, "") + "...";
  return t;
};
const FONT = "font-family:Arial,Helvetica,sans-serif;";
// Header logo + Telegram icon are served by this function itself (?img=logo / ?img=tg) - nothing to host on the site.
// Images are not colour-inverted by Gmail dark mode, so the logo stays readable.
const IMG_BASE = "https://akdrydxbvdtadmcphhxj.supabase.co/functions/v1/send-deal-alerts";
const img = (k: string) => `https://price-pulse.in/mail/${k}.png?v=7`; // static files on the site (fast, own domain); ?img= endpoint below stays as a fallback

// ---------- shared pieces ----------
// small text on the dark footer (14 Dec 2026): soft white. It was the body grey (#5B655F), too faint to read on the dark green.
const ON_DARK = "color:#ffffff;color:rgba(255,255,255,.72)";
function footerHtml(links: Any, reason: string, unsubUrl = "") {
  const ext = okUrl(links.extension_url) ? links.extension_url.trim() : "";
  const app = okUrl(links.app_url) ? links.app_url.trim() : "";
  const cell = (href: string, bg: string, color: string, border: string, title: string, sub: string, subColor: string) => {
    const inner = `<span style="display:block;font-size:13px;font-weight:700;color:${color}">${title}</span><span style="display:block;font-size:10px;font-weight:700;color:${subColor};letter-spacing:.3px">${sub}</span>`;
    const box = `background:${bg};border:1px solid ${border};border-radius:10px;padding:9px 4px;text-align:center;${FONT}`;
    return href
      ? `<td style="padding:0 4px" width="33%"><a href="${esc(href)}" style="display:block;text-decoration:none;${box}">${inner}</a></td>`
      : `<td style="padding:0 4px" width="33%"><div style="${box}">${inner}</div></td>`;
  };
  const row1 = cell(LINKS.telegram, "#229ED9", "#ffffff", "#229ED9", `<img src="${img("tg")}" width="16" height="16" alt="" style="vertical-align:-3px;margin-right:5px;border:0">Telegram`, "FREE ALERTS", "#d7efff")
    + (ext ? cell(ext, "#ffffff", "#10211B", "#ffffff", "Extension", "ADD TO CHROME", "#148362") : cell("", "#10211B", "#ffffff", "#2c4a3d", "Extension", "COMING SOON", "#E8B954"))
    + (app ? cell(app, "#ffffff", "#10211B", "#ffffff", "App", "GET THE APP", "#148362") : cell("", "#10211B", "#ffffff", "#2c4a3d", "App", "COMING SOON", "#E8B954"));
  const btn2 = (href: string, bg: string, color: string, label: string) => `<td style="padding:0 4px" width="50%"><a href="${href}" style="display:block;text-decoration:none;background:${bg};color:${color};border-radius:10px;padding:10px 4px;text-align:center;font-size:13px;font-weight:700;${FONT}">${label}</a></td>`;
  const row2 = btn2(LINKS.instagram, "#C13584", "#ffffff", "Instagram") + btn2(LINKS.whatsapp, "#25D366", "#10211B", "WhatsApp");
  const unsub = unsubUrl ? ` <a href="${esc(unsubUrl)}" style="${ON_DARK};text-decoration:underline">Unsubscribe</a>` : "";
  return `<tr><td style="background:#10211B;padding:18px 18px 16px;border-radius:0 0 14px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${row1}</tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:8px"><tr>${row2}</tr></table>
<p style="margin:14px 0 0;text-align:center;font-size:11px;line-height:1.6;${ON_DARK};${FONT}"><a href="https://price-pulse.in" style="${ON_DARK};text-decoration:none">price-pulse.in</a> : <a href="mailto:${SUPPORT}" style="${ON_DARK};text-decoration:none">${SUPPORT}</a><br>${reason}${unsub}</p>
</td></tr>`;
}
function smallFooter(reason: string) {
  return `<tr><td style="background:#10211B;padding:14px 18px;border-radius:0 0 14px 14px"><p style="margin:0;text-align:center;font-size:11px;line-height:1.6;${ON_DARK};${FONT}"><a href="https://price-pulse.in" style="${ON_DARK};text-decoration:none">price-pulse.in</a> : <a href="mailto:${SUPPORT}" style="${ON_DARK};text-decoration:none">${SUPPORT}</a><br>${reason}</p></td></tr>`;
}
function layout({ preheader, headSub, body, footer }: { preheader: string; headSub: string; body: string; footer: string }) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>PricePulse</title></head>
<body style="margin:0;padding:0;background:#E9EEEB">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#E9EEEB"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background:#ffffff;border-radius:14px">
<tr><td style="background:#10211B;background-image:linear-gradient(180deg,#10211B,#10211B);padding:14px 20px;border-bottom:3px solid #E8B954;border-radius:14px 14px 0 0;${FONT}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="middle" width="206" style="width:206px"><img src="${img("logo")}" width="200" height="42" alt="PricePulse - Right Price, Right Choice" style="display:block;border:0;font-size:18px;font-weight:700;color:#ffffff"></td>
</tr></table></td></tr>
<tr><td style="padding:20px 22px 22px;${FONT}color:#10211B"><table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 14px"><tr><td style="background:#ECFAF6;border-radius:99px;padding:5px 12px 5px 10px;font-size:10px;font-weight:700;letter-spacing:.9px;white-space:nowrap;color:#148362;${FONT}"><span style="color:#E8B954;font-size:12px">&#9679;</span>&nbsp; ${esc(headSub.toUpperCase())}</td></tr></table>${body}</td></tr>
${footer}
</table></td></tr></table></body></html>`;
}
const h1 = (t: string) => `<p style="margin:0 0 10px;font-size:20px;font-weight:800;line-height:1.3;color:#10211B">${t}</p>`;
const p = (t: string) => `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#33443c">${t}</p>`;
const note = (t: string) => `<p style="margin:0;font-size:12px;line-height:1.6;color:#5B655F">${t}</p>`;
const button = (href: string, label: string) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0"><tr><td align="center" style="background:#E8B954;border-radius:12px"><a href="${esc(href)}" style="display:block;padding:14px;font-size:15px;font-weight:700;color:#10211B;text-decoration:none;${FONT}">${label}</a></td></tr></table>`;
const box = (inner: string) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f7faf8;border:1px solid #e3ebe7;border-radius:14px;margin:0 0 4px"><tr><td style="padding:14px 16px;${FONT}">${inner}</td></tr></table>`;
const tick = (t: string) => `<tr><td width="24" valign="top" style="padding:5px 0;color:#148362;font-weight:800;font-size:14px;${FONT}">&#10003;</td><td style="padding:5px 0;font-size:14px;line-height:1.5;color:#10211B;${FONT}">${t}</td></tr>`;
const ticks = (rows: string[]) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows.map(tick).join("")}</table>`;
const kv = (rows: [string, string][]) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows.map(([k, v]) => `<tr><td style="padding:6px 0;font-size:13px;color:#5B655F;border-bottom:1px solid #e3ebe7;${FONT}">${k}</td><td align="right" style="padding:6px 0;font-size:13px;font-weight:700;color:#10211B;border-bottom:1px solid #e3ebe7;${FONT}">${v}</td></tr>`).join("")}</table>`;
const plain = (...lines: string[]) => lines.filter((x) => x !== undefined).join("\n") + `\n\nPricePulse - https://price-pulse.in\nTelegram (free alerts): ${LINKS.telegram}\nInstagram: ${LINKS.instagram}\nWhatsApp: ${LINKS.whatsapp}`;

// ---------- 2) price alert ----------
function renderAlert(r: Any, site: string, links: Any): Mail {
  const name = shortName(r.product_name);
  const price = Number(r.trigger_price), target = Number(r.target_price);
  const mrp = Number(r.mrp);
  const link = `${site}/#/product/${encodeURIComponent(r.product_id)}`; // PricePulse product page (best deal there), never the store link
  const img = okUrl(r.product_image) ? String(r.product_image).trim() : "";
  const store = r.retailer ? String(r.retailer) : "";
  const gap = target - price;
  const gapLine = gap > 0 ? `That is ${inr(gap)} below your target.` : "That is exactly your target.";
  const chip = (t: string) => `<span style="display:inline-block;background:#ECFAF6;color:#148362;font-weight:700;font-size:11px;padding:3px 9px;border-radius:99px;margin:4px 4px 0 0">${t}</span>`;
  const mrpHtml = Number.isFinite(mrp) && mrp > price
    ? ` <span style="font-size:13px;color:#5B655F;text-decoration:line-through">${inr(mrp)}</span> <span style="display:inline-block;background:#148362;color:#fff;font-size:11px;font-weight:700;padding:3px 10px;border-radius:99px;vertical-align:middle">${inr(mrp - price)} below MRP</span>` : "";
  const imgCell = img ? `<td width="88" valign="middle" style="padding-right:14px"><img src="${esc(img)}" width="80" height="80" alt="" style="display:block;width:80px;height:80px;object-fit:contain;border-radius:10px;background:#fff;border:1px solid #e3ebe7"></td>` : "";
  const body = `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f7faf8;border:1px solid #e3ebe7;border-radius:14px"><tr><td style="padding:14px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>${imgCell}
<td valign="middle" style="${FONT}"><div style="font-size:15px;font-weight:700;line-height:1.35;color:#10211B">${esc(name)}</div>${store ? chip(esc(store)) : ""}${chip("Your target " + inr(target))}</td></tr></table></td></tr></table>
<div style="margin-top:16px"><span style="font-size:32px;font-weight:800;color:#148362">${inr(price)}</span>${mrpHtml}</div>
<p style="margin:6px 0 0;font-size:13px;color:#5B655F">${gapLine}</p>
${button(link, "See the price on PricePulse")}
${note(`Prices can change at any time. You get this email once per alert. <a href="${site}/#/alerts" style="color:#148362">Manage alerts</a>`)}`;
  const html = layout({ preheader: `${name} is now ${inr(price)}${store ? " at " + store : ""}. Your target was ${inr(target)}.`, headSub: "Your price target was reached", body, footer: footerHtml(links, "You are receiving this because you set a price alert on PricePulse.") });
  return { subject: `Price alert: ${name} is now ${inr(price)}`, html, text: plain("Your price target was reached.", name, `Now ${inr(price)}${store ? " at " + store : ""} (your target ${inr(target)})`, link, "", `Prices can change at any time. Manage alerts: ${site}/#/alerts`) };
}

// ---------- 2b) back in stock ----------
function renderStock(r: Any, site: string, links: Any): Mail {
  const name = shortName(r.product_name);
  const price = Number(r.price), mrp = Number(r.mrp);
  // catalog product -> its product page; a product not in the catalog -> the Find page for its link. Never the store link.
  const link = r.kind === "link" ? `${site}/#/find/${encodeURIComponent(String(r.link || ""))}` : `${site}/#/product/${encodeURIComponent(r.product_id)}`;
  const img = okUrl(r.image) ? String(r.image).trim() : "";
  const store = r.retailer ? String(r.retailer) : "";
  const chip = (t: string) => `<span style="display:inline-block;background:#ECFAF6;color:#148362;font-weight:700;font-size:11px;padding:3px 9px;border-radius:99px;margin:4px 4px 0 0">${t}</span>`;
  const mrpHtml = Number.isFinite(mrp) && mrp > price
    ? ` <span style="font-size:13px;color:#5B655F;text-decoration:line-through">${inr(mrp)}</span> <span style="display:inline-block;background:#148362;color:#fff;font-size:11px;font-weight:700;padding:3px 10px;border-radius:99px;vertical-align:middle">${inr(mrp - price)} below MRP</span>` : "";
  const imgCell = img ? `<td width="88" valign="middle" style="padding-right:14px"><img src="${esc(img)}" width="80" height="80" alt="" style="display:block;width:80px;height:80px;object-fit:contain;border-radius:10px;background:#fff;border:1px solid #e3ebe7"></td>` : "";
  const where = r.kind === "link" ? "Seen in stock by PricePulse. Check the store before you buy." : "Stock can sell out again fast.";
  // every store of the product, like the product page: in stock (price) or out of stock
  const list: Any[] = Array.isArray(r.store_list) ? r.store_list : [];
  const listHtml = list.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:14px 0 0;border:1px solid #e3ebe7;border-radius:12px">${list.map((x: Any, i: number) => {
    const inStock = x.price != null && Number(x.price) > 0;
    const bt = i ? "border-top:1px solid #e3ebe7;" : "";
    return `<tr><td style="padding:10px 14px;${bt}font-size:14px;font-weight:700;color:#10211B;${FONT}">${esc(x.store)}</td><td align="right" style="padding:10px 14px;${bt}font-size:13px;${FONT}">${inStock ? `<span style="color:#148362;font-weight:700">&#10003; In stock &middot; ${inr(x.price)}</span>` : `<span style="color:#5B655F">Out of stock</span>`}</td></tr>`;
  }).join("")}</table>` : "";
  const body = `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f7faf8;border:1px solid #e3ebe7;border-radius:14px"><tr><td style="padding:14px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>${imgCell}
<td valign="middle" style="${FONT}"><div style="font-size:15px;font-weight:700;line-height:1.35;color:#10211B">${esc(name)}</div>${chip("&#10003; Back in stock")}${store ? chip(esc(store)) : ""}</td></tr></table></td></tr></table>
<div style="margin-top:16px"><span style="font-size:32px;font-weight:800;color:#148362">${inr(price)}</span>${mrpHtml}</div>
<p style="margin:6px 0 0;font-size:13px;color:#5B655F">${store ? `Back in stock at ${esc(store)}. ` : ""}${where}</p>
${listHtml}
${button(link, "See it on PricePulse")}
${note(`Prices and stock can change at any time. You get this email once for this product. <a href="${link}" style="color:#148362">Watch it again</a>`)}`;
  const html = layout({ preheader: `${name} is back in stock at ${inr(price)}${store ? " on " + store : ""}.`, headSub: "Back in stock", body, footer: footerHtml(links, "You are receiving this because you asked PricePulse to tell you when this product is back in stock.") });
  return { subject: `Back in stock: ${name} at ${inr(price)}`, html, text: plain("It's back in stock.", name, `Now ${inr(price)}${store ? " at " + store : ""}`, ...list.map((x: Any) => `${x.store}: ${x.price != null && Number(x.price) > 0 ? "in stock, " + inr(x.price) : "out of stock"}`), link, "", "Prices and stock can change at any time. You get this email once for this product.") };
}

// ---------- 3) welcome ----------
function renderWelcome(_d: Any, site: string, links: Any): Mail {
  const body = h1("Welcome to PricePulse")
    + p("Your account is ready. Here is how to pay the right price, every time:")
    + ticks([
      "<b>Set a price alert</b> on any product. We email you when it reaches your target.",
      "<b>Compare stores</b> side by side before you buy.",
      "<b>Check the price history</b> to see if a deal is really a deal.",
    ])
    + button(`${site}/#/deals`, "See today's deals")
    + note(`Free plan: ${planFreeAlerts()} price alerts. Your first month of <a href="${site}/#/pro" style="color:#148362">PricePulse Pro</a> is free: it starts when you set your first alert.`);
  return {
    subject: "Welcome to PricePulse",
    html: layout({ preheader: "Your account is ready. Set your first price alert.", headSub: "Welcome", body, footer: footerHtml(links, "You are receiving this because you created a PricePulse account.") }),
    text: plain("Welcome to PricePulse", "Your account is ready.", "- Set a price alert: we email you when it reaches your target.", "- Compare stores side by side.", "- Check the price history.", "", `Today's deals: ${site}/#/deals`),
  };
}

// ---------- 4) weekly ----------
function renderWeekly(d: Any, site: string, links: Any, unsubUrl: string): Mail {
  const items: Any[] = Array.isArray(d.items) ? d.items : [];
  const rows = items.map((x) => {
    const now = x.now == null ? null : Number(x.now), week = x.week == null ? null : Number(x.week);
    const diff = now != null && week != null ? now - week : null;
    const change = diff == null ? "" : diff < 0
      ? `<span style="display:inline-block;background:#ECFAF6;color:#148362;font-weight:700;font-size:11px;padding:2px 8px;border-radius:99px">&#9660; ${inr(-diff)} this week</span>`
      : diff > 0 ? `<span style="display:inline-block;background:#FCE5E5;color:#E5484D;font-weight:700;font-size:11px;padding:2px 8px;border-radius:99px">&#9650; ${inr(diff)} this week</span>`
      : `<span style="font-size:11px;color:#5B655F">Same as last week</span>`;
    const href = `${site}/#/product/${encodeURIComponent(String(x.product_id))}`;
    return `<tr><td style="padding:12px 0;border-bottom:1px solid #e3ebe7;${FONT}"><a href="${esc(href)}" style="font-size:14px;font-weight:700;color:#10211B;text-decoration:none">${esc(shortName(x.name))}</a><br>`
      + (now != null ? `<span style="font-size:16px;font-weight:800;color:#148362">${inr(now)}</span> <span style="font-size:12px;color:#5B655F">at ${esc(x.retailer)}</span> ${change}` : `<span style="font-size:12px;color:#5B655F">No verified price right now</span>`)
      + `</td></tr>`;
  }).join("");
  const body = h1("Your products this week")
    + p("Prices of the products in your wishlist and alerts, compared with last week.")
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table>`
    + button(`${site}/#/alerts`, "Open My Alerts")
    + note("Prices can change at any time. Store links may earn us a commission.");
  return {
    subject: "Your weekly PricePulse prices",
    html: layout({ preheader: `${items.length} product${items.length === 1 ? "" : "s"} you follow, this week's prices.`, headSub: "Weekly price email", body, footer: footerHtml(links, "You are receiving this because you switched on the weekly price email.", unsubUrl) }),
    text: plain("Your products this week", ...items.map((x) => `${shortName(x.name)}: ${x.now != null ? inr(x.now) + " at " + x.retailer : "no verified price now"}`), "", `My Alerts: ${site}/#/alerts`, unsubUrl ? `Unsubscribe: ${unsubUrl}` : ""),
  };
}

// ---------- 4b) R4 monthly report (1st of the month; 1 January = the whole year) - no purchase needed ----------
function renderReport(d: Any, site: string, links: Any, unsubUrl: string): Mail {
  const yr = d.kind === "year", per = String(d.period_name || (yr ? "this year" : "last month"));
  const found = Number(d.found) || 0, drop = Number(d.drop_total) || 0, hits = Number(d.hits) || 0;
  const head = found > 0 ? `PricePulse found you ${inr(found)} lower prices in ${per}`
    : drop > 0 ? `Your watchlist got ${inr(drop)} cheaper in ${per}` : `Your ${yr ? "year" : "month"} on PricePulse: ${per}`;
  const row = (x: Any, mid: string, pill: string, color = "#148362", bg = "#ECFAF6") => {
    const href = `${site}/#/product/${encodeURIComponent(String(x.product_id))}`;
    return `<tr><td style="padding:12px 0;border-bottom:1px solid #e3ebe7;${FONT}"><a href="${esc(href)}" style="font-size:14px;font-weight:700;color:#10211B;text-decoration:none">${esc(shortName(x.name))}</a><br>`
      + `<span style="font-size:13px;color:#5B655F">${mid}</span> <span style="display:inline-block;background:${bg};color:${color};font-weight:700;font-size:11px;padding:2px 8px;border-radius:99px">${pill}</span></td></tr>`;
  };
  const sec = (title: string, rows: string) => rows ? `<p style="margin:16px 0 0;font-size:11px;font-weight:800;letter-spacing:.8px;color:#5B655F;${FONT}">${title}</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table>` : "";
  const arr = (k: string): Any[] => Array.isArray(d[k]) ? d[k] : [];
  const fRows = arr("found_items").map((x) => row(x, `<b style="color:#148362">${inr(x.price)}</b> at ${esc(x.store)} · ${inr(x.ref_price)} at ${esc(x.ref_store)}`, `${inr(x.saved)} lower`)).join("");
  const dRows = arr("drops").map((x) => row(x, `${inr(x.p0)} &rarr; <b style="color:#148362">${inr(x.p1)}</b> at ${esc(x.store)}`, `&#9660; ${inr(Number(x.p0) - Number(x.p1))}`)).join("")
    + arr("ups").map((x) => row(x, `${inr(x.p0)} &rarr; <b>${inr(x.p1)}</b> at ${esc(x.store)} · better to wait`, `&#9650; ${inr(Number(x.p1) - Number(x.p0))}`, "#E5484D", "#FCE5E5")).join("");
  const bRows = yr ? "" : arr("buy").map((x) => row(x, `<b style="color:#148362">${inr(x.p1)}</b> at ${esc(x.store)} · lowest in 90 days`, "Good time to buy", "#8A6514", "#FDF0CC")).join("");
  const invite = d.ref_code ? `${site}/?ref=${encodeURIComponent(String(d.ref_code))}` : `${site}/wallet.html#invite`;
  const share = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0 0;background:#FFF6DF;border:1px solid #F3D27A;border-radius:14px"><tr><td style="padding:14px 16px;${FONT}">`
    + `<p style="margin:0 0 4px;font-size:15px;font-weight:800;color:#2A1E05">Share it - you and your friend both get ₹100</p>`
    + `<p style="margin:0;font-size:13px;line-height:1.5;color:#8A6514">Your invite link: <a href="${esc(invite)}" style="color:#8A6514;font-weight:700">${esc(invite.replace(/^https:\/\//, ""))}</a><br><a href="${esc(site)}/wallet.html#invite" style="color:#8A6514;font-size:12px">Terms apply · How rewards work</a></p></td></tr></table>`;
  const body = h1(esc(head))
    + p(found > 0 ? `Every time you opened a store from PricePulse, we compared it with the costliest verified store at that moment. Here is your ${yr ? "year" : "month"}.` : `Here is what happened to the products you follow.`)
    + kv([["Lower prices found", inr(found)], ["Watchlist cheaper", inr(drop)], ["Alerts that hit your target", String(hits)]])
    + sec("LOWER PRICES WE FOUND", fRows) + sec("YOUR WATCHLIST", dRows) + sec("RIGHT TIME TO BUY", bRows)
    + share
    + button(`${site}/#/alerts`, "See your report & share card")
    + note("Verified prices only. \"Lower prices found\" compares the store you opened with the costliest verified store at that moment. Store links may earn us a commission.");
  const t = (x: Any) => shortName(x.name);
  return {
    subject: head,
    html: layout({ preheader: `${inr(found)} lower prices found · watchlist ${inr(drop)} cheaper · ${hits} alert${hits === 1 ? "" : "s"} hit.`, headSub: yr ? "Your year on PricePulse" : "Your month on PricePulse", body, footer: footerHtml(links, "You are receiving this because you follow products on PricePulse.", unsubUrl) }),
    text: plain(head, `Lower prices found: ${inr(found)}`, `Watchlist cheaper: ${inr(drop)}`, `Alerts hit: ${hits}`, "",
      ...arr("found_items").map((x) => `${t(x)}: ${inr(x.price)} at ${x.store} vs ${inr(x.ref_price)} at ${x.ref_store}`),
      ...arr("drops").map((x) => `${t(x)}: ${inr(x.p0)} -> ${inr(x.p1)} at ${x.store}`),
      ...(yr ? [] : arr("buy").map((x) => `Good time to buy: ${t(x)} ${inr(x.p1)} at ${x.store}`)),
      "", `Share - you and your friend both get ₹100 (terms apply): ${invite}`, `Your report: ${site}/#/alerts`, unsubUrl ? `Unsubscribe: ${unsubUrl}` : ""),
  };
}

// ---------- 5) upgrade ----------
function renderUpgrade(d: Any, site: string, links: Any, unsubUrl: string): Mail {
  const lim = Number(d.limit) || planFreeAlerts();
  const plan = (name: string, price: string, lines: string[], best = false) => `<td width="50%" valign="top" style="padding:0 4px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:${best ? "2px solid #E8B954" : "1px solid #e3ebe7"};border-radius:12px;background:${best ? "#fffaf0" : "#f7faf8"}"><tr><td style="padding:14px 12px;${FONT}">`
    + (best ? `<span style="display:inline-block;background:#E8B954;color:#10211B;font-size:10px;font-weight:800;padding:2px 8px;border-radius:99px;margin-bottom:6px">BEST VALUE</span><br>` : "")
    + `<span style="font-size:14px;font-weight:800;color:#10211B">${name}</span><br><span style="font-size:22px;font-weight:800;color:#148362">${price}</span>`
    + lines.map((l) => `<br><span style="font-size:12px;line-height:1.7;color:#33443c">&#10003; ${l}</span>`).join("") + `</td></tr></table></td>`;
  const m3 = planMonths("pro_3m"), m12 = planMonths("pro_12m");
  const body = h1(`You are using all ${lim} free alerts`)
    + p("Good choice watching prices! To track as many products as you want, get PricePulse Pro:")
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 0"><tr>`
    + plan(`Pro · ${m3} months`, planPrice("pro_3m"), ["Unlimited price alerts", "More cashback"])
    + plan(`Pro · ${m12} months`, planPrice("pro_12m"), ["Unlimited price alerts", "More cashback", "Every Pro feature"], true)
    + `</tr></table>`
    + button(`${site}/#/pro`, "See Pro")
    + note("Your current alerts keep working on the Free plan. This is a one-time email.");
  return {
    subject: `You are using all ${lim} free price alerts`,
    html: layout({ preheader: "Track every product with PricePulse Pro.", headSub: "Track more products", body, footer: footerHtml(links, "You are receiving this because you use price alerts on PricePulse.", unsubUrl) }),
    text: plain(`You are using all ${lim} free alerts.`, `Pro ${m3} months: ${planPrice("pro_3m")}.`, `Pro ${m12} months: ${planPrice("pro_12m")}.`, "Unlimited price alerts and more cashback.", `See Pro: ${site}/#/pro`, unsubUrl ? `Unsubscribe: ${unsubUrl}` : ""),
  };
}

// ---------- 6) support auto-reply ----------
function renderAutoreply(d: Any, site: string): Mail {
  const subj = String(d.subject || "").slice(0, 120);
  const body = h1("We got your message")
    + p("Thanks for writing to PricePulse support. A real person reads every message and we usually reply within 1 to 2 working days.")
    + (subj ? box(`<span style="font-size:11px;color:#5B655F">Your message</span><br><span style="font-size:14px;font-weight:700;color:#10211B">${esc(subj)}</span>`) : "")
    + p(`While you wait, you can check <a href="${site}/#/help" style="color:#148362">Help</a> or manage your <a href="${site}/#/alerts" style="color:#148362">price alerts</a>.`)
    + note("No need to reply to this email. To add details, just reply to your first email.");
  return {
    subject: subj ? `Re: ${subj}` : "We got your message",
    html: layout({ preheader: "Thanks for writing to PricePulse support.", headSub: "PricePulse Support", body, footer: smallFooter("This is an automatic reply to your email to PricePulse support.") }),
    text: `We got your message.\nThanks for writing to PricePulse support. A real person reads every message and we usually reply within 1 to 2 working days.\n\nHelp: ${site}/#/help\n\nPricePulse - https://price-pulse.in`,
  };
}

// ---------- 7) receipt: first payment = welcome to Pro + member pass + receipt (one mail); later payments = renewed + receipt ----------
const passCard = (badge: string, mid: string, who: string, name: string, tillLabel: string, till: string) => {
  const soft = "color:#ffffff;color:rgba(255,255,255,.62);";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#10211B;border:2px solid #E8B954;border-radius:14px;margin:0 0 10px"><tr><td style="padding:14px 16px;${FONT}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="font-size:15px;font-weight:700;color:#ffffff;${FONT}">Price<span style="color:#18D49D">Pulse</span> <span style="color:#E8B954">Pro</span></td>
<td align="right" style="${FONT}"><span style="display:inline-block;border:1px solid #E8B954;border-radius:99px;padding:2px 8px;font-size:10px;font-weight:700;letter-spacing:.5px;white-space:nowrap;color:#E8B954">${badge}</span></td>
</tr></table>
<p style="margin:16px 0;font-size:17px;font-weight:700;letter-spacing:2px;color:#ffffff;${FONT}"><span style="display:inline-block;width:34px;height:24px;border-radius:5px;background:#E8B954;vertical-align:middle;margin-right:10px"></span><span style="vertical-align:middle">${mid}</span></p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="${FONT}"><span style="display:block;font-size:10px;letter-spacing:.8px;${soft}">${who}</span><span style="display:block;font-size:13px;font-weight:700;color:#ffffff">${esc(name.toUpperCase()) || "PRICEPULSE MEMBER"}</span></td>
<td align="right" style="${FONT}"><span style="display:block;font-size:10px;letter-spacing:.8px;${soft}">${tillLabel}</span><span style="display:block;font-size:13px;font-weight:700;color:#ffffff;white-space:nowrap">${esc(till.toUpperCase())}</span></td>
</tr></table></td></tr></table>`;
};
const label = (t: string) => `<p style="margin:0 0 6px;font-size:10px;font-weight:700;letter-spacing:.9px;color:#5B655F">${t}</p>`;
const unlockedBox = () => box(label("UNLOCKED FOR YOU") + ticks(["Unlimited Deal alerts, on email and Telegram", "More cashback on eligible orders", "Full price history, EMI cost and your monthly report"]));
function renderReceipt(d: Any, site: string, links: Any): Mail {
  const first = d.first === true;
  const plan = String(d.plan || "PricePulse Pro");
  const rows: [string, string][] = [["Plan", esc(plan)], ["Amount paid", inr(d.amount)], ["Date", day(d.paid_at)]];
  if (d.valid_until) rows.push(["Pro valid until", day(d.valid_until)]);
  const auto = d.autopay === true, bonus = Number(d.bonus_months) || 0;
  if (auto && d.next_charge) rows.push(["Next AutoPay payment", day(d.next_charge)]);
  if (d.ref) rows.push(["Payment ID", esc(d.ref)]);
  const extra = bonus > 0 ? p(`This includes <b>${bonus} extra month${bonus === 1 ? "" : "s"} free</b> for switching AutoPay on.`) : "";
  const name = String(d.name || "").replace(/\s+/g, " ").trim();
  const fn = name.split(" ")[0] || "";
  const no = Number(d.member_no);
  const founding = d.founding === true;
  const card = no > 0 ? passCard(`&#9733; ${founding ? "FOUNDING MEMBER" : "PRO MEMBER"}`, `PP &middot; ${String(no).padStart(4, "0")}`, "MEMBER", name, "VALID TILL", day(d.valid_until)) : "";
  const top = first
    ? h1(`Welcome to <span style="color:#148362">Pro</span>${fn ? ", " + esc(fn) : ""}`)
      + p(`Your membership is active.${card ? " Here is your member pass." : ""}`)
      + extra
      + card
      + (card && founding ? `<p style="margin:0 0 14px;font-size:13px;line-height:1.6;color:#5B655F;text-align:center">You are <b style="color:#10211B">Founding Member #${no}</b>. Only the first ${(Number(PLAN?.founding_limit) || 1000).toLocaleString("en-IN")} get this badge.</p>` : "")
      + unlockedBox()
      + button(`${site}/#/alerts`, "Set my first alert")
    : h1("Your Pro is renewed")
      + p(`Thank you${fn ? ", " + esc(fn) : ""}. Your PricePulse Pro now runs until <b>${day(d.valid_until)}</b>.`)
      + extra
      + card
      + button(`${site}/#/pro`, "See my membership");
  const body = top
    + label("YOUR RECEIPT")
    + box(kv(rows))
    + `<div style="height:10px;line-height:10px;font-size:10px">&nbsp;</div>`
    + note(`${auto ? "AutoPay is on: your Pro renews by itself. You can switch it off any time in My Account. " : ""}Keep this email as your receipt. Questions about this payment? Write to <a href="mailto:${SUPPORT}" style="color:#148362;white-space:nowrap">${SUPPORT}</a>.`);
  return {
    subject: first ? "Welcome to PricePulse Pro: your receipt" : `Your PricePulse Pro is renewed: receipt ${inr(d.amount)}`,
    html: layout({ preheader: first ? `Payment of ${inr(d.amount)} received. Your Pro is active.` : `Payment of ${inr(d.amount)} received. Pro runs until ${day(d.valid_until)}.`, headSub: "Payment received", body, footer: footerHtml(links, "You are receiving this because you made a payment on PricePulse.") }),
    text: plain(first ? `Welcome to PricePulse Pro${fn ? ", " + fn : ""}. Your membership is active.` : "Your PricePulse Pro is renewed.", ...(no > 0 ? [`Member number: PP ${String(no).padStart(4, "0")}`] : []), "", "Your receipt", ...rows.map(([k, v]) => `${k}: ${v.replace(/&amp;/g, "&")}`), "", `My membership: ${site}/#/pro`),
  };
}

// ---------- 7c) free month of Pro started: the same welcome as the popup on the site (guest pass), sent at once. No payment, so no receipt ----------
// d.autopay (the free month came with AutoPay): {amount, months, charge_at} = what is taken when it ends. Without it = a free month given by PricePulse.
function renderTrial(d: Any, site: string, links: Any): Mail {
  const name = String(d.name || "").replace(/\s+/g, " ").trim();
  const fn = name.split(" ")[0] || "";
  const days = Number(d.days) || planTrialDays();
  const till = day(d.free_till);
  const low = `₹${Math.min(...["pro_3m", "pro_12m"].map((c) => Math.round((Number(PLAN?.offers?.[c]?.price) || (c === "pro_3m" ? 99 : 199)) / planMonths(c))))}`;
  const lim = planFreeAlerts();
  const ap: Any = d.autopay && Number(d.autopay.amount) > 0 ? d.autopay : null;
  const on = ap ? day(ap.charge_at || d.free_till) : "";
  const body = h1(`Welcome to <span style="color:#148362">Pro</span>${fn ? ", " + esc(fn) : ""}`)
    + p(`Your free month has started. Everything Pro is on for ${days} days.`)
    + passCard("PRO GUEST", "FREE MONTH", "PRO GUEST", name, "FREE TILL", till)
    + (ap
      ? `<p style="margin:0 0 14px;font-size:13px;line-height:1.6;color:#5B655F;text-align:center">Nothing is taken today. AutoPay takes <b style="color:#10211B">${inr(ap.amount)}</b> on <b style="color:#10211B">${on}</b>, then every ${Number(ap.months) || 3} months.</p>`
      : `<p style="margin:0 0 14px;font-size:13px;line-height:1.6;color:#5B655F;text-align:center">Keep Pro after your free month for <b style="color:#10211B">${low} a month</b>. No card needed now.</p>`)
    + unlockedBox()
    + button(`${site}/#/pro`, "See what's included")
    + note(ap
      ? `Not for you? Switch AutoPay off in My Account before ${on} and nothing is taken. Your free month still runs till then.`
      : `You are not charged anything. If you do not get Pro by ${till}, your account moves to the Free plan: your first ${lim} alerts keep working, the rest are paused (never deleted).`);
  return {
    subject: "Your free month of PricePulse Pro has started",
    html: layout({ preheader: ap ? `Everything Pro is on for ${days} days. Nothing is taken till ${on}.` : `Everything Pro is on for ${days} days. No card needed.`, headSub: "Free month started", body, footer: footerHtml(links, "You are receiving this because your free month of PricePulse Pro has started.") }),
    text: plain(`Welcome to PricePulse Pro${fn ? ", " + fn : ""}. Your free month has started.`, `Everything Pro is on for ${days} days, free till ${till}.`,
      ap ? `Nothing is taken today. AutoPay takes ${inr(ap.amount)} on ${on}, then every ${Number(ap.months) || 3} months. Switch AutoPay off in My Account before ${on} and nothing is taken.` : `No card needed. Keep Pro after your free month for ${low} a month.`,
      `My membership: ${site}/#/pro`),
  };
}

// ---------- 7f) a gift of Pro was claimed ("Diwali gift"): a CONFIRMATION, worded like a receipt (15 Dec 2026, owner: the first
// wording, "gift ... free ... for you" + the AutoPay price line, landed in Gmail Promotions). No selling line here: that is in the
// reminder mail before the gift ends. Paid member = days added to their Pro ----------
function renderGift(d: Any, site: string, links: Any): Mail {
  const gift = String(d.gift || "Gift").replace(/\s+/g, " ").trim().slice(0, 40);
  const name = String(d.name || "").replace(/\s+/g, " ").trim();
  const fn = name.split(" ")[0] || "";
  const days = Number(d.days) || 30;
  const till = day(d.until);
  const no = Number(d.member_no);
  const was = d.was_pro === true;
  const founding = no > 0 && no <= (Number(PLAN?.founding_limit) || 1000);   // same badge as the receipt mail and the member page
  const card = no > 0
    ? passCard(`&#9733; ${founding ? "FOUNDING MEMBER" : "PRO MEMBER"}`, `PP &middot; ${String(no).padStart(4, "0")}`, "MEMBER", name, "VALID TILL", till)
    : passCard("PRO GUEST", esc(gift.toUpperCase()), "PRO GUEST", name, "VALID TILL", till);
  // a PAID MEMBER (owner 15 Dec 2026): his own mail = an upgrade of what he has. "+N days", old date -> new date, a thank-you. No "unlocked" list.
  if (was && no > 0) {
    const from = d.from ? day(d.from) : "";
    const dates = from ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 16px;border:1px solid #E1E6E3;border-radius:14px;background:#F6F8F7"><tr>
<td style="padding:14px 16px;${FONT}font-size:12px;color:#5B655F;letter-spacing:.06em">WAS VALID TILL<br><span style="font-size:16px;font-weight:700;color:#5B655F;letter-spacing:0;text-decoration:line-through">${from}</span></td>
<td align="center" style="padding:14px 6px;${FONT}font-size:20px;color:#148362">&rarr;</td>
<td align="right" style="padding:14px 16px;${FONT}font-size:12px;color:#148362;letter-spacing:.06em;font-weight:700">NOW VALID TILL<br><span style="font-size:18px;font-weight:800;color:#10211B;letter-spacing:0">${till}</span></td></tr></table>` : "";
    const mbody = h1(`<span style="color:#148362">+${days} days</span> on your Pro${fn ? ", " + esc(fn) : ""}`)
      + p(`Your <b>${esc(gift)}</b> is confirmed. Thank you for being a PricePulse Pro member: ${days} days were added to your membership.`)
      + dates + card
      + button(`${site}/#/pro`, "See my membership")
      + note("No payment was taken for these days. Your plan and AutoPay stay as they are.");
    return {
      subject: `Your PricePulse Pro is extended till ${till}`,
      html: layout({ preheader: `${gift} confirmed: +${days} days. Now valid till ${till}.`, headSub: "Membership extended", body: mbody, footer: footerHtml(links, "You are receiving this because you claimed this on your PricePulse account.") }),
      text: plain(`+${days} days on your PricePulse Pro${fn ? ", " + fn : ""}.`, `${gift} confirmed. Thank you for being a member.`, from ? `Was valid till ${from}. Now valid till ${till}.` : `Now valid till ${till}.`, "No payment was taken.", `My membership: ${site}/#/pro`),
    };
  }
  const body = h1(`Your PricePulse Pro is ${was ? "extended" : "active"}${fn ? ", " + esc(fn) : ""}`)
    + p(was ? `Your <b>${esc(gift)}</b> is confirmed: ${days} days were added to your membership. Your Pro is now valid till <b>${till}</b>.`
            : `Your <b>${esc(gift)}</b> is confirmed: ${days} days of PricePulse Pro. Your Pro is valid till <b>${till}</b>.`)
    + card
    + unlockedBox()
    + button(`${site}/#/pro`, "See my membership")
    + note(was ? "No payment was taken for these days." : `No payment was taken. After ${till} your account moves to the Free plan by itself.`);
  return {
    subject: `Your PricePulse Pro is ${was ? "extended" : "active"} till ${till}`,
    html: layout({ preheader: `${gift} confirmed. Pro is valid till ${till}.`, headSub: "Membership confirmation", body, footer: footerHtml(links, "You are receiving this because you claimed this on your PricePulse account.") }),
    text: plain(`Your PricePulse Pro is ${was ? "extended" : "active"}${fn ? ", " + fn : ""}.`, `${gift} confirmed: ${days} days${was ? " added" : " of PricePulse Pro"}. Valid till ${till}.`, "No payment was taken.", `My membership: ${site}/#/pro`),
  };
}

// ---------- 7b) payment failed: a real try (bank / UPI / card) that did not reach us. Once a day per person; never after a paid order ----------
function renderPayFailed(d: Any, site: string, links: Any): Mail {
  const plan = String(d.plan || "PricePulse Pro");
  // Try again = the payment opens again by itself: same plan, same way to pay (the site reads plan / method / pay=1)
  const offer = /^[a-z0-9_]{1,20}$/.test(String(d.offer || "")) ? String(d.offer) : "";
  const method = /^(upi|card)$/.test(String(d.method || "")) ? String(d.method) : "";
  const link = `${site}/#/pro/checkout?${offer ? "plan=" + offer + "&" : ""}${method ? "method=" + method + "&" : ""}pay=1`;
  const body = h1("Your payment did not go through")
    + p(`We did not receive your payment of <b>${inr(d.amount)}</b> for <b>${esc(plan)}</b>, so your Pro is not active yet.`)
    + p("If money left your account, your bank returns it by itself, usually within 5 to 7 working days.")
    + button(link, "Try again")
    + note(`The button opens the payment again with the same plan. Need help? Write to <a href="mailto:${SUPPORT}" style="color:#148362;white-space:nowrap">${SUPPORT}</a>.`);
  return {
    subject: "Your PricePulse Pro payment did not go through",
    html: layout({ preheader: `We did not receive ${inr(d.amount)}. You can try again in one tap.`, headSub: "Payment not completed", body, footer: footerHtml(links, "You are receiving this because you tried to pay on PricePulse.") }),
    text: plain("Your payment did not go through.", `We did not receive your payment of ${inr(d.amount)} for ${plan}. Your Pro is not active yet.`, "If money left your account, your bank returns it by itself, usually within 5 to 7 working days.", "", `Try again: ${link}`),
  };
}

// ---------- 8) renew reminder ----------
// d.autopay = AutoPay is on: one mail before the charge (what is taken, when, how to stop it). Otherwise "please renew";
// d.bonus_months > 0 = this member gets extra months by switching AutoPay on while renewing.
function renderRenew(d: Any, site: string, links: Any): Mail {
  const left = Math.max(1, Number(d.days_left) || 1);
  const when = day(d.expires_at);
  const trial = d.trial === true;
  const lim = planFreeAlerts();
  if (d.autopay === true) {
    const m = Number(d.months) || 3;
    const body = h1(trial ? `Your free month ends in ${left} day${left === 1 ? "" : "s"}` : `Your Pro renews in ${left} day${left === 1 ? "" : "s"}`)
      + p(`On <b>${when}</b>, AutoPay takes <b>${inr(d.amount)}</b> and your PricePulse Pro continues for ${m} months. You do not need to do anything.`)
      + box(kv([["Date", when], ["Amount", inr(d.amount)], ["Pro continues for", `${m} months`]]))
      + button(`${site}/#/account`, "Open My Account")
      + note(`Do not want to continue? Switch AutoPay off in My Account before ${when} and nothing is taken. Your account then moves to the Free plan: your first ${lim} alerts keep working, the rest are paused (never deleted).`);
    return {
      subject: trial ? `Your free month ends on ${when}: AutoPay takes ${inr(d.amount)}` : `Your PricePulse Pro renews on ${when}`,
      html: layout({ preheader: `AutoPay takes ${inr(d.amount)} on ${when}. Nothing to do.`, headSub: trial ? "Free month ending" : "Pro renews soon", body, footer: footerHtml(links, "You are receiving this because AutoPay is on for your PricePulse Pro.") }),
      text: plain(trial ? `Your free month of PricePulse Pro ends on ${when}.` : `Your PricePulse Pro renews on ${when}.`, `AutoPay takes ${inr(d.amount)} on that day and Pro continues for ${m} months. You do not need to do anything.`, `To stop it, switch AutoPay off before ${when}: ${site}/#/account`),
    };
  }
  const gift = String(d.gift || "").slice(0, 40);
  const what = gift ? `${esc(gift)} Pro` : trial ? "free month of Pro" : "Pro";
  const bonus = trial ? 0 : Number(d.bonus_months) || 0;
  const apFree = trial && d.ap_free === true ? `Switch AutoPay on and get one more month free: then ${planPrice("pro_3m")} every ${planMonths("pro_3m")} months, off any time.` : "";
  const offers = [`<b>Pro for ${planMonths("pro_3m")} months</b>: ${planPrice("pro_3m")}`, `<b>Pro for ${planMonths("pro_12m")} months</b>: ${planPrice("pro_12m")}`];
  const more = bonus > 0 ? `Renew with AutoPay and get ${bonus} extra month${bonus === 1 ? "" : "s"} free: ${planMonths("pro_3m") + bonus} months for ${planPrice("pro_3m")}, ${planMonths("pro_12m") + bonus} months for ${planPrice("pro_12m")}.` : "";
  const body = h1(`Your ${what} ends in ${left} day${left === 1 ? "" : "s"}`)
    + p(trial
      ? `Your ${gift ? esc(gift) + " of PricePulse Pro" : "free month of PricePulse Pro"} ends on <b>${when}</b>. Keep unlimited alerts and more cashback:`
      : `Your PricePulse Pro is active until <b>${when}</b>. Renew now and the new months are added after this date, so you lose no days.`)
    + box(ticks(offers))
    + (more || apFree ? `<p style="margin:12px 0 0;font-size:13px;line-height:1.6;color:#10211B;text-align:center"><b>${more || apFree}</b></p>` : "")
    + button(`${site}/#/pro`, trial ? "Keep Pro" : "Renew my Pro")
    + note(`If you do not ${trial ? "get Pro" : "renew"}, your account moves to the Free plan: your first ${lim} alerts keep working, the rest are paused (never deleted).`);
  return {
    subject: gift ? `Your ${gift} of PricePulse Pro ends on ${when}` : trial ? `Your free month of PricePulse Pro ends on ${when}` : `Your PricePulse Pro ends on ${when}`,
    html: layout({ preheader: `Before ${when}: keep unlimited alerts.`, headSub: gift ? `${gift} ending` : trial ? "Free month ending" : "Pro renewal reminder", body, footer: footerHtml(links, "You are receiving this because you have PricePulse Pro.") }),
    text: plain(gift ? `Your ${gift} of PricePulse Pro ends on ${when} (${left} days left).` : trial ? `Your free month of PricePulse Pro ends on ${when} (${left} days left).` : `Your PricePulse Pro ends on ${when} (${left} days left).`, `Pro ${planMonths("pro_3m")} months: ${planPrice("pro_3m")}`, `Pro ${planMonths("pro_12m")} months: ${planPrice("pro_12m")}`, ...(more || apFree ? [more || apFree] : []), `${trial ? "Keep Pro" : "Renew"}: ${site}/#/pro`),
  };
}

// ---------- 7d) an AutoPay charge failed (the bank may try again the same day). Once a day per mandate, 30 minutes later; never after it went through ----------
function renderAutopayFailed(d: Any, site: string, links: Any): Mail {
  const plan = String(d.plan || "PricePulse Pro");
  const till = d.pro_till ? day(d.pro_till) : "";
  const body = h1("We could not take your Pro payment")
    + p(`AutoPay tried to take <b>${inr(d.amount)}</b> for <b>${esc(plan)}</b>, and your bank did not approve it.`)
    + p("Your bank may try again today. If it goes through, you get a receipt and there is nothing else to do.")
    + p(`If it does not${till ? `, your Pro ends on <b>${till}</b> and` : ","} AutoPay is switched off, so nothing is taken later by surprise.`)
    + button(`${site}/#/account`, "Open My Account")
    + note(`Want to pay another way now? Switch AutoPay off in My Account, then renew from the Pro page. Need help? Write to <a href="mailto:${SUPPORT}" style="color:#148362;white-space:nowrap">${SUPPORT}</a>.`);
  return {
    subject: "Your PricePulse Pro AutoPay payment did not go through",
    html: layout({ preheader: `AutoPay could not take ${inr(d.amount)}. Your bank may try again today.`, headSub: "AutoPay payment failed", body, footer: footerHtml(links, "You are receiving this because AutoPay is on for your PricePulse Pro.") }),
    text: plain("We could not take your Pro payment.", `AutoPay tried to take ${inr(d.amount)} for ${plan}, and your bank did not approve it.`, "Your bank may try again today. If it goes through, you get a receipt.", `If it does not${till ? `, your Pro ends on ${till} and` : ","} AutoPay is switched off, so nothing is taken later.`, "", `My Account: ${site}/#/account`),
  };
}

// ---------- 7e) AutoPay is off: by the shopper, from the UPI app / bank, or after a renewal that did not come. Once per mandate ----------
function renderAutopayOff(d: Any, site: string, links: Any): Mail {
  const lim = planFreeAlerts();
  const till = d.pro_till ? day(d.pro_till) : "";
  const why: Record<string, string> = {
    user: "You switched AutoPay off.",
    "upi-app": "AutoPay was switched off from your UPI app or bank.",
    failed: "Your renewal payment did not go through, so AutoPay has been switched off.",
    card: "The card used for AutoPay has expired, so AutoPay has been switched off.",
  };
  const first = why[String(d.reason || "")] || "AutoPay for your PricePulse Pro has been switched off.";
  const stays = till
    ? `Your ${d.trial === true ? "free month of Pro" : "Pro"} stays on till <b>${till}</b>. After that your account moves to the Free plan: your first ${lim} alerts keep working, the rest are paused (never deleted).`
    : `Your account is on the Free plan now: your first ${lim} alerts keep working, the rest are paused (never deleted).`;
  const body = h1("AutoPay is off")
    + p(`${first} <b>Nothing more will be taken.</b>`)
    + p(stays)
    + button(`${site}/#/pro`, till ? "See my membership" : "Get Pro again")
    + note(`Changed your mind? You can switch AutoPay on again from the Pro page any time. Questions? Write to <a href="mailto:${SUPPORT}" style="color:#148362;white-space:nowrap">${SUPPORT}</a>.`);
  return {
    subject: "AutoPay is off for your PricePulse Pro",
    html: layout({ preheader: "Nothing more will be taken.", headSub: "AutoPay off", body, footer: footerHtml(links, "You are receiving this because AutoPay was on for your PricePulse Pro.") }),
    text: plain("AutoPay is off.", `${first} Nothing more will be taken.`, stays.replace(/<\/?b>/g, ""), "", `My membership: ${site}/#/pro`),
  };
}

// ---------- 9) expired ----------
function renderExpired(d: Any, site: string, links: Any): Mail {
  const trial = d.trial === true;
  const gift = String(d.gift || "").slice(0, 40);
  const lim = planFreeAlerts();
  const body = h1(gift ? `Your ${esc(gift)} of Pro has ended` : trial ? "Your free month of Pro has ended" : "Your Pro has ended")
    + p(`${gift ? `Your ${esc(gift)} of PricePulse Pro` : trial ? "Your free month of PricePulse Pro" : "Your PricePulse Pro"} ended on <b>${day(d.ended_at)}</b>. Your account is now on the Free plan with ${lim} price alerts.`)
    + p(`Nothing is deleted: your first ${lim} alerts keep working and the rest are paused. Get Pro and they all switch back on.`)
    + button(`${site}/#/pro`, "Get Pro")
    + note(`Pro: ${planPrice("pro_3m")} for ${planMonths("pro_3m")} months, or ${planPrice("pro_12m")} for ${planMonths("pro_12m")} months.`);
  return {
    subject: gift ? `Your ${gift} of PricePulse Pro has ended` : trial ? "Your free month of PricePulse Pro has ended" : "Your PricePulse Pro has ended",
    html: layout({ preheader: "Your account is now on the Free plan.", headSub: "Pro ended", body, footer: footerHtml(links, "You are receiving this because you had PricePulse Pro.") }),
    text: plain(`${gift ? `Your ${gift} of PricePulse Pro` : "Your PricePulse Pro"} ended on ${day(d.ended_at)}. You are now on the Free plan (${lim} alerts).`, "Nothing is deleted: extra alerts are paused.", `Get Pro: ${site}/#/pro`),
  };
}

// ---------- 10) support reply (your own text) ----------
function renderSupportReply(d: Any, _site: string, links: Any): Mail {
  const subj = String(d.subject || "Your message to PricePulse").slice(0, 150);
  const msg = esc(String(d.message || "")).replace(/\r?\n/g, "<br>");
  const body = `<div style="font-size:14px;line-height:1.7;color:#10211B">${msg}</div>`
    + `<p style="margin:18px 0 0;font-size:12px;line-height:1.6;color:#5B655F">Just reply to this email if you need anything else.</p>`;
  return {
    subject: subj.startsWith("Re:") ? subj : `Re: ${subj}`,
    html: layout({ preheader: String(d.message || "").slice(0, 90), headSub: "PricePulse Support", body, footer: footerHtml(links, "You are receiving this because you wrote to PricePulse support.") }),
    text: `${String(d.message || "")}\n\nJust reply to this email if you need anything else.\nPricePulse Support - ${SUPPORT}`,
  };
}

const MARKETING = new Set(["weekly", "upgrade", "report"]);
const SUPPORT_TYPES = new Set(["support_autoreply", "support_reply"]);
function renderQueued(type: string, d: Any, site: string, links: Any, unsubUrl: string): Mail | null {
  switch (type) {
    case "welcome": return renderWelcome(d, site, links);
    case "weekly": return renderWeekly(d, site, links, unsubUrl);
    case "report": return renderReport(d, site, links, unsubUrl);
    case "upgrade": return renderUpgrade(d, site, links, unsubUrl);
    case "support_autoreply": return renderAutoreply(d, site);
    case "receipt": return renderReceipt(d, site, links);
    case "pay_failed": return renderPayFailed(d, site, links);
    case "trial": return renderTrial(d, site, links);
    case "autopay_failed": return renderAutopayFailed(d, site, links);
    case "autopay_off": return renderAutopayOff(d, site, links);
    case "gift": return renderGift(d, site, links);
    case "renew": return renderRenew(d, site, links);
    case "expired": return renderExpired(d, site, links);
    case "support_reply": return renderSupportReply(d, site, links);
  }
  return null;
}
export { renderAlert, renderStock, renderQueued };
// RENDER-END

// PNG data for the two mail images (served at ?img=logo and ?img=tg)
const MAIL_IMAGES: Record<string, string> = {
  logo: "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",
  tg: "iVBORw0KGgoAAAANSUhEUgAAAC8AAAAwCAYAAACBpyPiAAAABmJLR0QA/wD/AP+gvaeTAAAEEUlEQVRogc2aXYgVVRzAf+d2rRXdldwtxYpCU6zNSMmHCjGjl+gljLaPh0oIgsLqTRSCCvqiL0iIiqSHsKigh+jDItYiWisIyQ0hNs0ilJS1WLPdWvXXQ+fG7DR378zcu3v3B/uwc//nnN+ZOd8zgRajdgMLgDlAB3AcGAYOhhDGW1lWaCaxehqwBrgGWAv0At11wseB/cDXQD/wUQjhUDPll0I9T31S/cXynFA/VG9UK9MhvUjdpv7VhHQWe9W+qZKuqA+oIy2WTvOJemErxXvUD6ZYOsmIelsrxJerP02jeJJH1XIDirpSPdIm8RovFa6AukQ91GbxGluLiM9Th9ptnOLuvPLb222awai6Mu0aUuK3Aq/nfkzTy3fAquQS47+ZTe0Cnm6bWmMuAe5JXkhOy/cBi6bfqRAPqnNr/1T4967PAe5vg8xoXKgdyRnfDUzsvOqGaex8p9SP1b5401DPL5B+34SxX905hbI1fo0r0f+tXdQQV5l5WVNL2K2enCLhU2q/erN6er22oJ5TMN9nAarA1amO2wrGgLeBp0IIgznilxbMfx1R/qpyfpkcAF4AXgkh/FYg3ZKC5VyqdlWB5QUTZvEp8DzwbgjhZPpHdRawBegNIWRtOore+QqwrFoiYY1RYDuwNYSwp15QnNZfjU95bZ2wMhuQpajDBTvLQfUhtWeynNVZ6qa4ZdytnjVJ7LcFHVTvpcB+dEC9Sa02uiXqanUwpvtKPXOS2KD+UUJ+cx754+r1OR4jaof6hDoe0+5UOxukWVRCXHVzFTg2yVkLwJ9xRddI/ApgG3BRvPQe0BdCGG2Q9OJGeddhpAIcbRDUA/wQN+Eb1AUp6fnqc8DnCfE3gPU5xImrxTIcrQJDOUacKnBd/FPdCwzG47x1wLxE7Hbgjqwhs8XyQ6jPlGxzWexXO4oYqF+WKOek2lkBvihZ8yxmxwPWvOIhnm8WZU8I4VgF+Aw4VSKDLBYCu9TVOeMvAObmiEvTD1AJIQzHCrSKpcBAHDLPaBC7omQZ75BYTb5WMpN6VIFNwDfq5ZPElemsB4ABEvJvFtiKFaE3PoWH4+IszaoSeW4NITjhirqlhaNOFrvVFYnyutTfC+ZxuLZ1TMt3NvmyIA9j6svqnSVPnjcmndOHTn2xCc1EBuOh04nahQnbvxDCW3GGnGmMAbcnxTOJbfH7KWgyzXBX7mqqi2fQEffjhZ+Telns3e3kxWbejixTf2yT+COlpFMV6FHfn0bpEfWWpsUTFQjqxhKTSlF2qItbJp6qxMLYDsdaLD2orp8S6YxKnKs+pv7chPB4bI43lH193+yHExXgSuDaxIcT9c5n/gb2JT6c2BFCONxM+U3JZ6HOB86Om4zZ8XTiaPxkZfIZsiD/AD3E7Z81NWBmAAAAAElFTkSuQmCC",
};

// R4 report period: on the 1st after 10:00 IST -> last month; on 1 January -> the whole last year. Else null.
function reportPeriod(d: Date, force = false) {
  const ist = new Date(d.getTime() + 5.5 * 3600e3);
  if (!force && !(ist.getUTCDate() === 1 && ist.getUTCHours() >= 10)) return null;
  const y = ist.getUTCFullYear(), m = ist.getUTCMonth(), at = (yy: number, mm: number) => new Date(Date.UTC(yy, mm, 1) - 5.5 * 3600e3).toISOString();
  if (m === 0) return { kind: "year", from: at(y - 1, 0), to: at(y, 0), key: "Y" + (y - 1), name: String(y - 1) };
  const s = new Date(Date.UTC(y, m - 1, 1));
  return { kind: "month", from: at(y, m - 1), to: at(y, m), key: s.toISOString().slice(0, 7), name: s.toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" }) };
}
function isDigestTime(d: Date) {
  const ist = new Date(d.getTime() + 5.5 * 3600e3);
  return ist.getUTCDay() === 0 && ist.getUTCHours() >= 10;
}
const page = (title: string, msg: string) => new Response(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PricePulse</title></head><body style="margin:0;background:#E9EEEB;${FONT}"><div style="max-width:420px;margin:40px auto;background:#fff;border-radius:14px;overflow:hidden"><div style="background:#10211B;padding:16px 20px;border-bottom:3px solid #E8B954;font-size:20px;font-weight:700;color:#fff">Price<span style="color:#18D49D">Pulse</span></div><div style="padding:22px;color:#10211B"><p style="margin:0 0 8px;font-size:18px;font-weight:800">${title}</p><p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#33443c">${msg}</p><a href="https://price-pulse.in" style="color:#148362;font-weight:700">Go to price-pulse.in</a></div></div></body></html>`, { headers: { "Content-Type": "text/html; charset=utf-8" } });

if (typeof Deno !== "undefined") Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  const dbUrl = Deno.env.get("SUPABASE_DB_URL");
  if (!dbUrl) return new Response(JSON.stringify({ error: "SUPABASE_DB_URL missing" }), { status: 500 });

  // mail images (header logo, Telegram icon)
  const imgKey = url.searchParams.get("img");
  if (imgKey !== null) {
    const b64 = MAIL_IMAGES[imgKey];
    if (!b64) return new Response("not found", { status: 404 });
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    return new Response(bin, { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=604800" } });
  }

  // one-click unsubscribe (link in the mail + List-Unsubscribe header)
  const unsub = url.searchParams.get("unsub");
  if (unsub !== null) {
    if (!/^[0-9a-f-]{36}$/i.test(unsub)) return page("Link not valid", "This unsubscribe link is not valid.");
    const s = postgres(dbUrl, { max: 1, prepare: false });
    try {
      const r = await s`select public.pp_email_unsubscribe(${unsub}::uuid) as ok`;
      return r[0]?.ok ? page("You are unsubscribed", "You will not get the weekly price email or offer emails any more. Price alerts you set still arrive by email.") : page("Link not valid", "This unsubscribe link is not valid or has expired.");
    } finally { await s.end({ timeout: 2 }); }
  }

  const dry = url.searchParams.get("dry") === "1";
  const quick = url.searchParams.get("quick") === "1";   // only the mail queue (step 3), right now
  const key = Deno.env.get("BREVO_API_KEY");
  const fromAlert = Deno.env.get("ALERT_FROM") || "";
  const fromMkt = Deno.env.get("MARKETING_FROM") || fromAlert;
  const fromSupport = Deno.env.get("SUPPORT_FROM") || fromAlert;
  const site = (Deno.env.get("SITE_URL") || "https://price-pulse.in").replace(/\/+$/, "");
  const self = `${(Deno.env.get("SUPABASE_URL") || url.origin).replace(/\/+$/, "")}/functions/v1/send-deal-alerts`;
  if (!dry && (!key || !fromAlert)) return new Response(JSON.stringify({ error: "Set BREVO_API_KEY and ALERT_FROM in Edge Function secrets" }), { status: 500 });

  const send = async (from: string, to: string, m: Mail, tag: string, extra: Any = {}) => {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": String(key), "Content-Type": "application/json", accept: "application/json" },
      body: JSON.stringify({ sender: parseFrom(from), to: [{ email: to }], subject: m.subject, htmlContent: m.html, textContent: m.text, tags: [tag], ...extra }),
    });
    const body: Any = await res.json().catch(() => ({}));
    return res.ok && body.messageId ? { ok: true, id: String(body.messageId) } : { ok: false, err: String(body.message || body.code || res.status).slice(0, 300) };
  };

  const sql = postgres(dbUrl, { max: 1, prepare: false });
  const out: Any = { dry, alerts: 0, stock: 0, weekly_queued: 0, queue: 0, sent: 0, failed: 0, skipped: 0 };
  try {
    const st = await sql`select to_jsonb(s) as j from public.pp_alert_delivery_settings s where s.id = true limit 1`;
    const links = (st[0] && st[0].j) || {};
    PLAN = ((await sql`select value as v from public.pp_site_settings where key = 'membership' limit 1`)[0] || {}).v || {};
    const types = Object.fromEntries((await sql`select type, enabled from public.pp_email_types`).map((t: Any) => [t.type, t.enabled]));

    if (!quick) {
    // 1) price alerts
    const rows = await sql`
      select n.id, n.email_to, n.product_id, n.product_name, n.target_price, n.trigger_price, n.retailer,
             a.ext_url, a.product_image,
             (select to_jsonb(p) ->> 'mrp' from public.pp_retailer_prices p
               where p.product_id = n.product_id and p.retailer = n.retailer limit 1) as mrp
      from public.pp_deal_alert_notifications n
      left join public.pp_deal_alerts a on a.id = n.alert_id
      where n.status = 'pending' order by n.created_at limit 25`;
    out.alerts = rows.length;
    for (const r of rows) {
      const m = renderAlert(r, site, links);
      if (dry) continue;
      try {
        const s = await send(fromAlert, r.email_to, m, "price-alert");
        if (s.ok) { await sql`update public.pp_deal_alert_notifications set status = 'sent', sent_at = now(), provider_message_id = ${s.id!}, error_message = null where id = ${r.id}`; out.sent++; }
        else { await sql`update public.pp_deal_alert_notifications set status = 'failed', error_message = ${s.err!} where id = ${r.id}`; out.failed++; }
      } catch (e) {
        await sql`update public.pp_deal_alert_notifications set status = 'failed', error_message = ${String(e).slice(0, 300)} where id = ${r.id}`; out.failed++;
      }
    }

    // 1b) back in stock (one email per alert; Telegram too when the user linked it). Failed mail = stays waiting, next run tries again.
    const tgKey = Deno.env.get("TELEGRAM_BOT_TOKEN") || "";
    // Telegram: product photo + text + a button to the PricePulse page (like the email). Photo fails = same message as text.
    const tgSend = async (chat: unknown, text: string, button: { label: string; url: string }, photo?: unknown) => {
      if (!tgKey || !chat) return false;
      const call = async (method: string, body: Any) => {
        const t = await fetch(`https://api.telegram.org/bot${tgKey}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ chat_id: Number(chat), parse_mode: "HTML", reply_markup: { inline_keyboard: [[{ text: button.label, url: button.url }]] }, ...body }) });
        return !!((await t.json().catch(() => ({}))) as Any).ok;
      };
      if (okUrl(photo) && await call("sendPhoto", { photo: String(photo).trim(), caption: text })) return true;
      return call("sendMessage", { text, link_preview_options: { is_disabled: true } });
    };
    await sql`select public.pp_stock_alerts_upgrade()`; // a link alert whose product is now in the catalog becomes a catalog alert
    const due = await sql`select * from public.pp_stock_alerts_due(40)`;
    out.stock = due.length;
    for (const r of due) {
      if (dry) continue;
      try {
        const m = renderStock(r, site, links);
        const s = r.email_to ? await send(fromAlert, r.email_to, m, "back-in-stock") : { ok: false, err: "no email" };
        let tgOk = false;
        if (r.chat_id) {
          const link = r.kind === "link" ? `${site}/#/find/${encodeURIComponent(String(r.link || ""))}` : `${site}/#/product/${encodeURIComponent(r.product_id)}`;
          tgOk = await tgSend(r.chat_id, `✅ <b>Back in stock</b>\n${esc(shortName(r.product_name))}\n\n<b>${inr(r.price)}</b> at ${esc(r.retailer)}${r.kind === "link" ? "\n<i>Seen in stock by PricePulse. Check the store before you buy.</i>" : ""}`, { label: "See it on PricePulse", url: link }, r.image);
        }
        if (s.ok || tgOk) { await sql`update public.pp_stock_alerts set status = 'sent', sent_at = now(), sent_price = ${r.price}, sent_retailer = ${r.retailer} where id = ${r.id}`; out.sent++; }
        else out.failed++;
      } catch (_e) { out.failed++; }
    }

    // 1c) M: triggered price alerts -> Telegram (once per trigger, last 3 days; pp_tg_alert_sent remembers what went out)
    out.telegram = 0;
    if (tgKey) {
      const trig = await sql`select a.id, a.product_id, a.product_name, a.target_price, a.triggered_price, a.triggered_retailer, a.triggered_at, l.chat_id,
          coalesce(nullif(a.product_image, ''),
                   (select m.stored_url from public.pp_image_mirror m where m.src_url = coalesce(nullif(c.live_image_url, ''), c.image_url) and m.verdict in ('ok', 'dup') and m.stored_url <> '' limit 1),
                   nullif(c.live_image_url, ''), c.image_url) as image
        from public.pp_deal_alerts a join public.pp_tg_links l on l.user_id = a.user_id and l.chat_id is not null
        left join public.pp_catalog_products c on c.product_id = a.product_id
        where a.status = 'triggered' and a.triggered_at > now() - interval '3 days'
          and not exists (select 1 from public.pp_tg_alert_sent s where s.alert_id = a.id and s.triggered_at = a.triggered_at)
          and public.pp_tg_alert_allowed(a.user_id) limit 60`;
      for (const r of trig) {
        if (dry) { out.telegram++; continue; }
        try {
          const below = Number(r.target_price) - Number(r.triggered_price);
          const ok = await tgSend(r.chat_id, `🔔 <b>Your price target was reached</b>\n${esc(shortName(r.product_name))}\n\n<b>${inr(r.triggered_price)}</b>${r.triggered_retailer ? " at " + esc(r.triggered_retailer) : ""}\nYour target ${inr(r.target_price)}${below > 0 ? ` · ${inr(below)} below` : ""}\n<i>Prices change often.</i>`, { label: "See the price on PricePulse", url: `${site}/#/product/${encodeURIComponent(r.product_id)}` }, r.image);
          if (ok) { await sql`insert into public.pp_tg_alert_sent (alert_id, triggered_at) values (${r.id}, ${r.triggered_at}) on conflict do nothing`; out.telegram++; }
          else out.failed++;
        } catch (_e) { out.failed++; }
      }
    }

    // 2) weekly price email -> queue (Sunday after 10:00 IST, opt-in, not unsubscribed)
    if (types.weekly && isDigestTime(new Date()) && !dry) {
      const users = await sql`select o.user_id, o.email from public.pp_digest_optin o
        left join public.pp_email_prefs e on e.user_id = o.user_id
        where o.enabled and coalesce(o.email, '') <> '' and not coalesce(e.marketing_off, false)
          and (o.last_sent is null or o.last_sent < now() - interval '6 days') limit 50`;
      for (const u of users) {
        const ids = (await sql`select product_id from public.wishlist_items where user_id = ${u.user_id} union select product_id from public.pp_deal_alerts where user_id = ${u.user_id} limit 15`).map((x: Any) => x.product_id);
        await sql`update public.pp_digest_optin set last_sent = now() where user_id = ${u.user_id}`;
        if (!ids.length) continue;
        const now = await sql`select * from public.pp_best_now(${ids})`;
        const week = await sql`select product_id, min(price) p from public.pp_retailer_price_history where product_id = any(${ids}) and availability = 'in_stock' and checked_at between now() - interval '8 days' and now() - interval '6 days' group by 1`;
        const names = await sql`select product_id, name from public.pp_catalog_products where product_id = any(${ids})`;
        const items = ids.map((id: string) => {
          const n: Any = now.find((x: Any) => x.product_id === id), w: Any = week.find((x: Any) => x.product_id === id);
          return { product_id: id, name: names.find((x: Any) => x.product_id === id)?.name || id, now: n ? Number(n.price) : null, retailer: n?.retailer || null, week: w ? Number(w.p) : null };
        });
        const q = await sql`select public.pp_email_enqueue('weekly', ${u.user_id}, ${u.email}, ${sql.json({ items })}, ${"weekly:" + u.user_id + ":" + new Date().toISOString().slice(0, 10)}) as id`;
        if (q[0]?.id) out.weekly_queued++;
      }
    }

    // 2b) R4 monthly report -> queue (1st after 10:00 IST; 1 Jan = the year; once per user per period; only when it has something; dry=1 only counts)
    const rp = types.report ? reportPeriod(new Date(), dry) : null;
    if (rp) {
      const users = await sql`select s.user_id, u.email from public.pp_report_users() s join auth.users u on u.id = s.user_id
        left join public.pp_email_prefs e on e.user_id = s.user_id
        where coalesce(u.email, '') <> '' and not coalesce(e.marketing_off, false)
          and not exists (select 1 from public.pp_email_queue q where q.dedupe_key = 'report:' || s.user_id || ':' || ${rp.key})
        limit 500`;
      out.report_users = users.length;
      for (const u of users) {
        const r = (await sql`select public.pp_report(${u.user_id}, ${rp.from}::timestamptz, ${rp.to}::timestamptz) as j`)[0]?.j || {};
        const has = Number(r.found) > 0 || Number(r.drop_total) > 0 || Number(r.hits) > 0 || (Array.isArray(r.buy) && r.buy.length > 0);
        if (!has) continue;
        out.report_due = (out.report_due || 0) + 1;
        if (dry) continue;
        const q = await sql`select public.pp_email_enqueue('report', ${u.user_id}, ${u.email}, ${sql.json({ ...r, kind: rp.kind, period_name: rp.name })}, ${"report:" + u.user_id + ":" + rp.key}) as id`;
        if (q[0]?.id) out.report_queued = (out.report_queued || 0) + 1;
      }
    }

    }

    // 3) the mail queue
    const q = await sql`
      select q.id, q.type, q.email_to, q.data,
             coalesce(q.user_id, (select u.id from auth.users u where lower(u.email) = q.email_to limit 1)) as uid
      from public.pp_email_queue q where q.status = 'pending' and (q.send_after is null or q.send_after <= now()) order by q.created_at limit 30`;
    out.queue = q.length;
    for (const r of q) {
      try {
        let unsubUrl = "";
        if (MARKETING.has(r.type) && r.uid) {
          const pr = await sql`insert into public.pp_email_prefs (user_id) values (${r.uid}) on conflict (user_id) do update set user_id = excluded.user_id returning token, marketing_off`;
          if (pr[0]?.marketing_off && !r.data?.test) { await sql`update public.pp_email_queue set status = 'skipped', error_message = 'unsubscribed' where id = ${r.id}`; out.skipped++; continue; }
          unsubUrl = `${self}?unsub=${pr[0].token}`;
        }
        const m = renderQueued(r.type, r.data || {}, site, links, unsubUrl);
        if (!m) { await sql`update public.pp_email_queue set status = 'failed', error_message = 'unknown type' where id = ${r.id}`; out.failed++; continue; }
        if (dry) continue;
        // claim it first: a run that starts at the same moment (cron + ?quick=1) gets no row here and sends nothing
        const mine = await sql`update public.pp_email_queue set status = 'sent', sent_at = now() where id = ${r.id} and status = 'pending' returning id`;
        if (!mine.length) continue;
        const from = MARKETING.has(r.type) ? fromMkt : SUPPORT_TYPES.has(r.type) ? fromSupport : fromAlert;
        const extra: Any = {};
        if (SUPPORT_TYPES.has(r.type)) extra.replyTo = { email: parseFrom(fromSupport).email };
        if (unsubUrl) extra.headers = { "List-Unsubscribe": `<${unsubUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
        const s = await send(from, r.email_to, m, r.type.replace(/_/g, "-"), extra);
        if (s.ok) { await sql`update public.pp_email_queue set provider_message_id = ${s.id!}, error_message = null where id = ${r.id}`; out.sent++; }
        else { await sql`update public.pp_email_queue set status = 'failed', sent_at = null, error_message = ${s.err!} where id = ${r.id}`; out.failed++; }
      } catch (e) {
        await sql`update public.pp_email_queue set status = 'failed', sent_at = null, error_message = ${String(e).slice(0, 300)} where id = ${r.id}`; out.failed++;
      }
    }
  } finally {
    await sql.end({ timeout: 2 });
  }
  return new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json" } });
});
