/* PricePulse extension V1.4 - shared engine (store pages + price-pulse.in bridge).
   1) readDetails(): the product's full details (brand, model, RAM, storage, colour, size, category, all spec rows)
      from what the page itself states. Nothing is guessed: a value is kept only when the page states it clearly,
      in the right format, and two places on the page do not disagree.
   2) signature() + match(): STRICT same-product check (brand + model + variant must be equal; refurbished,
      combos and accessories never match). Unsure = "similar", never shown as the same product.
   3) parseSearch() + liveCompare(): the shopper's own browser reads other stores' SEARCH pages (fetched by the
      background script, no tabs opened), finds the same product and its price. Amazon is never fetched. */
(() => {
  if (window.__ppEngine) return;
  const E = {};

  /* ---------- small helpers ---------- */
  const clean = s => String(s == null ? '' : s).replace(/[‎‏​‪-‮﻿]/g, '').replace(/â€[\u0080-\u009f‘’“”•–—˜™šœžŸ]?/g, m => { const c = m.charAt(2); return !c ? '"' : '‘’“”•'.includes(c) ? '-' : (c === '˜' || c === '™') ? "'" : '"'; }).replace(/\s+/g, ' ').trim();
  const num = t => {
    if (t == null) return null;
    if (typeof t === 'number') return isFinite(t) && t > 0 ? t : null;
    const m = String(t).replace(/\s/g, '').match(/(?:₹|Rs\.?|INR)?([\d,]+(?:\.\d{1,2})?)/i);
    if (!m) return null;
    const v = parseFloat(m[1].replace(/,/g, ''));
    return isFinite(v) && v > 0 ? v : null;
  };
  const cleanDomain = d => String(d || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#]/)[0];
  const hostOf = u => { try { return new URL(u).hostname.toLowerCase(); } catch (e) { return ''; } };
  const onDomain = (u, d) => { const h = hostOf(u); d = cleanDomain(d); return !!d && (h === d || h.endsWith('.' + d)); };
  const safeRe = src => { try { return src ? new RegExp(src, 'i') : null; } catch (e) { return null; } };
  E.clean = clean; E.num = num; E.cleanDomain = cleanDomain; E.onDomain = onDomain;
  // V2.1.81 GLOBAL: a pre-order page shows a small amount to pay now ("Pre-Book at ₹5,000", "Booking amount ₹999") and some stores put
  // THAT in the page's product data (Vijay Sales). It is never the product's price.
  //   E.bookingAmounts(text) = the amounts named right after such words
  //   E.priceNearBooking(text, amount) = the real price written before those words (at least 3x the amount), or null
  const BOOK_RE = /\b(?:pre[\s-]?book(?:ing)?|pre[\s-]?order|book(?:ing)?\s+(?:now\s+)?(?:at|for|with|amount)|token\s+amount|advance\s+(?:amount|payment)|reserve\s+(?:now\s+)?(?:at|for|with))[^₹\d]{0,30}(?:₹|rs\.?)\s?(\d[\d,]*(?:\.\d{1,2})?)/gi;
  E.bookingAmounts = text => {
    const out = new Set(), t = String(text || '');
    for (const m of t.matchAll(BOOK_RE)) { const v = num(m[1]); if (v > 0) out.add(v); }
    return out;
  };
  E.priceNearBooking = (text, amount) => {
    const t = String(text || '').replace(/\s+/g, ' ');
    for (const m of t.matchAll(BOOK_RE)) {
      if (num(m[1]) !== amount) continue;
      const before = t.slice(Math.max(0, m.index - 1500), m.index), list = [];
      for (const p of before.matchAll(/(?:₹|rs\.?)\s?(\d[\d,]*(?:\.\d{1,2})?)(\s?\/\s?(?:mo|month)|\s?(?:per|a)\s?month)?/gi)) {
        const v = num(p[1]); if (!(v >= amount * 3) || p[2]) continue;
        const lead = before.slice(Math.max(0, p.index - 28), p.index).toLowerCase();
        if (/(m\.?r\.?p|emi|save|saving|off|discount|cashback|upto|up to|extra|exchange|bonus|worth|was|from)\W*$/.test(lead)) continue;
        list.push({ v, i: p.index });
      }
      if (!list.length) continue;
      // "₹2,14,999 ₹1,64,999": an unlabelled struck price first, the price right after it
      const a = list[0], b = list[1];
      return b && b.i - a.i < 40 && b.v < a.v && b.v >= a.v * 0.4 ? b.v : a.v;
    }
    return null;
  };

  /* ---------- store rules: ONLY from the database (Admin > Extension: stores) ----------
     V2.1.64: the built-in copies (product-code patterns, search pages, sectors) are gone; every store, old or new,
     is one row in pp_ext_store_rules, so a new store needs no extension update. */
  const NEVER_FETCH = new Set(['amazon']);

  E.DEFAULT_STORES = [
    ['amazon', 'Amazon', 'amazon.in'], ['flipkart', 'Flipkart', 'flipkart.com'], ['shopsy', 'Shopsy', 'shopsy.in'],
    ['croma', 'Croma', 'croma.com'], ['reliance-digital', 'Reliance Digital', 'reliancedigital.in'],
    ['vijay-sales', 'Vijay Sales', 'vijaysales.com'], ['tata-cliq', 'Tata CLiQ', 'tatacliq.com'],
    ['myntra', 'Myntra', 'myntra.com'], ['ajio', 'AJIO', 'ajio.com'], ['nykaa', 'Nykaa', 'nykaa.com'],
    ['nykaafashion', 'Nykaa Fashion', 'nykaafashion.com'], ['purplle', 'Purplle', 'purplle.com'],
    ['jiomart', 'JioMart', 'jiomart.com'], ['meesho', 'Meesho', 'meesho.com'], ['adidas', 'Adidas', 'adidas.co.in'], ['samsung-shop', 'Samsung', 'samsung.com'], ['snapdeal', 'Snapdeal', 'snapdeal.com'], ['bigbasket', 'BigBasket', 'bigbasket.com'], ['blinkit', 'Blinkit', 'blinkit.com'], ['zepto', 'Zepto', 'zepto.com'], ['swiggy-instamart', 'Swiggy Instamart', 'instamart.in'], ['dell-store', 'Dell', 'dellstore.com'], ['nike', 'Nike', 'nike.in'], ['lenovo-store', 'Lenovo', 'lenovo.com'], ['hp-store', 'HP', 'hp.com'], ['ikea', 'IKEA', 'ikea.com']
  ].map(([slug, name, domain]) => ({ slug, name, domain, enabled: true }));

  E.rule = (s, field) => {
    if (!s) return '';
    const v = s[field];
    if (v != null && String(v).trim() !== '') return v;
    if (field === 'sectors') return '*';
    // V2.0.2: no built-in Cuelinks default any more: Admin > Affiliate links (live) decides, see E.setAffiliate
    return '';
  };
  E.productKeyOf = (url, s) => {
    let u; try { u = new URL(url); } catch (e) { return ''; }
    const re = safeRe(E.rule(s, 'key_regex'));
    const where = u.pathname + u.search;
    if (re) {
      const m = where.match(re);
      if (m && m[1] && /^[A-Za-z0-9_-]{3,120}$/.test(m[1])) return s.slug === 'amazon' || /pid/.test(String(re)) ? m[1].toUpperCase() : m[1];
      // V2.1.51 GLOBAL: the store rule did not match this address: fall through to the generic shapes below instead of giving up
    }
    const m = u.pathname.match(/\/(?:products?|p|pd)\/([A-Za-z0-9][A-Za-z0-9_-]{2,119})\/?$/i);
    return m ? m[1] : '';
  };
  E.storeOf = (url, stores) => (stores || []).filter(s => s && s.domain && onDomain(url, s.domain))
    .sort((a, b) => cleanDomain(b.domain).length - cleanDomain(a.domain).length)[0] || null;
  let AFFCFG = null, AFFAUTO = []; // V2.0.2: Admin > Affiliate links + Cuelinks status per store, sent by the background script (5 min)
  E.setAffiliate = (c, auto) => { AFFCFG = c && typeof c === 'object' ? c : null; AFFAUTO = Array.isArray(auto) ? auto : []; };
  // 24 Dec 2026: the Amazon tracking ID is in Admin > Affiliate links with one switch per place. Here: the Extension switch. Off, missing or no ID = no tag.
  E.amazonTag = () => { const c = AFFCFG, id = String((c && c.amazon_id) || ''); return c && c.amazon_on && c.amazon_on.ext === true && /^[a-z0-9-]+-21$/.test(id) ? id : ''; };
  const nmA = x => String(x || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
  // is this store's link wrapped in Cuelinks? Admin: per store Auto (Cuelinks approved) / ON / OFF (same rule as the website)
  E.affOn = s => {
    const c = AFFCFG; if (!c || !c.cuelinks_enabled || !c.cuelinks_cid || !s) return false;
    const keys = [nmA(s.name), nmA(s.slug)].filter(Boolean);
    if (Number(c.mode_v) >= 2) {
      const sm = c.store_mode && typeof c.store_mode === 'object' ? c.store_mode : {};
      for (const n of Object.keys(sm)) if (keys.includes(nmA(n))) { if (sm[n] === 'on') return true; if (sm[n] === 'off') return false; }
      const e = AFFAUTO.find(x => keys.includes(nmA(x.store)) || keys.includes(nmA(x.slug)));
      return !!(e && e.link_allowed);
    }
    return !Array.isArray(c.cuelinks_stores) || c.cuelinks_stores.some(x => keys.includes(nmA(x)));
  };
  E.affiliate = (url, s) => {
    if (!url) return url;
    try {
      let u = new URL(url);
      // V2.0.3 FRESH LINK: a Cuelinks link made by someone else is opened up and rebuilt with OUR id (or left plain); other tracking ids are removed
      if (/(^|\.)linksredirect\.com$/.test(u.hostname) && u.searchParams.get('url')) { u = new URL(u.searchParams.get('url')); if (!/^https?:$/.test(u.protocol)) return url; }
      [...u.searchParams.keys()].forEach(k => { if (/^(utm_.*|affid|affExtParam\d|aff_id|aff_source|affiliate|clickid|subid\d*|cjevent|irclickid|ranMID|ranEAID|ranSiteID|tracking_id|cmpid|admitad_uid|aff_sub\d*|clickref|ranSiteID|gclid|fbclid)$/i.test(k)) u.searchParams.delete(k); });
      if (/(^|\.)amazon\.in$/.test(u.hostname)) { ['tag', 'ascsubtag', 'linkCode', 'linkId', 'creative', 'creativeASIN', 'camp'].forEach(k => u.searchParams.delete(k)); const tg = E.amazonTag(); if (tg) u.searchParams.set('tag', tg); return u.toString(); } // a tag already inside the link (someone else's) is removed; ours is added only while the Extension switch is on
      if (/fktr\.in|ekaro|earnkaro/i.test(u.hostname)) return url; // EarnKaro is not used: such a link is passed through untouched (cannot be opened up)
      const t = E.rule(s, 'aff_template'); // a store's own template set in Admin > Extension stores
      if (t && t.includes('{url}')) return t.replace('{url}', encodeURIComponent(u.toString()));
      // V2.0.2: Admin > Affiliate links (same switch the site uses): Cuelinks ON + this store ticked = wrapped; OFF / unticked = plain link
      if (AFFCFG && E.affOn(s)) {
        const c = AFFCFG, f = String(c.cuelinks_format || 'https://linksredirect.com/?cid={cid}&source=linkkit&url={url}');
        if (/^https:\/\//.test(f) && f.includes('{url}')) return f.replace('{cid}', encodeURIComponent(String(c.cuelinks_cid))).replace('{url}', encodeURIComponent(u.toString()));
      }
      return u.toString();
    } catch (e) { return url; }
  };
  E.searchUrl = (s, q) => {
    const t = E.rule(s, 'search_url');
    if (!t || !t.includes('{q')) return '';
    return t.replace(/\{q-\}/g, encodeURIComponent(q.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''))).replace(/\{q\}/g, encodeURIComponent(q));
  };

  /* ---------- 1) product details from the page ---------- */
  // JSON-LD blocks (arrays and @graph)
  E.ldAll = doc => {
    const out = [];
    const walk = x => { if (!x || typeof x !== 'object') return; if (Array.isArray(x)) return x.forEach(walk); out.push(x); if (x['@graph']) walk(x['@graph']); };
    for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) { try { walk(JSON.parse(s.textContent)); } catch (e) { /* broken */ } }
    return out;
  };
  const isType = (x, t) => x && (x['@type'] === t || (Array.isArray(x['@type']) && x['@type'].includes(t)));
  E.ldProduct = doc => E.ldAll(doc).find(x => isType(x, 'Product') || isType(x, 'ProductGroup')) || null;
  // V1.4.5: do two product names talk about the same product? (brand + model words, bracket part ignored)
  const WSTOP = /^(the|and|with|for|gb|tb|ram|rom|online|buy|best|price|new|latest|in|at|of|5g|4g|lte)$/;
  const wordsOf = t => String(t || '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w.length > 1 && !WSTOP.test(w));
  E.agrees = (a, b) => { const x = wordsOf(a), y = wordsOf(b); if (!x.length || !y.length) return true; const sb = new Set(y); return x.filter(w => sb.has(w)).length / Math.min(x.length, y.length) >= 0.5; };

  // sections that are NOT this product (ads, "similar", "customers also bought", reviews ...)
  const NOT_MAIN = /similar|recommend|sponsor|also[-_ ]?(bought|viewed|like)|carousel|related|frequently|people[-_ ]?also|compare[-_ ]?with|review|question|q-?and-?a|footer|header|nav-?menu|megamenu|cross[-_]?sell|upsell|bundle|widget-?reco/i;
  const outsideMain = el => {
    for (let n = el, i = 0; n && n.nodeType === 1 && i < 14; n = n.parentElement, i++) {
      if (/^(FOOTER|HEADER|NAV|ASIDE)$/.test(n.tagName) && !/breadcrumb/i.test((n.className || '') + ' ' + (n.getAttribute('aria-label') || ''))) return true;
      const sig = (n.id || '') + ' ' + (typeof n.className === 'string' ? n.className : '');
      if (NOT_MAIN.test(sig)) return true;
    }
    return false;
  };

  const JUNK_VAL = /₹|rs\.?\s?\d|free delivery|add to (cart|bag)|buy now|click here|see (more|all)|view (more|all|details)|read more|know more|out of stock|sold out|visit the|write a review|\bemi\b|cashback|coupon/i;
  const JUNK_KEY = /customer|grievance|registered (name|office|address)|e-?mail|phone number|contact|address|helpline|importer|packer|marketed by|seller|customer support|support (email|number|phone)/i;
  const normKey = k => clean(k).toLowerCase().replace(/[:：‏‎]+$/g, '').replace(/[^a-z0-9 /&+().-]/g, '').replace(/\s+/g, ' ').trim();

  // spec rows: tables (2 cells), dl, "Key : Value" list items inside spec / detail sections
  const SPEC_HEAD = /specification|product details|technical details|product information|additional information|item details|features? & details|general|display|memory|storage|camera|battery|dimensions|warranty|other details|material|ingredients|key features/i;
  function specRows(doc, rule) {
    const rows = [];
    const add = (k, v, src) => {
      k = normKey(k); v = clean(v);
      if (!k || !v || k.length > 60 || v.length > 200 || k === v.toLowerCase() || !/^[a-z]/.test(k)) return;
      if (/^(asin|device|confirm|exchange|know more)$/.test(k) || /^(details?|exchange|know more)$/i.test(v)) return;   // V1.5.14: page noise, not product specs
      if (JUNK_VAL.test(v) || /^(yes|no)$/i.test(k)) { if (!/^(yes|no)$/i.test(v)) return; }
      if (JUNK_KEY.test(k) || !/[a-z0-9]/i.test(v)) return;   // the store's own contact / seller details are not product specs
      rows.push({ k, v, src });
    };
    // Admin rule for this store: a CSS selector for spec rows (each row: first child = key, last child = value)
    const sel = rule && E.rule(rule, 'spec_selector');
    if (sel) { try { for (const r of doc.querySelectorAll(sel)) { const c = [...r.children]; if (c.length >= 2) add(c[0].textContent, c[c.length - 1].textContent, 'admin'); } } catch (e) {} }
    for (const tr of doc.querySelectorAll('table tr')) {
      const c = [...tr.children].filter(x => /^(TD|TH)$/.test(x.tagName));
      if (c.length !== 2 || outsideMain(tr)) continue;
      add(c[0].textContent, c[1].textContent, 'table');
    }
    for (const dl of doc.querySelectorAll('dl')) {
      if (outsideMain(dl)) continue;
      const dts = dl.querySelectorAll('dt');
      for (const dt of dts) { const dd = dt.nextElementSibling; if (dd && dd.tagName === 'DD') add(dt.textContent, dd.textContent, 'table'); }
    }
    // Amazon detail bullets "Brand ‏ : ‎ boAt" and lists under a spec heading
    for (const li of doc.querySelectorAll('#detailBullets_feature_div li, #detailBulletsWrapper_feature_div li, #productDetails_feature_div li')) {
      const t = clean(li.textContent); const m = t.match(/^([^:]{2,60}?)\s*:\s*(.{1,200})$/);
      if (m) add(m[1], m[2], 'table');
    }
    for (const h of doc.querySelectorAll('h2,h3,h4,[class*="heading"],[class*="title"]')) {
      const ht = clean(h.textContent);
      if (ht.length > 40 || !SPEC_HEAD.test(ht) || outsideMain(h)) continue;
      // the rows are often next to the heading, not inside its parent (Croma: <li><h3>…</h3></li><li>rows</li>)
      let box = h.parentElement;
      for (let i = 0; i < 3 && box && clean(box.textContent).length < ht.length + 15; i++) box = box.parentElement;
      if (!box || box === doc.body) continue;
      let n = 0;
      for (const li of box.querySelectorAll('li')) {
        if (n++ > 60) break;
        if (li.children.length > 3) continue;
        const t = clean(li.textContent); const m = t.match(/^([A-Za-z][^:]{1,50}?)\s*:\s*(.{1,200})$/);
        if (m) add(m[1], m[2], 'list');
      }
      // two-column div rows: <div><span>Key</span><span>Value</span></div>
      for (const d of box.querySelectorAll('div,li')) {
        if (n++ > 120) break;
        const c = [...d.children];
        if (c.length !== 2 || c.some(x => x.children.length > 2)) continue;
        const k = clean(c[0].textContent), v = clean(c[1].textContent);
        if (k && v && k.length <= 40 && !/[.!?]$/.test(k)) add(k, v, 'list');
      }
    }
    // repeated "label + value" boxes, whatever the markup (Flipkart, Croma, Reliance Digital, Myntra...): a parent
    // whose children are mostly small boxes holding exactly two pieces of text, a short label and its value.
    // Only below the product title (menus and breadcrumbs sit above it). Tested on live pages 28 Oct 2026.
    pairBoxes(doc, add);
    return rows;
  }
  function pairBoxes(doc, add) {
    const memo = new WeakMap();
    const leaves = el => {               // up to 3 pieces of visible text inside el
      if (memo.has(el)) return memo.get(el);
      let out = [];
      if (!el.children.length) { const t = clean(el.textContent); if (t) out = [t]; }
      else for (const c of el.children) {
        if (/^(SCRIPT|STYLE|SVG|svg|NOSCRIPT|BUTTON|IMG|PICTURE|SELECT|INPUT|TEXTAREA)$/.test(c.tagName)) continue;
        out = out.concat(leaves(c)); if (out.length > 2) break;
      }
      out = out.slice(0, 3); memo.set(el, out); return out;
    };
    const h1 = doc.querySelector('h1');
    const all = doc.body ? doc.body.getElementsByTagName('*') : [];
    let found = 0;
    for (let i = 0; i < all.length && i < 60000; i++) {
      const p = all[i], kids = p.children;
      if (kids.length < 3 || kids.length > 80) continue;
      if (h1 && !p.contains(h1) && (p.compareDocumentPosition(h1) & 4)) continue;   // 4 = the title comes after this box
      const pairs = [];
      for (const c of kids) {
        const l = leaves(c);
        if (l.length === 2 && l[0].length <= 40 && !/[.!?]$/.test(l[0]) && l[1].length <= 200) pairs.push(l);
      }
      if (pairs.length < 3 || pairs.length < kids.length * 0.7 || outsideMain(p)) continue;
      for (const [k, v] of pairs) { add(k, v, 'pairs'); found++; }
      if (found > 400) break;
    }
  }

  // canonical fields + format checks (a value that fails its format is thrown away, never "fixed")
  const FIELD_KEYS = {
    brand: ['brand', 'brand name', 'brands'],
    model: ['model', 'model name', 'model number', 'item model number', 'model no', 'model no.', 'model id'],
    ram: ['ram', 'ram size', 'memory (ram)', 'ram capacity', 'installed ram'],
    storage: ['internal storage', 'storage', 'rom', 'internal memory', 'storage capacity', 'hard disk capacity', 'ssd capacity', 'inbuilt storage', 'memory storage capacity'],
    color: ['color', 'colour', 'color name', 'colour name', 'shade', 'color family'],
    size: ['size', 'clothing size', 'shoe size'],
    screen: ['display size', 'screen size', 'standing screen display size'],
    gtin: ['ean', 'gtin', 'upc', 'barcode', 'ean code', 'gtin13', 'gtin-13', 'isbn'],
    mpn: ['mpn', 'manufacturer part number', 'part number', 'style code', 'article code', 'sku code'],
    qty: ['net quantity', 'net content', 'net volume', 'net weight', 'quantity', 'volume', 'pack size', 'item volume'],
    os: ['operating system', 'os'],
    processor: ['processor', 'processor name', 'processor type', 'chipset', 'cpu model'],
    battery: ['battery capacity', 'battery', 'battery power'],
    material: ['material', 'fabric', 'outer material', 'material type'],
    gender: ['gender', 'ideal for', 'department'],
    warranty: ['warranty', 'warranty summary', 'manufacturer warranty']
  };
  const KEY_TO_FIELD = {};
  for (const [f, ks] of Object.entries(FIELD_KEYS)) for (const k of ks) KEY_TO_FIELD[k] = f;

  const gtinOk = g => {
    if (!/^\d{8}$|^\d{12,14}$/.test(g)) return false;
    const d = g.split('').map(Number), chk = d.pop();
    let s = 0; d.reverse().forEach((x, i) => { s += x * (i % 2 === 0 ? 3 : 1); });
    return (10 - (s % 10)) % 10 === chk;
  };
  const memVal = v => { const m = clean(v).match(/^(\d+(?:\.\d+)?)\s*(GB|TB|MB)\b/i); return m ? `${+m[1]} ${m[2].toUpperCase()}` : null; };
  const qtyVal = v => {
    const m = clean(v).match(/^(\d+(?:\.\d+)?)\s*(ml|millilitre|milliliter|l|ltr|litre|liter|g|gm|gms|gram|grams|kg|mg|count|pcs|pieces|n)\b/i);
    if (!m) return null;
    let n = +m[1], u = m[2].toLowerCase();
    if (/^(l|ltr|litre|liter)$/.test(u)) { n *= 1000; u = 'ml'; } else if (/^mill/.test(u)) u = 'ml';
    else if (u === 'kg') { n *= 1000; u = 'g'; } else if (/^(gm|gms|gram|grams)$/.test(u)) u = 'g';
    else if (/^(pcs|pieces|n|count)$/.test(u)) u = 'pcs';
    return `${+n.toFixed(2)} ${u}`;
  };
  const FORMAT = {
    brand: v => { v = clean(v).replace(/^visit the\s+|\s+store$/gi, '').replace(/^brand\s*:\s*/i, ''); return v.length >= 2 && v.length <= 40 && /[a-z]/i.test(v) && !/[|,;]{1}.*[|,;]/.test(v) && !/^(generic|unbranded|na|n\/a|other|others)$/i.test(v) ? v : null; },
    model: v => { v = clean(v); return v.length >= 2 && v.length <= 60 && /[a-z0-9]/i.test(v) && !/^(na|n\/a|-|not applicable)$/i.test(v) ? v : null; },
    ram: memVal, storage: memVal,
    color: v => { v = clean(v); return v.length >= 3 && v.length <= 40 && /^[a-z][a-z &/'-]*$/i.test(v) && !/^(na|n\/a|multi|multicolou?r|as per image|assorted)$/i.test(v) ? v.replace(/\b\w/g, c => c.toUpperCase()) : null; },
    size: v => { v = clean(v); return v.length <= 20 && /^[a-z0-9 ./-]+$/i.test(v) ? v.toUpperCase() : null; },
    screen: v => { const m = clean(v).match(/(\d+(?:\.\d+)?)\s*(?:cm|inch|inches|in|")/i); return m ? clean(v).slice(0, 40) : null; },
    gtin: v => { const g = clean(v).replace(/\D/g, ''); return gtinOk(g) ? g : null; },
    mpn: v => { v = clean(v); return v.length >= 3 && v.length <= 40 && /^[A-Za-z0-9][A-Za-z0-9 ./_-]*$/.test(v) ? v.toUpperCase() : null; },
    qty: qtyVal,
    os: v => { v = clean(v); return v.length <= 40 ? v : null; },
    processor: v => { v = clean(v); return v.length <= 80 ? v : null; },
    battery: v => { const m = clean(v).match(/(\d{3,5})\s*mAh/i); return m ? `${m[1]} mAh` : null; },
    material: v => { v = clean(v); return v.length <= 60 && /^[a-z][a-z0-9 ,%&/-]*$/i.test(v) ? v : null; },
    gender: v => { v = clean(v); return /^(men|women|boys|girls|unisex|kids|male|female|baby boys|baby girls|men & women|boys & girls)$/i.test(v) ? v.replace(/\b\w/g, c => c.toUpperCase()) : null; },
    warranty: v => { v = clean(v); return v.length <= 120 ? v : null; }
  };
  const sameVal = (f, a, b) => {
    const n = x => String(x).toLowerCase().replace(/[^a-z0-9.]/g, '');
    if (f === 'brand') return n(a) === n(b) || n(a).startsWith(n(b)) || n(b).startsWith(n(a));
    if (f === 'model') return n(a) === n(b) || n(a).includes(n(b)) || n(b).includes(n(a));
    if (f === 'color') {
      const ta = n(a.replace(/[^a-z ]/gi, ' ')).replace(/gray/g, 'grey'), tb = n(b.replace(/[^a-z ]/gi, ' ')).replace(/gray/g, 'grey');
      if (ta === tb || ta.includes(tb) || tb.includes(ta)) return true;
      // V2.1.81: "Eternal Black" / "Storage Black" = the same colour words; "Natural Titanium" / "Desert Titanium" are not
      const cw = x => (String(x).toLowerCase().replace(/gray/g, 'grey').match(new RegExp('\\b(?:' + COLORS + ')\\b', 'g')) || []).sort().join(' ');
      return !!cw(a) && cw(a) === cw(b);
    }
    return n(a) === n(b);
  };

  // category path: JSON-LD BreadcrumbList, then a visible breadcrumb
  function breadcrumbs(doc) {
    for (const x of E.ldAll(doc)) {
      if (!isType(x, 'BreadcrumbList') || !Array.isArray(x.itemListElement)) continue;
      const items = x.itemListElement.slice().sort((a, b) => (a.position || 0) - (b.position || 0))
        .map(i => clean(i.name || (i.item && (i.item.name || (typeof i.item === 'string' ? '' : ''))))).filter(Boolean);
      if (items.length >= 2) return { path: items, src: 'ld' };
    }
    const box = doc.querySelector('#wayfinding-breadcrumbs_feature_div, nav[aria-label*="readcrumb" i], [class*="breadcrumb" i], [id*="breadcrumb" i]');
    if (box) {
      const items = [...box.querySelectorAll('a,li,span')].filter(e => !e.children.length || e.tagName === 'A')
        .map(e => clean(e.textContent)).filter(t => t && t.length <= 60 && !/^[›>»/|]$/.test(t));
      const uniq = items.filter((t, i) => items.indexOf(t) === i);
      if (uniq.length >= 2) return { path: uniq.slice(0, 8), src: 'page' };
    }
    return { path: [], src: '' };
  }

  const QTY_ONLY = /^(?:(?:size|net\s*(?:qty|quantity|vol(?:ume)?|wt|weight)|quantity|volume|pack\s*size)\s*[:\-]?\s*)?(\d+(?:\.\d+)?\s?(?:ml|l|ltr|litre|g|gm|gms|kg))$/i;
  function pickedQty(doc) {
    const found = new Set();
    const sel = '[aria-checked="true"],[aria-selected="true"],[aria-pressed="true"],[class*="selected" i],[class*="active" i],[class*="Selected"],input:checked+label';
    let n = 0;
    for (const e of doc.querySelectorAll(sel)) {
      if (++n > 400) break;
      const t = clean(e.textContent); if (!t || t.length > 24) continue;
      const m = t.match(QTY_ONLY); if (m) found.add(m[1].toLowerCase().replace(/\s/g, ''));
    }
    if (!found.size) for (const e of doc.querySelectorAll('span,div,p,label')) { // "Size: 600ml" written next to the buttons
      if (e.children.length > 1) continue; const t = clean(e.textContent); if (t.length > 30 || !/^(size|net|quantity|volume|pack)/i.test(t)) continue;
      const m = t.match(QTY_ONLY); if (m) found.add(m[1].toLowerCase().replace(/\s/g, ''));
      if (found.size > 1) break;
    }
    return found.size === 1 ? [...found][0] : null;
  }
  E.readDetails = (doc, rule, title, pageUrl) => {   // pageUrl: for documents made by DOMParser (no location), used to resolve photo links
    const cands = {}; // field -> [{v, src}]
    const put = (f, raw, src) => { if (!FORMAT[f] || raw == null || raw === '' || typeof raw === 'object') return; const v = FORMAT[f](String(raw)); if (v) (cands[f] = cands[f] || []).push({ v, src }); };
    const specs = {};
    // a) the page's structured product data (written by the store for Google)
    let ld = E.ldProduct(doc);
    // V1.4.5: single-page stores (Flipkart ...) can leave the previous product's data behind after a click inside the site.
    // If the page's data names a different product than the visible title (h1), it is not trusted at all.
    const h1e = doc.querySelector('h1'), h1t = h1e ? clean(h1e.textContent) : '';
    const stale = !!(ld && h1t && ld.name && !E.agrees(ld.name, h1t));
    if (stale) ld = null;
    if (ld) {
      const b = ld.brand; put('brand', typeof b === 'string' ? b : b && b.name, 'ld');
      put('model', ld.model && (typeof ld.model === 'string' ? ld.model : ld.model.name), 'ld');
      for (const g of ['gtin13', 'gtin', 'gtin12', 'gtin14', 'gtin8', 'isbn']) put('gtin', ld[g], 'ld');
      put('mpn', ld.mpn, 'ld'); put('color', ld.color, 'ld'); put('size', typeof ld.size === 'string' ? ld.size : '', 'ld'); put('material', ld.material, 'ld');
      for (const ap of [].concat(ld.additionalProperty || [])) {
        if (!ap || !ap.name) continue;
        const k = normKey(ap.name), v = clean(ap.value);
        if (k && v && v.length <= 200 && k.length <= 60) { specs[k] = specs[k] || v; if (KEY_TO_FIELD[k]) put(KEY_TO_FIELD[k], v, 'ld'); }
      }
    }
    // b) meta tags + microdata
    const meta = sel => { const e = doc.querySelector(sel); return e ? clean(e.getAttribute('content') || e.textContent) : ''; };
    if (!stale) {
      put('brand', meta('meta[property="product:brand"], meta[itemprop="brand"]'), 'meta');
      put('color', meta('meta[property="product:color"], meta[itemprop="color"]'), 'meta');
      put('gtin', meta('meta[itemprop="gtin13"], meta[property="product:ean"]'), 'meta');
    }
    // c) the spec table / detail rows shown on the page (+ the Admin rule for this store)
    for (const r of specRows(doc, rule)) {
      if (!(r.k in specs) && Object.keys(specs).length < 150) specs[r.k] = r.v;
      const f = KEY_TO_FIELD[r.k]; if (f) put(f, r.v, r.src);
    }
    // c2) V1.5.3: the size picked on the page (Nykaa / Myntra / Purplle size buttons) when no detail row names it
    if (!cands.qty) { const q = pickedQty(doc); if (q) put('qty', q, 'picked'); }
    // d) decide: one value per field; two places that disagree = no value (recorded as a conflict)
    const fields = {}, conflicts = [];
    for (const [f, list] of Object.entries(cands)) {
      const first = list[0];
      const clash = list.find(x => !sameVal(f, x.v, first.v));
      if (clash) { conflicts.push({ field: f, values: list.slice(0, 4) }); continue; }
      const srcs = [...new Set(list.map(x => x.src))];
      // prefer the more specific value ("Titanium Blue" over "Blue")
      const best = list.slice().sort((a, b) => String(b.v).length - String(a.v).length)[0];
      fields[f] = { v: best.v, src: srcs.join('+') };
    }
    // the title must not contradict the details (e.g. "8GB RAM" in the title, 6 GB in the table)
    if (title) {
      const sig = E.signature(title, {});
      for (const f of ['ram', 'storage']) {
        if (fields[f] && sig[f] && sig[f] !== fields[f].v) { conflicts.push({ field: f, values: [{ v: fields[f].v, src: fields[f].src }, { v: sig[f], src: 'title' }] }); delete fields[f]; }
      }
    }
    const bc = breadcrumbs(doc);
    const category = bc.path.filter(t => !/^(home|all categories|shop|products?)$/i.test(t) && (!title || clean(t).toLowerCase() !== clean(title).toLowerCase())).slice(0, 6);
    return { fields, specs, category, categorySrc: bc.src, conflicts, images: E.readImages(doc, (doc.location && doc.location.href) || pageUrl || '', stale), readAt: new Date().toISOString() };
  };

  // Product photos the store page itself shows (links only; never Amazon). Order: structured data, og:image, gallery.
  E.readImages = (doc, pageUrl, stale) => {
    const host = (() => { try { return new URL(pageUrl).hostname; } catch (_) { return ''; } })();
    if (/(^|\.)amazon\./i.test(host)) return [];
    const out = [], seenKey = new Set();
    const norm = u => {
      try {
        const x = new URL(u, pageUrl);
        if (x.protocol !== 'https:' || /(media-amazon|ssl-images-amazon|images-amazon)\./i.test(x.hostname)) return '';
        if (!/\.(jpe?g|png|webp|avif)(\?|$)|\/image|\/images?\/|\/media\/|cdn|assets|rukminim|myntassets|ajio|croma|nykaa|purplle|tatacliq|vijaysales|reliance/i.test(x.href)) return '';
        if (/sprite|logo|icon|favicon|placeholder|blank|loading|badge|banner|pixel|\.svg(\?|$)|\.gif(\?|$)/i.test(x.href)) return '';
        // V1.5.11: store promo graphics (Flipkart EMI / offer tiles live on the same image host as the product photos, under /www/<w>/<h>/promos/ or /fk-p-flap/)
        if (/\/(?:promos?|fk-p-flap)\//i.test(x.pathname) || /\/www\/\d+\/\d+\//.test(x.pathname)) return '';
        // V1.5.12: Flipkart spec icons (battery, ports ...) live under /internalised/
        if (/\/internalised\//i.test(x.pathname)) return '';
        return x.href.length <= 400 ? x.href : '';
      } catch (_) { return ''; }
    };
    const key = u => { try { const x = new URL(u); return x.hostname + x.pathname.replace(/\/[a-z]_[^/,]+(?:,[a-z]_[^/,]+)+(?=\/)/gi, '').replace(/\/\d+x\d+(?=\/)/, '').replace(/\/image\/\d+\/\d+(?=\/)/, '/image').replace(/[_-]\d+x\d+(?=\.)/, ''); } catch (_) { return u; } };
    const add = raw => {
      if (out.length >= 6 || !raw || typeof raw !== 'string') return;
      const u = norm(raw); if (!u) return;
      const k = key(u); if (seenKey.has(k)) return; seenKey.add(k); out.push(u);
    };
    // V1.4.6: single-page stores keep the PREVIOUS product's ld+json and og:image after an in-site click: not used then
    const ld = stale ? null : E.ldProduct(doc);
    if (ld) for (const i of [].concat(ld.image || [])) add(typeof i === 'string' ? i : i && (i.url || i.contentUrl));
    if (!stale) for (const m of doc.querySelectorAll('meta[property="og:image"], meta[property="og:image:secure_url"], meta[name="twitter:image"]')) add(m.getAttribute('content'));
    const hosts = new Set(out.map(u => { try { return new URL(u).hostname; } catch (_) { return ''; } }));
    // V1.5.12: on Flipkart the sizes are in the link (/image/<w>/<h>/). The page's own big photos are 400px or more; the
    // small ones (40, 80, 160 px) are thumbnails or the "similar / customers also viewed" products: NOT this product.
    const bigEnough = s => { const m = String(s).match(/\/image\/(\d+)\/(\d+)\//); return !m || Number(m[1]) >= 400; };
    // V1.5.10: stale page (ld+json / og:image skipped): no host is known yet, so the page's OWN gallery decides it:
    // the image host that serves the most product-style photos on the page (banners / logos / sprites are filtered by norm()).
    if (!hosts.size && stale) {
      const cnt = new Map();
      const r0 = doc.querySelector('main, #root, #app, body') || doc.body;
      for (const im of (r0 ? r0.querySelectorAll('img') : [])) {
        const src = im.currentSrc || im.getAttribute('data-src') || im.getAttribute('src') || '';
        if (!norm(src) || !bigEnough(src)) continue;
        const w = Number(im.getAttribute('width')) || im.naturalWidth || 0;
        if (w && w < 60) continue;
        let h = ''; try { h = new URL(src, pageUrl).hostname; } catch (_) { continue; }
        cnt.set(h, (cnt.get(h) || 0) + 1);
      }
      let best = '', n = 0;
      for (const [h, c] of cnt) if (c > n) { best = h; n = c; }
      if (best) hosts.add(best);
    }
    if (hosts.size) {
      const root = doc.querySelector('main, #root, #app, body') || doc.body;
      for (const im of (root ? root.querySelectorAll('img') : [])) {
        if (out.length >= 6) break;
        const src = im.currentSrc || im.getAttribute('data-src') || im.getAttribute('src') || '';
        let h = ''; try { h = new URL(src, pageUrl).hostname; } catch (_) { continue; }
        if (!hosts.has(h) || !bigEnough(src)) continue;
        const w = Number(im.getAttribute('width')) || im.naturalWidth || 0;
        if (w && w < 60) continue;
        add(src);
      }
    }
    return out;
  };

  // offers written on the product page. Stores nest their offer cards deeply, so the text of one block is split into
  // pieces ("Exchange offerNot available…Bank offers₹2,995 off") and read section by section.
  const JUNK_OFFER = /(not available|pincode|pin code|view (all|more|details)|see (all|more)|t&c|terms|know more|log ?in|sign ?in|add card|^₹?\s?0\s*off$)/i;
  const OFFER_HEAD = /^(bank offers?|emi offers?|no cost emi|exchange offer|coupons?|gift card offers?|partner offers?|available offers?)$/i;
  const offerPieces = text => String(text || '').replace(/([a-z0-9₹%)])(?=[A-Z₹])/g, '$1\n').split(/\n+/).map(clean).filter(Boolean);
  E.offersFromText = text => {
    const out = []; let sec = null;
    for (const seg of offerPieces(text)) {
      if (OFFER_HEAD.test(seg)) { sec = /bank/i.test(seg) ? 'bank' : /emi/i.test(seg) ? 'emi' : /exchange/i.test(seg) ? 'exchange' : /coupon/i.test(seg) ? 'coupon' : null; continue; }
      if (JUNK_OFFER.test(seg)) continue;
      let m;
      if (seg.length >= 20) { const o = E.parseOffer(seg); if (o.kind !== 'other') out.push(o); continue; }
      if (sec === 'bank' && (m = seg.match(/^(?:₹|rs\.?)\s?([\d,]+)\s*off$/i)) && rs(m[1])) out.push(E.parseOffer('Bank offer: ₹' + m[1] + ' off'));
      else if (sec === 'bank' && (m = seg.match(/^(\d{1,2})\s?%\s*off$/i))) out.push(E.parseOffer('Bank offer: ' + m[1] + '% off'));
      else if (sec === 'exchange' && (m = seg.match(/^up to\s*(?:₹|rs\.?)\s?([\d,]+)/i)) && rs(m[1])) out.push(E.parseOffer('Exchange offer up to ₹' + m[1]));
      else if (sec === 'emi' && (m = seg.match(/^(?:₹|rs\.?)\s?([\d,]+)\s*\/\s*month/i)) && rs(m[1])) out.push(E.parseOffer('EMI from ₹' + m[1] + '/month'));
    }
    return out;
  };
  E.readOfferItems = doc => {
    const out = []; const seen = new Set();
    for (const e of doc.querySelectorAll('li,div,span,p,section')) {
      if (out.length >= 8) break;
      const t = clean(e.textContent);
      if (t.length < 8 || t.length > 700) continue;
      if (!/(bank offer|instant discount|card offer|cashback on|exchange offer|no cost emi|emi offers?|coupon|% off on .* (card|bank))/i.test(t)) continue;
      if (outsideMain(e)) continue;
      // V2.0.5: other products' tiles (Flipkart uses scrambled class names): a block inside a link to another product, or one that
      // lists specs / ratings ("128 GB 6 GB RAM", "4.3 ★"), is not an offer of this product
      if (e.closest && e.closest('a[href*="/p/"],a[href*="/dp/"],a[href*="/product"],a[href*="pid="]')) continue;
      if (/\d\s?(gb|tb)\b|\bram\b|\bmah\b|★|\(\d[\d,]*\)\s*$|\bratings?\b/i.test(t) && !/(bank|card|emi|exchange)/i.test(t)) continue;
      for (const o of E.offersFromText(t)) {
        const k = o.kind + '|' + o.text.toLowerCase();
        if (seen.has(k)) continue;
        // the same saving read twice (inner and outer block) counts once
        if (out.some(x => x.kind === o.kind && x.bank === o.bank && x.amount === o.amount && x.cap === o.cap && x.pct === o.pct)) continue;
        seen.add(k); out.push(o);
      }
    }
    return out.slice(0, 8);
  };
  E.readOffers = doc => E.readOfferItems(doc).map(o => o.text);

  // one offer line -> {text,kind,bank,amount,pct,cap,min}; amounts only when the line itself says them
  const BANKS = 'HDFC|ICICI|SBI|Axis|Kotak|Federal|IDFC|Yes Bank|AU|RBL|IndusInd|Citi|Amex|American Express|Bank of Baroda|BoB|HSBC|OneCard|PNB|Canara|Standard Chartered|Amazon Pay|BOBCARD|Slice|Paytm';
  const rs = x => { const n = Number(String(x).replace(/,/g, '')); return Number.isFinite(n) && n > 0 ? n : null; };
  E.parseOffer = text => {
    const t = clean(text);
    const o = { text: t, kind: 'other', bank: null, amount: null, pct: null, cap: null, min: null };
    if (/\bcoupon\b/i.test(t)) o.kind = 'coupon';
    else if (/\bexchange\b/i.test(t)) o.kind = 'exchange';
    else if (/\bcashback\b/i.test(t)) o.kind = 'cashback';
    else if (/\b(bank offer|card offer|instant discount|instant off|flat|% off|% instant|discount)\b/i.test(t) && /(₹|rs\.?|\d\s*%)/i.test(t)) o.kind = 'bank';
    else if (/\bemi\b/i.test(t)) o.kind = 'emi';
    const b = t.match(new RegExp('\\b(' + BANKS + ')\\b', 'i'));
    if (b) o.bank = b[1];
    const pct = t.match(/(\d{1,2}(?:\.\d+)?)\s*%/);
    if (pct) o.pct = Number(pct[1]);
    const cap = t.match(/up\s*to\s*(?:₹|rs\.?)\s*([\d,]+)/i);
    if (cap) o.cap = rs(cap[1]);
    const flat = t.match(/(?:flat\s*)?(?:₹|rs\.?)\s*([\d,]+)\s*(?:instant\s*)?(?:discount|off|cashback)/i);
    if (flat && !o.pct) o.amount = rs(flat[1]);
    const min = t.match(/(?:min(?:imum)?\.?\s*(?:order|purchase|spend|transaction|cart)?(?:\s*(?:value|of))?|above|on orders? (?:of|above)|orders? above)\s*(?:₹|rs\.?)\s*([\d,]+)/i);
    if (min) o.min = rs(min[1]);
    return o;
  };

  /* ---------- 2) strict same-product check ---------- */
  const QUAL = new Set(['pro', 'max', 'plus', 'ultra', 'lite', 'mini', 'fe', 'neo', 'prime', 'air', 'edge', 'se', 'ce', 'power', 'play', 'turbo', 'go', 'note', 'fold', 'flip', 'slim', 'nxt', 'nord', 'gt', 'r', 'xl', 'xr', 'xs']);
  const STOP = new Set(['the', 'and', 'with', 'for', 'of', 'in', 'by', 'new', 'latest', 'smartphone', 'mobile', 'phone', 'combo', 'pack', 'set', 'edition', 'india', 'model', 'variant', 'version', 'buy', 'online', 'best', 'price', 'colour', 'color']);
  const UNIT = /^\d+(\.\d+)?(gb|tb|mb|mah|mp|hz|khz|ghz|w|wh|kw|kg|g|gm|gms|mg|ml|l|ltr|cm|mm|inch|inches|in|k|p|fps|v|mbps|rpm|cc|gsm|pcs|x|th|nd|rd|st|m|ft|db|bit|nm|h|hr|hrs?|hours?|mins?|days?|months?|years?|yrs?)$/;
  const UNIT_WORD = /^(watts?|litres?|liters?|gb|tb|mb|mah|mp|hz|ghz|w|wh|kg|g|gm|mg|ml|l|ltr|litre|cm|mm|inch|inches|in|k|p|fps|v|mbps|rpm|cc|pcs|pieces|count|hours?|hrs?|months?|years?|days?|mins?|stars?|blades?|tons?|doors?|speeds?|ports?|layers?|modes?|burners?|jars?|channels?|litres?)$/;
  const REFURB = /\b(refurbished|renewed|pre[- ]?owned|second[- ]?hand|used|open[- ]?box|unboxed|like new|certified pre)\b/i;
  const COMBO = /\b(pack of \d+|combo|set of \d+|\d+\s?x\s?\d+\s?(ml|g)|bundle|twin pack|2 pack|3 pack)\b/i;
  const ACCESSORY = /\b(case|cover|tempered|screen guard|screen protector|protector|charger|cable|adapter|skin|back cover|pouch|holder|stand|strap|lens protector|refill|replacement)\b/i;
  const COLORS = 'black|white|blue|red|green|grey|gray|silver|gold|pink|purple|violet|orange|yellow|brown|beige|cream|navy|teal|titanium|graphite|midnight|starlight|lavender|mint|olive|maroon|peach|coral|bronze|copper|charcoal|ivory|aqua|cyan|magenta|rose|onyx|obsidian|porcelain|sage|ice|emerald|sapphire|lime|khaki|mustard|tan|wine|rust|sky|jade|lilac|ruby|amber|pearl|space|natural|desert';
  const STRONG_NOT = /^(ip[x\d]\d*|ddr\d+\w*|lpddr\d+\w*|usb\d\w*|hdr\d+\w*|wifi\d\w*|bt\d\w*|gen\d+|spf\d+|pa\d+|uv\d+|ufs\d\w*|ipx\d+)$/;
  const MODEL_QUAL = new Set(['pro', 'max', 'plus', 'ultra', 'lite', 'mini', 'fe', 'neo', 'se', 'ce', 'xl', 'xr', 'xs', 'gt', 'fold', 'flip', 'nxt', 'turbo']);
  const SERIES_SKIP = /^(new|smart|led|hd|ready|full|digital|electric|electronic|wireless|bluetooth|portable|automatic|fully|semi|series|star|rated|bee|with|and|for|the|inverter|split|top|front|load|single|double|door|true|tws|thin|light|laptop|notebook|mobile|phone|smartphone|android|google|uhd|fhd|qled|oled|inch|ultra|official|original|genuine|premium|model|latest|launch|edition|combo|pack|set|kit|india|indian)$/;
  const WEAK_SKIP = /^(shoes?|sneakers?|running|walking|training|sports?|casual|mens?|womens?|unisex|boys?|girls?|kids|smartphones?|wireless|bluetooth|earbuds?|headphones?|true|tws|gaming|laptop|tablet|smart|watch|series|official|genuine|original|edition|launch|latest|with|and|for|plus|wireless|bluetooth|headset|headphones?|earphones?|speakers?|playtime|hours?|calling|display)$/;
  const COLOR_RE = new RegExp(`\\b(${COLORS})\\b`, 'i');
  // V2.1.81 GLOBAL: the colour a title really names, wherever the store writes it: any bracket part ("(8GB RAM, 256GB, Fresh Mint)"),
  // a short part after , | - ("256 GB, Lavender"), right before the storage ("Lavender 256GB") or the last word ("256GB Storage Black").
  // A colour word inside the product name ("Blue Star 1.5 Ton", "Face Cream 50 g") is not a colour.
  const COLOR_PART = new RegExp(`^(?:[a-z]+ ){0,2}(?:${COLORS})(?: [a-z]+)?$`, 'i');
  const COLOR_ONE = new RegExp(`^(?:${COLORS})$`, 'i');
  const COLOR_NOT = /^(storage|ram|rom|memory|gb|tb|with|and|in|for|the|of|edition|variant|colou?r|wifi|cellular|gps|lte|dual|sim|new|only|pack|combo|free|size)$/i;
  const colorOf = full => {
    const part = s => { s = clean(String(s || '').replace(/\bcolou?r\b\s*[:-]?/i, ' ')); return s.length >= 3 && s.length <= 30 && COLOR_PART.test(s) && !s.split(' ').some(w => COLOR_NOT.test(w)) ? s : ''; };
    for (const b of String(full).matchAll(/[(\[]([^)\]]*)[)\]]/g)) { const c = b[1].split(/[,|/]/).map(part).filter(Boolean).pop(); if (c) return c; }   // "(Copper, US-Q19YNZE1, White)": the last one is the colour
    const flat = String(full).replace(/[(\[][^)\]]*[)\]]/g, ' ');
    for (const p of flat.split(/\s*[,|]\s*|\s+[-\u2013\u2014]\s+/).slice(1)) { const c = part(p); if (c) return c; }
    const w = clean(flat.replace(/-[A-Za-z0-9]+\s*$/, ' ')).split(' ').filter(Boolean);   // "... Pitch Black-OnePlus": a store adds "-Brand" at the end
    const two = i => (i > 0 && COLOR_ONE.test(w[i - 1]) ? w[i - 1] + ' ' : '') + w[i];
    for (let i = 1; i < w.length; i++) {
      if (!COLOR_ONE.test(w[i])) continue;
      const nx = w[i + 1] || '', nx2 = w[i + 2] || '';
      if (i === w.length - 1 || /^\d+\s?(gb|tb)$/i.test(nx) || (/^\d+$/.test(nx) && /^(gb|tb)$/i.test(nx2))) return clean(two(i));
    }
    return null;
  };
  // two titles that both name a colour, and not the same one (Lavender / Black): another variant, never shown as the same product
  // 2.1.97 AI-PLAN Q4 rule 3 (one rule for the page and the fetched link page): the seller line a marketplace prints
  // ("Seller: X  See other sellers  4.6 • 4 years with Flipkart" / "Sold By X 3.6 • 6 months with flipkart"). Risky = seller rated under 3.5, or with the store for under a year.
  E.sellerRisk = text => {
    const m = String(text || '').replace(/\s+/g, ' ').match(/(?:Seller:|Sold By)\s?(.{2,60}?)\s?(?:See other sellers\s?)?(\d\.\d|\d)?\s?•?\s?([^•|]{0,40}?) with Flipkart/i); // both Flipkart layouts: "Seller: X See other sellers 4.6 • 4 years" / "Sold By X3.6•6 months"
    if (!m) {
      // 2.1.99: Snapdeal "Sold by AMR ENTERPRISES (3.1)", Meesho "Sold By BIG FESTIVAL DEALS View Shop 4.0 927 Ratings" (rating only, no time with the store)
      const t = String(text || '').replace(/\s+/g, ' ');
      const o = t.match(/Sold by\s?(.{2,60}?)\s?\((\d(?:\.\d)?)\)/i) || t.match(/Sold By\s?(.{2,60}?)\s?View Shop\s?(\d(?:\.\d)?)/i);
      const r2 = o ? Number(o[2]) : 0;
      return r2 && r2 < 3.5 ? { k: 'low', r: r2, name: o[1].trim() } : null;
    }
    const r = Number(m[2]) || 0, y = /(\d+)\s*years?/i.test(m[3]) ? Number(RegExp.$1) : 0;
    if (r && r < 3.5) return { k: 'low', r, name: m[1].trim() };
    if (!y && /month|new|day/i.test(m[3])) return { k: 'new', name: m[1].trim() };
    return null;
  };
  E.colorClash = (a, b) => { const x = colorOf(String(a || '')), y = colorOf(String(b || '')); return !!(x && y && !sameVal('color', x, y)); };

  const tokens = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\b([a-z])-(\d{2,}[a-z0-9]*)\b/g, '$1$2').replace(/\d+(?:\.\d+)?\s*%/g, ' ').replace(/\bw\//g, ' with ').replace(/\bair[\s-]?fryers?\b/g, 'airfryer').replace(/\b([a-z]+\d+[a-z0-9]*)\/\d{1,3}\b/g, '$1').replace(/(\d\s?(?:gb|tb))\s*\+\s*(?=\d)/g, '$1 ').replace(/(\d)\s*\+\s*(?=\d+\s?(?:gb|tb))/g, '$1gb ').replace(/\b(spf\s?\d+)\s*\++/g, '$1 ').replace(/\bpa\s*\++/g, 'pa ').replace(/\+/g, ' plus ').replace(/[^a-z0-9.]+/g, ' ').replace(/(\D)\.|\.(\D)/g, '$1 $2').split(' ').filter(Boolean);
  // the title's core: no brackets, cut at "|", " - ", ","
  const coreOf = t => { const p = clean(String(t).replace(/\(.*?\)|\[.*?\]/g, ' ')).split(/\s[|–—-]\s|\||,/).map(x => x.trim()).filter(Boolean); let c = p[0] || ''; for (let i = 1; i < p.length && c.split(' ').length < 3; i++) c += ' ' + p[i]; return c; }; // V2.0.1: "PUMA Men, Galaxis Pro, ..." -> "PUMA Men Galaxis Pro"

  // V2.0.3: store wrapping around a title ("Buy X Online - Croma") is not the product
  const unwrapTitle = t => String(t || '').replace(/\s*[-|–—:]\s*(?:croma|amazon\.in|flipkart(?:\.com)?|reliance digital|vijay sales|tata cliq|snapdeal|myntra|ajio|nykaa|purplle|jiomart)\b.*$/i, '').replace(/^\s*(?:buy|shop|order)\s+/i, '').replace(/^\s*brand\s+new\s+/i, '').replace(/\s+(?:online|at best price|best price)\b.*$/i, '');
  E.signature = (title, fields) => {
    title = unwrapTitle(title);
    fields = fields || {};
    const full = clean(title);
    const lower = full.toLowerCase();
    const brandRaw = fields.brand ? fields.brand.v || fields.brand : '';
    const brand = clean(brandRaw).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); // V2.0.1: LAKMÉ = Lakme
    const core = coreOf(full);
    const ct = tokens(core);
    const bt = new Set(tokens(brand));
    const codes = new Set(), quals = new Set(), words = new Set();
    ct.forEach((w, i) => {
      if (bt.has(w)) return;
      const next = ct[i + 1] || '';
      if (w === 'ultra' && next === 'hd') return;   // V2.1.76: "Ultra HD" is the picture, not the Ultra model
      if (/^\d{2,3}$/.test(w) && new RegExp('\\b' + w + '(?:\\.\\d+)?\\s?(?:"|inch|in\\b)').test(lower)) return;   // V2.1.76: '55"' is the screen size, not a model number
      if (/\d/.test(w)) {
        if (UNIT.test(w) || (/^\d+(\.\d+)?$/.test(w) && UNIT_WORD.test(next))) return; // 128 GB, 8gb, 50mp...
        if (/^(4g|5g|3g|lte)$/.test(w)) return;
        if (/^spf\d+$/.test(w) || (/^\d+$/.test(w) && ct[i - 1] === 'spf')) return; // V1.5.3: "SPF 50", "72H" are not model numbers
        if (/^(19|20)\d{2}$/.test(w) && ct.length > 3) return; // a year
        if (w.length > 12) return;
        codes.add(w.replace(/\./g, ''));
      } else if (QUAL.has(w)) quals.add(w);
      else if (w.length >= 3 && !STOP.has(w) && !COLOR_RE.test(w) && !UNIT_WORD.test(w)) words.add(w);
    });
    // V2.0.1: some stores put the model number after a comma ("Philips 6.2 L Air Fryer, NA231/00"): a letters+digits code from the rest of the title
    // V2.1.73: model in the first brackets ("Nothing Phone (4a)") when the name has none
    if (!codes.size) { const b1 = ((full.match(/\(([^)]{1,6})\)/) || [])[1] || '').toLowerCase().trim(); if (/^[a-z]?\d{1,3}[a-z]{0,2}$/.test(b1) && !UNIT.test(b1) && !/^(19|20)\d{2}$/.test(b1)) codes.add(b1); }
    if (!codes.size) tokens(full).forEach(w => { if (/^[a-z]{1,4}\d{3,}[a-z0-9]*$/.test(w) && w.length <= 12 && !UNIT.test(w) && !bt.has(w)) codes.add(w.replace(/\./g, '')); });
    // every meaningful word of the whole title (beauty / fashion titles put the shade or type after a comma)
    const allWords = new Set(tokens(full).map(w => w.length > 4 && /[^siu]s$/.test(w) ? w.slice(0, -1) : w).filter(w => w.length >= 3 && !/\d/.test(w) && !bt.has(w) && !STOP.has(w) && !UNIT_WORD.test(w) && !/^(for|women|men|unisex|long|lasting|wear|with|made|extract|new|pack)$/.test(w)));
    // RAM / storage: "8GB RAM", "8 GB+256 GB", "(6 GB RAM | 128 GB ROM)", "256GB Storage"
    let ram = null, storage = null;
    const mr = lower.match(/(\d+)\s?gb\s?(?:ram|lpddr\w*|ddr\w*)/) || lower.match(/ram\s*[:\-]?\s*(\d+)\s?gb/);
    if (mr) ram = `${+mr[1]} GB`;
    const sl = lower.match(/(\d+)\s?gb\s?\/\s?(\d+)\s?(gb|tb)/); if (sl && !ram) { ram = `${+sl[1]} GB`; storage = `${+sl[2]} ${sl[3].toUpperCase()}`; }   // V2.1.73: laptops "(16 GB/512 GB SSD)"
    const plus = lower.match(/(\d+)\s?(?:gb)?\s?\+\s?(\d+)\s?(gb|tb)/);
    if (plus) { ram = ram || `${+plus[1]} GB`; storage = `${+plus[2]} ${plus[3].toUpperCase()}`; }
    if (!storage) {
      const all = [...lower.matchAll(/(\d+)\s?(gb|tb)\b(?!\s?(ram|lpddr|ddr))/g)].map(m => ({ n: +m[1], u: m[2].toUpperCase() }))
        .filter(x => x.u === 'TB' || x.n >= 16);
      // V2.1.73: "(16GB, 512GB)" = RAM + storage: the biggest size is the storage
      if (all.length) { const big = all.reduce((x, y) => (y.u === 'TB' ? y.n * 1024 : y.n) > (x.u === 'TB' ? x.n * 1024 : x.n) ? y : x); storage = `${big.n} ${big.u}`; }
    }
    if (!ram && storage) { const gbs = [...lower.matchAll(/(\d+)\s?gb\b/g)].map(m => +m[1]); const small = gbs.find(n => n <= 24 && `${n} GB` !== storage); if (small && gbs.length >= 2) ram = `${small} GB`; }
    if (fields.ram) ram = fields.ram.v || fields.ram; if (fields.storage) storage = fields.storage.v || fields.storage;
    const network = /\b5g\b/i.test(lower) ? '5g' : /\b4g\b|\blte\b/i.test(lower) ? '4g' : '';
    // fashion: "Men" and "Women" versions of one shoe are different products
    const gender = /\b(unisex)\b/.test(lower) ? 'u' : /\b(women|womens|women's|ladies|girls?)\b/.test(lower) ? 'f' : /\b(men|mens|men's|boys?)\b/.test(lower) ? 'm' : '';
    // pack size (beauty / grocery): "125 ml", "1 kg"
    const mq = [...lower.matchAll(/(\d+(?:\.\d+)?)\s?(ml|l|ltr|ltrs|litres?|liters?|g|gm|gms|kg)\b/g)].find(m => !/^[2-6]\s?g$/.test(m[0])); // "5G" is the network, not 5 grams
    let qty = fields.qty ? fields.qty.v || fields.qty : (mq ? qtyVal(`${mq[1]} ${mq[2]}`) : null);
    // colour: details first, else a colour word inside the title's brackets / after the core
    let color = fields.color ? fields.color.v || fields.color : null;
    if (!color) color = colorOf(full);
    return {
      screen: (lower.match(/(?<![\d.])\b(\d{2,3})(?:\.\d+)?\s?(?:inch(?:es)?|in\b|")/) || [])[1] || null, // V2.0.1: TV / monitor size
      brand: brand || ((ct[0] === 'the' ? ct[1] : ct[0]) || ''), codes, quals, words, allWords, ram, storage, network, qty, color, gender,
      refurb: REFURB.test(full), combo: COMBO.test(full), accessory: ACCESSORY.test(core),
      gtin: fields.gtin ? fields.gtin.v || fields.gtin : null, core,
      // V2.1.70 P2 GLOBAL: the real model code(s) anywhere in the title, brackets too ("NA120/00", "770NC", "S2725QS", "UA43DUE70")
      strong: new Set(tokens(full).filter(w => w.length >= 4 && w.length <= 14 && !UNIT.test(w) && !bt.has(w) && !STRONG_NOT.test(w) && (/^[a-z]{1,5}\d{2,}[a-z0-9]*$/.test(w) || /^\d{2,}[a-z]{2,}[a-z0-9]*$/.test(w)))),
      // the series word right before the model code in the name ("JBL Tune 770NC" / "JBL Live 770NC")
      prevW: (() => { for (let i = 1; i < ct.length; i++) if (/\d/.test(ct[i]) && /[a-z]/.test(ct[i]) && ct[i].length >= 4 && !UNIT.test(ct[i]) && !STRONG_NOT.test(ct[i])) { const w = ct[i - 1]; return /^[a-z]{3,}$/.test(w) && !bt.has(w) && !STOP.has(w) && !QUAL.has(w) ? w : null; } return null; })(),
      // V2.1.73: the series name = first real word of the name after the brand ("Renesa", "Lunar", "MacBook", "Convection")
      toks: new Set(tokens(full).map(w => w.replace(/\./g, ''))),
      series: (() => { const b0 = brand ? null : (ct[0] === 'the' ? ct[1] : ct[0]); for (const w of ct) { if (bt.has(w) || w === b0 || /\d/.test(w) || w.length < 3 || STOP.has(w) || QUAL.has(w) || COLOR_RE.test(w) || UNIT_WORD.test(w) || SERIES_SKIP.test(w)) continue; return w; } return null; })(),
      star: (lower.match(/\b([1-5])\s?-?\s?star\b/) || [])[1] || null,
      series2: (() => { const b0 = brand ? null : (ct[0] === 'the' ? ct[1] : ct[0]); for (let i = 0; i < ct.length - 1; i++) { const w = ct[i]; if (bt.has(w) || w === b0 || /\d/.test(w) || w.length < 3 || STOP.has(w) || QUAL.has(w) || COLOR_RE.test(w) || UNIT_WORD.test(w) || SERIES_SKIP.test(w)) continue; const n = ct[i + 1]; return /^[a-z]{3,}$/.test(n) && !STOP.has(n) && !QUAL.has(n) && !COLOR_RE.test(n) && !UNIT_WORD.test(n) && !SERIES_SKIP.test(n) && !WEAK_SKIP.test(n) ? n : null; } return null; })(),
      ton: (lower.match(/(\d+(?:\.\d+)?)\s?ton\b/) || [])[1] || null,
      mm: (lower.match(/\b(\d{3,4})\s?mm\b/) || [])[1] || null,
      nextW: (() => { for (let i = 0; i < ct.length - 1; i++) if (/^\d{1,3}$/.test(ct[i]) && codes.has(ct[i])) { const w = ct[i + 1]; return /^[a-z]{3,}$/.test(w) && !STOP.has(w) && !QUAL.has(w) && !COLOR_RE.test(w) && !UNIT_WORD.test(w) && !WEAK_SKIP.test(w) ? w : null; } return null; })(),
      // V2.1.76 GLOBAL: the product generation ("Bravia 2 II", "Airdopes 141 Gen 2", "(2nd Gen)"); a laptop's "13th Gen Intel" is the CPU, not this
      gen: (() => { const r = (core.toLowerCase().match(/\b(ii|iii|iv)\b/) || [])[1]; if (r) return { ii: '2', iii: '3', iv: '4' }[r]; if (/\b(intel|ryzen|core\s?i\d|amd)\b/.test(lower)) return null; return (lower.match(/\bgen\s?(\d)\b|\b(\d{1,2})(?:st|nd|rd|th)\s?gen(?:eration)?\b/) || []).slice(1).find(Boolean) || null; })(),
      msuf: (lower.match(/\b[a-z]+\d+[a-z0-9]*\/(\d{1,3})\b/) || [])[1] || null   // V2.1.67: "MG7922/15" vs "MG7922/65" = another region's model
    };
  };

  // 'exact' | 'similar' | null (not the same product)
  E.match = (src, cand) => {
    if (cand.refurb) return null;
    if (cand.combo && !src.combo) return null;
    if (cand.accessory && !src.accessory) return null;
    if (src.gtin && cand.gtin) return src.gtin === cand.gtin ? 'exact' : null;
    // V2.1.82 GLOBAL: one store writes a model code in one piece ("B640WGG9DF", also the words of a link), another splits it ("B640WGG-9DF").
    // A long code that is exactly the other side's code + the piece that side writes after it is the SAME code: it is compared piece by piece.
    const unjoin = (a, b) => {
      if (!a.strong || !b.strong || !a.strong.size || !b.strong.size) return a;
      let out = a;
      for (const x of a.strong) {
        if (b.strong.has(x)) continue;
        const p = [...b.strong].find(c => x.length >= c.length + 2 && x.startsWith(c) && (b.codes.has(x.slice(c.length)) || b.toks.has(x.slice(c.length))));
        if (!p) continue;
        const rest = x.slice(p.length);
        if (out === a) out = { ...a, strong: new Set(a.strong), codes: new Set(a.codes), toks: new Set(a.toks) };
        out.strong.delete(x); out.strong.add(p); out.codes.delete(x); out.codes.add(p); out.codes.add(rest); out.toks.add(p); out.toks.add(rest);
      }
      return out;
    };
    src = unjoin(src, cand); cand = unjoin(cand, src);
    // brand must be in the candidate's title
    const bt = tokens(src.brand);
    // AJIO leaves the brand out of the name ("Women Downshifter 13 Running Shoes"); its link still has it
    const ctAll = new Set(tokens(cand.core + ' ' + cand.brand + ' ' + (cand.linkWords || '')));
    if (!bt.length || !bt.every(w => ctAll.has(w))) return null;
    // model: same model codes and the same Pro / Max / Plus / Lite ... words, nothing extra
    const eq = (a, b) => a.size === b.size && [...a].every(x => b.has(x));
    let weak = false, seriesOnly = false, relaxed = false;
    if (src.star && cand.star && src.star !== cand.star) return null;   // V2.1.75: 3 Star is not 2 Star
    // V2.1.70 P2 GLOBAL: both titles name a real model code: they decide. One shared and one side's codes all on the other = same model
    // (marketing numbers like "90% less fat" / "6 Light Modes" do not count); no code in common = another model.
    let codesOk = false;
    const sa = src.strong || new Set(), sb = cand.strong || new Set();
    if (sa.size && sb.size) {
      if (![...sa].some(x => sb.has(x))) return null;
      codesOk = [...sa].every(x => sb.has(x)) || [...sb].every(x => sa.has(x));
      // Tune 770NC is not Live 770NC. V2.1.82: only when neither title names the other's word at all ("CASIO B640WGG-9DF Vintage ..." has the
      // code right after the brand, "Casio Vintage B640WGG9DF" after the series: the same watch, "vintage" is in both)
      if (codesOk && src.prevW && cand.prevW && src.prevW !== cand.prevW && !cand.toks.has(src.prevW) && !src.toks.has(cand.prevW)) return null;
    }
    if (src.codes.size || codesOk) {
      // V2.1.73: one store puts the code in brackets ("MacBook Air (13.6 inch, M5, ...)"): each side's codes named anywhere in the other title = same
      if (!codesOk && !eq(src.codes, cand.codes) && !([...src.codes].every(c => cand.toks.has(c)) && [...cand.codes].every(c => src.toks.has(c)))) {
        // V2.1.74: one store adds its own model code ("Nord Buds 4 E522A", "SM-R410N Galaxy Buds Core"): the other numbers + series name agree = similar
        const plain = x => new Set([...x.codes].filter(c => !(x.strong || new Set()).has(c)));
        if (!((!sa.size || !sb.size) && eq(plain(src), plain(cand)) && src.series && src.series === cand.series && !(src.series2 && cand.series2 && src.series2 !== cand.series2))) return null;
        seriesOnly = true; relaxed = true;   // one side's model code is not on the other page: never exact
      }
      // with a shared model code only the model words count (Pro / Max / Plus ...); "Rapid Air Technology" is not a model
      const mq = q => codesOk ? new Set([...q].filter(x => MODEL_QUAL.has(x))) : q;
      if (!eq(mq(src.quals), mq(cand.quals))) return null;
      if (src.msuf && cand.msuf && src.msuf !== cand.msuf) return null;
      // V2.1.69 P2 GLOBAL: a bare number ("Air Jordan 1 Mid" / "Air Jordan 1 Low") is a weak model code: the word right
      // after it names the model ("Mid" / "Low") = when both names have one and they differ, maybe another model, never 'exact'.
      // (Other title words are not compared: "Rockerz 480 ... with Mic" and "Rockerz 480 w/ 60H Playtime" are one product.)
      if (!codesOk && src.codes.size && [...src.codes].every(c => /^\d{1,3}$/.test(c)) && src.nextW && cand.nextW && src.nextW !== cand.nextW) weak = true;
      // V2.0.4: a lipstick / shoe with a number in its name ("9 to 5", "Revolution 7"): two different colours named = another shade, not the same product
      if (!codesOk && !src.storage && !src.ram && !src.screen) {
        const cA = (src.core.match(new RegExp('\\b(?:' + COLORS + ')\\b', 'gi')) || []).map(x => x.toLowerCase()), cB = (cand.core.match(new RegExp('\\b(?:' + COLORS + ')\\b', 'gi')) || []).map(x => x.toLowerCase());
        if (cA.length && cB.length && !cB.some(c => cA.includes(c))) return null;
      }
    } else if (src.series && src.series === cand.series) {
      // V2.1.73 P2 GLOBAL: no model number, but the same series name ("Renesa", "Lunar Discovery", "MacBook Air") + a size
      // = the same product line: the size checks below decide; never 'exact' unless the sizes are on both sides
      if (!eq(new Set([...src.quals].filter(x => MODEL_QUAL.has(x))), new Set([...cand.quals].filter(x => MODEL_QUAL.has(x))))) return null;
      if (src.ton && cand.ton && src.ton !== cand.ton) return null;
      if (src.series2 && cand.series2 && src.series2 !== cand.series2) return null;   // "Lunar Discovery" is not "Lunar Fit"
      if (src.mm && cand.mm && src.mm !== cand.mm) return null;
      seriesOnly = true;
    } else {
      // no model number (lipstick, cream, shirt ...): stores word these titles differently, so most of the
      // title's words must be shared (checked on Purplle / Nykaa titles of the same lipstick), and the pack size
      // must be equal (below). Never 'exact' without a pack size on both sides.
      if (!eq(src.quals, cand.quals)) return null;
      const a = [...src.allWords], shared = a.filter(w => cand.allWords.has(w)).length;
      const bw = new Set(tokens(src.brand || '')), cw = [...cand.allWords].filter(w => !bw.has(w)); // V2.0.1: the brand is not a title word
      const base = Math.min(a.length, cw.length) || a.length; // V2.0.1: Amazon titles are long; compare with the shorter title
      if (a.length < 2 || shared < 2 || shared / base < 0.6) return null;
      // both titles name something the other does not (a shade "Nude Dream" vs "Velvet", a colour): another product
      const TYPE = /^(lip|lips|lipstick|liquid|colour|color|matte|cream|creme|gel|lotion|serum|wash|face|facewash|cleanser|shade|tint|balm|stick|crayon|gloss|transfer|proof|transferproof|smudge|waterproof|hydrating|moisturising|moisturizing|shirt|tshirt|fit|slim|regular|casual|solid|printed|performance|boost|running|shoe|sneaker|sport|sports|walking|training|lightweight|weightless|smudgeproof|longlasting|lasting|long|quick|drying|intense|rich|soft|nourishing|creamy|pigmented|highly|hr|hrs)$/;
      const colW = new Set(cand.color ? [] : tokens(src.color || '')); // V2.0.1: the other store does not name the colour: not a difference
      const onlySrc = a.filter(w => !cand.allWords.has(w) && !TYPE.test(w) && !colW.has(w)), onlyCand = cw.filter(w => !src.allWords.has(w) && !TYPE.test(w) && !(!src.color && new RegExp('^(?:' + COLORS + ')$', 'i').test(w))); // V2.0.4: a colour named only by the other store is not a different product
      const colA = new Set((src.core + ' ' + [...src.allWords].join(' ')).match(new RegExp(COLORS, 'gi')) || []), colB = (cand.core.match(new RegExp(COLORS, 'gi')) || []);
      // V2.0.4: long titles list different features ("EvenCrisp Technology, Touch Control" / "PFOA & BPA Free"): when the product NAMES (core) are the same, those are not a different product
      let sameName = false;
      if (onlySrc.length && onlyCand.length && src.core && cand.core) {
        const ca = E.signature(src.core, {}).allWords, cb = E.signature(cand.core, {}).allWords;
        const na = [...ca].filter(w => !bw.has(w)), nb = [...cb].filter(w => !bw.has(w));
        sameName = na.length >= 2 && nb.length >= 2 && na.every(w => cb.has(w) || TYPE.test(w)) && nb.every(w => ca.has(w) || TYPE.test(w));
      }
      if ((onlySrc.length && onlyCand.length && !sameName) || (colA.size && colB.length && !colB.some(c => colA.has(c)))) return null;
      if (src.gender && cand.gender && src.gender !== cand.gender && src.gender !== 'u' && cand.gender !== 'u') return null; // V2.0.1: men's vs women's, before 'similar'
      // V2.0.4: shoes / clothes / a lipstick shade have no pack size: the same name words on both sides, nothing extra on either side, same gender = the same product
      if (!src.qty && !cand.qty && !src.storage && !cand.storage && !src.screen && !cand.screen && !onlySrc.length && !onlyCand.length && shared / base >= 0.8 && (!src.gender || src.gender === cand.gender)) return 'exact';
      if (!(src.qty && cand.qty) && !(src.storage && cand.storage) && !(src.screen && cand.screen)) return shared / base >= 0.6 ? 'similar' : null; // V2.0.1: never exact, only 'similar' // V2.0.1: a phone's storage is its variant (a weight like "218 g" is not a pack size)
    }
    // V2.1.76: another generation = another model; named on one side only = maybe another, never 'exact' (Bravia 2 vs Bravia 2 II)
    if (src.gen && cand.gen && src.gen !== cand.gen) return null;
    if ((src.gen || null) !== (cand.gen || null)) weak = true;
    if (src.network && cand.network && src.network !== cand.network) return null;
    if (src.gender && cand.gender && src.gender !== cand.gender && src.gender !== 'u' && cand.gender !== 'u') return null;
    // variant: RAM / storage / pack size must be equal; missing on the other side = unsure
    let sure = true;
    if (src.screen && cand.screen && src.screen !== cand.screen) return null; // V2.0.1: 43 inch is not 55 inch
    if (!!src.screen !== !!cand.screen) sure = false;   // V2.1.73: 13.6" or 15.3" MacBook Air when only one store names the size = unsure
    for (const f of ['storage', 'ram', 'qty']) {
      if (f === 'qty' && (src.ram || src.storage)) continue; // V2.0.1: phones / laptops: "218 g" is the weight, not a pack size
      if (src[f] && cand[f] && src[f].toLowerCase().replace(/\s/g, '') !== cand[f].toLowerCase().replace(/\s/g, '')) return null;
      if (f === 'ram' && src.ram && !cand.ram && src.storage && cand.storage && src.color && cand.color && sameVal('color', src.color, cand.color)) continue; // V2.0.1: Flipkart-style titles name storage + colour, not RAM
      if ((src[f] && !cand[f]) || (!src[f] && cand[f])) sure = false; // V1.5.3: a size on one side only = unsure
    }
    if (src.color && cand.color && !sameVal('color', src.color, cand.color)) sure = false;
    if (src.gender && !cand.gender) sure = false;
    if (weak || relaxed) sure = false;
    if (seriesOnly && !((src.qty && cand.qty) || (src.screen && cand.screen) || (src.storage && cand.storage))) sure = false;
    return sure ? 'exact' : 'similar';
  };

  // short search words: brand + model + storage
  E.query = (title, sig) => {
    title = String(title || '').split(/\s*[:;]\s+/)[0]; // V2.0.1: "iPhone 16 128 GB: 5G Mobile Phone with..." - text after ': ' is a description (a ':' also breaks Tata CLiQ / Vijay Sales search)
    // V2.0.2: marketing words ("2026 Launch", "New", "Latest") and the feature list after "with / featuring" are not the product name: other stores do not write them
    // V2.0.3: store-title wrapping ("Buy X Online - Croma", "X | Flipkart.com") is not part of the product name
    title = String(title || '').replace(/\s*[-|–—:]\s*(?:croma|amazon\.in|flipkart(?:\.com)?|reliance digital|vijay sales|tata cliq|snapdeal|myntra|ajio|nykaa|purplle|jiomart)\b.*$/i, '').replace(/^\s*(?:buy|shop|order)\s+/i, '').replace(/^\s*brand\s+new\s+/i, '').replace(/\s+(?:online|at best price|best price)\b.*$/i, '');
    const longer = (() => { if (sig.codes && sig.codes.size) return ''; const parts = clean(String(title).replace(/\(.*?\)|\[.*?\]/g, ' ')).split(/\s[|–—-]\s|\||,/).map(x => x.trim()).filter(Boolean); return parts.length > 1 && parts[0].split(' ').length <= 5 ? parts[1].split(' ').filter(w => !/%|\+|"|″|\d\.\d/.test(w)).slice(0, 4).join(' ') : ''; })();   // V2.1.74
    let c0 = coreOf(title).replace(/\b(?:(?:19|20)\d{2}\s+)?(?:newly\s+)?launch(?:ed)?\b|\b(?:brand\s+)?new\b(?!\s+(?:york|balance|era|zealand|delhi))|\blatest\b|\bupgraded\b/gi, ' ');
    c0 = clean(c0);
    { const cut = c0.split(/\s+(?:with|featuring|having|for)\s+/i)[0]; if (cut.split(' ').length >= 2) c0 = cut; }
    const core = c0.split(' ').filter(w => !/^\d+(\.\d+)?(w|mah|hz|h|hrs?|mp|fps)$/i.test(w)).slice(0, 8).join(' '); // V1.5.3: other stores rarely write "44W" in the name
    const inTitle = v => !!v && new RegExp(String(v).replace(' ', '\\s?'), 'i').test(title);
    const extra = [sig.ram && inTitle(sig.ram) && !new RegExp(sig.ram.replace(' ', '\\s?'), 'i').test(core) ? sig.ram.replace(' ', '') : '', sig.storage && inTitle(sig.storage) && !new RegExp(sig.storage.replace(' ', '\\s?'), 'i').test(core) ? sig.storage : ''].filter(Boolean).join(' ');
    const more = longer.split(' ').filter(w => w && !new RegExp('\\b' + w.replace(/[^a-z0-9]/gi, '') + '\\b', 'i').test(core)).join(' ');
    let q = clean(`${core} ${more} ${extra}`.replace(/[:;|]+/g, ' '));
    { const miss = [...(sig.codes || [])].filter(c => !new RegExp('\\b' + c + '\\b', 'i').test(q.replace(/[^a-z0-9]+/gi, ' '))); if (miss.length && miss.length <= 2) q = `${q} ${miss.join(' ')}`; }   // V2.1.73: a model code the name part left out
    if (sig.brand && !q.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes(sig.brand.toLowerCase())) q = `${sig.brand} ${q}`;
    return q.slice(0, 90);
  };

  // which kind of product (for picking stores)
  // which kind of product (for picking stores): the page's category line first, then the title
  const SECTOR_WORDS = [
    ['appliances', /refrigerator|fridge|washing machine|air conditioner|\bac\b|microwave|oven|appliance|purifier|geyser|water heater|ceiling fan|table fan|mixer|grinder|juicer|kettle|induction|vacuum cleaner|dishwasher|chimney|air fryer|\biron\b|cooler|inverter/],
    ['electronics', /mobile|smartphone|phone\b|laptop|notebook|tablet|\bipad\b|television|\btv\b|smart tv|headphone|earphone|earbud|tws|neckband|speaker|soundbar|camera|smart ?watch|\b(?:apple|galaxy|pixel|oneplus|redmi|amazfit|huawei) watch\b|\bwatch\s?(?:se|ultra|series|gt|fit|\d)\b|smartband|fitness band|electronics|computer|monitor|printer|gaming|console|router|power bank|charger|keyboard|mouse|pendrive|ssd|hard disk|memory card|projector|\biphone|\bipad|\bgalaxy\b|\bpixel\b|macbook|airpods|\bbuds\b|earbuds?|headsets?|bluetooth|\b5g\b|\b\d{2,4}\s?gb\b|\b\d\s?tb\b/],
    ['beauty', /beauty|make-?up|cosmetic|skin ?care|hair ?care|lipstick|lip balm|lip tint|lip gloss|liner|kajal|mascara|eyeshadow|foundation|concealer|compact|primer|blush|highlighter|nail|serum|toner|cleanser|face ?wash|moisturi[sz]er|sunscreen|spf|body lotion|body wash|shower gel|shampoo|conditioner|hair oil|hair mask|perfume|fragrance|deodorant|eau de|cologne|trimmer|shaving|beard|grooming|personal care/],
    ['fashion', /fashion|clothing|apparel|footwear|t-?shirt|shirt|jeans|trouser|\bpants?\b|shorts|dress|kurta|kurti|saree|lehenga|salwar|dupatta|\btops?\b|jacket|hoodie|sweatshirt|sweater|blazer|innerwear|bra\b|brief|socks|shoe|sneaker|sandal|slipper|flip flop|heels|boots|loafer|handbag|backpack|wallet|belt|sunglasses|jewell?ery|earring|necklace|watch(es)?\b/],
    ['sports', /sports|fitness|\bcycle\b|bicycle|yoga|gym|dumbbell|treadmill|cricket|football|badminton|racket|swimming/],
    ['home', /kitchen|home|furniture|decor|bedsheet|curtain|cookware|mattress|pillow|sofa|storage box|lamp|towel/],
    // 2.2.2: food and daily needs - no store lists "grocery", so only the all-product stores ("*": Amazon, Flipkart, BigBasket, Blinkit, JioMart...) are searched
    ['grocery', /grocery|gourmet|\b(?:mustard|sunflower|groundnut|olive|coconut|soyabean|rice bran|cooking|edible)\s+oil\b|\bghee\b|\batta\b|\bmaida\b|\bbesan\b|basmati|\brice\b|\bdal\b|\bpulses?\b|masala|spices?\b|\bturmeric\b|\bhaldi\b|\bjeera\b|\bsugar\b|\bjaggery\b|\bsalt\b|\bhoney\b|\btea\b|\bcoffee\b|biscuit|cookies|namkeen|\bchips\b|\bsnacks?\b|\bjuice\b|\bcereal|\boats\b|muesli|cornflakes|noodles|\bpasta\b|ketchup|\bsauce\b|\bjam\b|pickle|chocolate|dry ?fruits?|almonds?|cashews?|raisins?|\bmilk\b|paneer|\bbutter\b|\bcheese\b|\bcurd\b|\bflour\b|poha|\bsooji\b|\brava\b|vermicelli|\bbread\b|\beggs?\b/]
  ];
  // V2.1.67 P2 GLOBAL: the kind from the TITLE first (a breadcrumb can carry menu words), the category's kind added
  // when it differs ("electronics,home"); a store of either kind is searched
  const secOfText = t => { t = String(t || '').toLowerCase(); if (!t) return ''; for (const [sec, re] of SECTOR_WORDS) if (re.test(t)) return sec; return ''; };
  E.sectorOf = (category, title) => {
    let ts = secOfText(title);
    // V1.5.3: phone titles often say neither "mobile" nor "phone" ("vivo T5 Lite 44W 5G (64 GB) (4 GB RAM)")
    if (!ts && /\b\d+\s?gb\b.*\b(ram|rom)\b|\b(ram|rom)\b.*\b\d+\s?gb\b|\b\d+\s?gb\s?\+\s?\d+\s?gb\b|\b\d{4,5}\s?mah\b/i.test(title || '')) ts = 'electronics';
    // V2.1.76: grooming machines are sold by beauty AND electronics shops (Croma / Reliance sell trimmers)
    if (/\b(trimmer|shaver|epilator|hair ?dryer|straightener|grooming kit)\b/i.test(title || '')) ts = [ts, 'appliances'].filter(Boolean).join(',');
    const cs = secOfText((category || []).join(' > '));
    return [...new Set([ts, cs].filter(Boolean))].join(',');
  };
  // stores worth searching: the product's kind only; kind unknown = only stores that sell everything ("*").
  // V2.1.67 P2 GLOBAL order: stores of this kind -> the product's own brand store -> marketplaces ("*"); another
  // brand's store is never searched (boAt / Dell for a Redmi phone) (a brand store = catalog slug "...-store" / "...-shop", its brand = first word of its name). The search cap
  // used to fill with marketplaces / grocery apps before the phone shops (Redmi on Flipkart: only Snapdeal searched).
  const FAMILY = { xiaomi: /\b(xiaomi|redmi|poco|mi)\b/i };   // brands sold under other names
  const storeBrand = s => /-(store|shop)$/.test(String((s && s.slug) || '')) ? (String((s && s.name) || '').trim().split(/\s+/)[0] || '').toLowerCase().replace(/[^a-z0-9]/g, '') : '';
  E.storesFor = (sector, stores, here, title) => {
    const want = String(sector || '').toLowerCase().split(/[,\s]+/).filter(Boolean), t = String(title || '');
    const tier = s => {
      const sec = String(E.rule(s, 'sectors') || '*').toLowerCase().split(/[,\s]+/), b = storeBrand(s);
      if (want.length && !sec.includes('*') && !want.some(w => sec.includes(w))) return -1;   // V2.1.73: kind unknown = every store (was only '*' ones)
      if (b) return (FAMILY[b] || new RegExp('\\b' + b + '\\b', 'i')).test(t) ? 1 : -1;
      // V2.1.86: kind unknown (a name made from a link's words, "casio vintage b640wgg9df ... band") = the all-product stores FIRST
      // (they were last, behind every other store, and fell off the end of the list: Flipkart was never searched)
      return want.length ? (sec.includes('*') ? 2 : 0) : (sec.includes('*') ? 0 : 2);
    };
    return (stores || []).filter(s => s && s.enabled !== false && s.live !== false && s.slug !== here)
      .map((s, i) => ({ s, k: tier(s), i })).filter(x => x.k >= 0).sort((a, b) => a.k - b.k || a.i - b.i).map(x => x.s);
  };

  /* ---------- 3) reading a store's search page ---------- */
  // selling price first ("offer_price" 243 beats "price" 450 = MRP on Purplle); a price object is read inside
  const PRICE_KEYS = ['sellingPrice', 'selling_price', 'finalPrice', 'final_price', 'offerPrice', 'offer_price', 'our_price', 'specialofferPrice', 'salePrice', 'sale_price', 'discountedPrice', 'discounted_price', 'specialPrice', 'effectivePrice', 'show_sales_price', 'price', 'value'];   // V2.1.65: + show_sales_price (mi.com)
  const MRP_KEYS = ['mrp', 'mrpPrice', 'maxRetailPrice', 'listPrice', 'originalPrice', 'actualPrice', 'strikeOffPrice', 'wasPrice'];
  const NAME_KEYS = ['name', 'productName', 'productname', 'title', 'displayName', 'product_name', 'productTitle', 'display_name', 'desc'];   // V2.1.66: + display_name, desc (BigBasket)
  // V2.1.66 GLOBAL: a selling price kept deeper inside a "pricing" block (BigBasket pricing.discount.prim_price.sp)
  const DEEP_SP = ['sp', 'sellingPrice', 'selling_price', 'offerPrice', 'offer_price', 'finalPrice', 'final_price', 'salePrice', 'sale_price', 'min'];   // min: JioMart price.effective.min
  const deepPrice = x => {
    const walk = (o, d) => { if (!o || typeof o !== 'object' || d > 4) return null; for (const k of DEEP_SP) { const n = typeof o[k] === 'object' ? null : num(o[k]); if (n) return n; } for (const k in o) { if (/mrp|max|was|strike|list|mark|emi|bank|subscription|sec_/i.test(k)) continue; const v = o[k]; if (v && typeof v === 'object') { const n = walk(v, d + 1); if (n) return n; } } return null; };
    for (const k in x) if (/^pric/i.test(k) && x[k] && typeof x[k] === 'object' && !Array.isArray(x[k])) { const n = walk(x[k], 0); if (n) return n; }
    return null;
  };
  const URL_KEYS = ['url', 'productUrl', 'pdpUrl', 'landingPageUrl', 'productURL', 'webURL', 'actionUrl', 'seoUrl', 'link', 'href', 'shareUrl', 'pdp_url', 'item_link', 'absolute_url', 'slug'];   // V2.1.65: + item_link (mi.com), absolute_url
  const pickNum = (o, keys, d = 0) => {
    for (const k of keys) {
      let v = o[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        const inner = v.value != null ? v.value : v.doubleValue != null ? v.doubleValue : v.amount != null ? v.amount : v.final != null ? v.final : null;
        v = inner != null ? inner : d < 2 ? pickNum(v, keys, d + 1) : null;
      }
      const n = num(v); if (n) return n;
    }
    return null;
  };
  const pickStr = (o, keys) => { for (const k of keys) if (typeof o[k] === 'string' && o[k].trim()) return o[k].trim(); return ''; };

  // JSON blobs inside <script> (Next.js / Redux state): a balanced { ... } after "=" or the whole script
  function jsonBlobs(doc) {
    const out = [];
    for (const s of doc.querySelectorAll('script')) {
      const ty = (s.getAttribute('type') || '').toLowerCase();
      if (ty === 'application/ld+json') continue;
      const t = s.textContent || '';
      if (t.length < 200 || t.length > 4e6) continue;
      if (ty === 'application/json' || s.id === '__NEXT_DATA__' || /^\s*\{[\s\S]*\}\s*$/.test(t.slice(0, 5)  + t.slice(-5))) { try { out.push(JSON.parse(t)); continue; } catch (e) { if (ty === 'application/json') continue; } }
      const re = /=\s*\{/g;
      let n = 0, mm;
      while (n++ < 4 && (mm = re.exec(t))) {
        const i = mm.index + mm[0].length - 1;
        let depth = 0, inStr = false, q = '', j = i;
        for (; j < t.length; j++) {
          const c = t[j];
          if (inStr) { if (c === '\\') j++; else if (c === q) inStr = false; continue; }
          if (c === '"' || c === "'") { inStr = true; q = c; } else if (c === '{') depth++; else if (c === '}') { depth--; if (!depth) break; }
        }
        if (j - i > 200) { try { out.push(JSON.parse(t.slice(i, j + 1))); } catch (e) {} }
        re.lastIndex = j + 1;
      }
    }
    return out;
  }

  // V2.1.66 GLOBAL: a brand's own store often leaves its brand out of the name ("LOQ 15AHP11" on lenovo.com):
  // a brand store (slug "...-store" / "...-shop" in the catalog) whose website carries the brand word gets that brand put in front
  const ownBrand = (list, s) => {
    const b = String((s && s.name) || '').trim().split(/\s+/)[0] || '', bl = b.toLowerCase();
    if (!/-(store|shop)$/.test(String((s && s.slug) || '')) || bl.length < 2 || !cleanDomain(s && s.domain).replace(/[^a-z0-9]/g, '').includes(bl.replace(/[^a-z0-9]/g, ''))) return list;
    return list.map(r => new RegExp('\\b' + bl.replace(/[^a-z0-9]/g, '') + '\\b', 'i').test(r.title) ? r : { ...r, title: b + ' ' + r.title });
  };
  // the plain start of a store's product-code pattern: "/in/en/p/[^?#]+/(..)" -> "/in/en/p/"
  const keyLit = s => (String(E.rule(s, 'key_regex') || '').match(/^\/[a-z0-9/_-]*/i) || [''])[0];
  function fromJson(blobs, base, isProductUrl, lit = '') {
    const found = [];
    const seen = new Set();
    const walk = (x, d) => {
      // V2.1.72 GLOBAL: big page states (Reliance: 1.2 MB, other widgets' products first) - read deeper and keep up to 400 (the matcher picks)
      if (!x || typeof x !== 'object' || d > 22 || found.length >= 400) return;
      if (Array.isArray(x)) { x.forEach(y => walk(y, d + 1)); return; }
      let name = pickStr(x, NAME_KEYS);
      // V2.1.66: brand kept apart (BigBasket brand.name "fresho!"): put it in front when the name does not have it
      const brand = x.brand && typeof x.brand === 'object' ? pickStr(x.brand, ['name']) : (typeof x.brand === 'string' ? x.brand : '');
      if (name && brand && brand.length <= 40 && !name.toLowerCase().replace(/[^a-z0-9]/g, '').includes(brand.toLowerCase().replace(/[^a-z0-9]/g, ''))) name = brand + ' ' + name;
      if (name && name.length >= 8 && name.length <= 300) {
        // relative address or bare slug: try it as it is, then under /product/ and /p/ (Purplle sends only the slug)
        let url = '';
        const raw = pickStr(x, URL_KEYS);
        if (raw) {
          // V2.1.65 GLOBAL: an address without the store's locale part ("/p/laptops/..." on lenovo.com/in/en/p/...) gets it from the store's own product-code pattern
          const rel = raw.startsWith('/') ? raw : '/' + raw;
          const pre = [...lit].map((ch, i) => ch === '/' && i > 0 ? lit.slice(0, i) + rel : '').filter(Boolean);
          for (const c of /^https?:/i.test(raw) ? [raw] : [rel, '/product/' + raw.replace(/^\//, ''), '/p/' + raw.replace(/^\//, ''), ...pre]) {
            let u = ''; try { u = new URL(c, base).toString(); } catch (e) { continue; }
            if (isProductUrl(u)) { url = u; break; }
          }
        }
        const price = pickNum(x, PRICE_KEYS) || (x.offers && pickNum(Array.isArray(x.offers) ? x.offers[0] || {} : x.offers, ['price', 'lowPrice'])) || (x.prices && pickNum(x.prices, PRICE_KEYS)) || deepPrice(x);
        let mrp = pickNum(x, MRP_KEYS) || (x.prices && pickNum(x.prices, MRP_KEYS)) || (x.price && typeof x.price === 'object' ? pickNum(x.price, MRP_KEYS) : null);
        if (!mrp && typeof x.price !== 'object') { const p0 = num(x.price); if (p0 && price && p0 > price) mrp = p0; }
        if (url && price && isProductUrl(url) && !seen.has(url)) {
          seen.add(url);
          let img = x.image || x.imageUrl || x.searchImage || ''; if (Array.isArray(img)) img = img[0]; if (img && typeof img === 'object') img = img.url || '';
          const stock = x.inStock === false || x.isOutOfStock === true || /out ?of ?stock|sold ?out/i.test(String(x.availability || x.stockStatus || x.inventoryStatus || ''));
          found.push({ title: clean(name), price, mrp: mrp && mrp > price ? mrp : null, url, image: typeof img === 'string' ? img : '', inStock: !stock, src: 'json' });
          return;
        }
      }
      for (const k in x) if (x[k] && typeof x[k] === 'object') walk(x[k], d + 1);
    };
    blobs.forEach(b => walk(b, 0));
    return found;
  }

  const priceTexts = el => {
    const out = [];
    for (const e of el.querySelectorAll('*')) {
      if (e.children.length > 1) continue;
      const t = clean(e.textContent);
      if (t.length > 40 || !/(₹|Rs\.?)\s?\d/.test(t)) continue;
      const v = num(t); if (!v) continue;
      const cls = ((e.className && typeof e.className === 'string' ? e.className : '') + ' ' + (e.parentElement && typeof e.parentElement.className === 'string' ? e.parentElement.className : '')).toLowerCase();
      const struck = !!e.closest('del,s,strike') || /strike|line-?through|mrp|old|was|original|actual/.test(cls) || /^m\.?r\.?p/i.test(t) || /line-through/.test(e.getAttribute('style') || '');
      out.push({ v, struck, off: /off|save|emi|\/mo|per month|cashback|coupon/i.test(t) });
    }
    return out;
  };

  // a store's search API answers in JSON (Croma, Tata CLiQ, Vijay Sales, Purplle): read the products from it directly
  E.parseSearchText = (text, s, base) => {
    const t = String(text || '').trim();
    if (/^[\[{]/.test(t)) {
      let j = null; try { j = JSON.parse(t); } catch (e) { return []; }
      const keyRe = safeRe(E.rule(s, 'key_regex'));
      const site = 'https://www.' + cleanDomain(s.domain) + '/';
      const isProductUrl = u => onDomain(u, s.domain) && (!keyRe || keyRe.test((() => { try { const x = new URL(u); return x.pathname + x.search; } catch (e) { return ''; } })()));
      // V2.1.66: Admin field mapping for a JSON answer: "Result card" = $<field that every product has>, title / price = field paths,
      // link = an address with {field} parts. Example (Blinkit): $identity.id · name.text · normal_price.text · https://blinkit.com/prn/p/prid/{identity.id}
      const card = String(E.rule(s, 'search_card') || '');
      if (card.startsWith('$')) {
        const at = (o, p) => String(p || '').split('.').filter(Boolean).reduce((a, k) => (a == null ? a : a[k]), o);
        const out = [], seen = new Set();
        const walk = (x, d) => {
          if (!x || typeof x !== 'object' || d > 25 || out.length >= 40) return;
          if (Array.isArray(x)) { x.forEach(y => walk(y, d + 1)); return; }
          if (at(x, card.slice(1)) != null) {
            const title = clean(at(x, E.rule(s, 'search_title')) || ''), price = num(at(x, E.rule(s, 'search_price')));
            let url = String(E.rule(s, 'search_link') || '').replace(/\{([\w.]+)\}/g, (m, k) => encodeURIComponent(String(at(x, k) ?? '')));
            try { url = new URL(url, site).toString(); } catch (e) { url = ''; }
            if (title.length >= 4 && price && url && isProductUrl(url) && !seen.has(url)) { seen.add(url); out.push({ title, price, mrp: null, url, image: '', inStock: true, src: 'json-map' }); }
            return;
          }
          for (const k in x) if (x[k] && typeof x[k] === 'object') walk(x[k], d + 1);
        };
        walk(j, 0);
        return ownBrand(out, s);
      }
      return ownBrand(fromJson([j], site, isProductUrl, keyLit(s)).slice(0, 400), s);
    }
    return E.parseSearch(new DOMParser().parseFromString(t, 'text/html'), s, base);
  };
  E.parseSearch = (doc, s, base) => {
    const keyRe = safeRe(E.rule(s, 'key_regex'));
    const isProductUrl = u => onDomain(u, s.domain) && (!keyRe || keyRe.test((() => { try { const x = new URL(u); return x.pathname + x.search; } catch (e) { return ''; } })()));
    let list = [];
    // a) Admin selectors for this store
    const card = E.rule(s, 'search_card');
    if (card) {
      try {
        for (const c of doc.querySelectorAll(card)) {
          const a = c.querySelector(E.rule(s, 'search_link') || 'a[href]'); if (!a) continue;
          const url = new URL(a.getAttribute('href'), base).toString();
          const tEl = E.rule(s, 'search_title') ? c.querySelector(E.rule(s, 'search_title')) : null;
          const pEl = E.rule(s, 'search_price') ? c.querySelector(E.rule(s, 'search_price')) : null;
          const pt = priceTexts(c);
          const price = pEl ? num(pEl.textContent) : (pt.find(p => !p.struck && !p.off) || {}).v;
          const title = clean(tEl ? tEl.textContent : a.getAttribute('title') || (c.querySelector('img[alt]') || {}).alt || a.textContent);
          if (price && title.length >= 8) list.push({ title, price, mrp: (pt.find(p => p.struck && p.v > price) || {}).v || null, url, inStock: !/out of stock|sold out|currently unavailable|coming soon/i.test(c.textContent), src: 'admin' });
        }
      } catch (e) { /* bad selector in Admin */ }
    }
    // b) structured data: JSON-LD ItemList / Product, then the page's own JSON state
    if (!list.length) {
      for (const x of E.ldAll(doc)) {
        const items = isType(x, 'ItemList') && Array.isArray(x.itemListElement) ? x.itemListElement.map(i => i.item || i) : isType(x, 'Product') ? [x] : [];
        for (const it of items) {
          if (!it || !it.name) continue;
          const off = Array.isArray(it.offers) ? it.offers[0] : it.offers;
          const price = num(off && (off.price || off.lowPrice));
          let url = it.url || (off && off.url) || ''; try { url = new URL(url, base).toString(); } catch (e) { url = ''; }
          if (price && url && isProductUrl(url)) list.push({ title: clean(it.name), price, mrp: null, url, inStock: !/OutOfStock|SoldOut/i.test(String(off && off.availability || '')), src: 'ld' });
        }
      }
    }
    if (!list.length) list = fromJson(jsonBlobs(doc), base, isProductUrl, keyLit(s));
    // c) the result cards themselves: a product link + the ₹ price in the same card
    if (!list.length) {
      const byUrl = new Map();
      for (const a of doc.querySelectorAll('a[href]')) {
        let url; try { url = new URL(a.getAttribute('href'), base); } catch (e) { continue; }
        url.hash = '';
        if (!isProductUrl(url.toString())) continue;
        const key = keyRe ? ((url.pathname + url.search).match(keyRe) || [])[1] : url.pathname;
        if (!key || byUrl.has(key)) continue;
        // climb to the card: holds a ₹ price, but no link to another product
        let c = a, ok = null;
        for (let i = 0; i < 7 && c.parentElement; i++) {
          c = c.parentElement;
          const keys = new Set([...c.querySelectorAll('a[href]')].map(x => { try { const u = new URL(x.getAttribute('href'), base); return isProductUrl(u.toString()) ? ((u.pathname + u.search).match(keyRe || /.*/) || [])[keyRe ? 1 : 0] : null; } catch (e) { return null; } }).filter(Boolean));
          if (keys.size > 1) break;
          if (priceTexts(c).length) { ok = c; break; }
        }
        if (!ok || /\bsponsored\b/i.test(clean(ok.textContent).slice(0, 60))) continue;
        const pt = priceTexts(ok);
        const main = pt.find(p => !p.struck && !p.off); if (!main) continue;
        const mrp = (pt.find(p => p.struck && p.v > main.v) || {}).v || null;
        const img = ok.querySelector('img[alt]');
        // the product name = the card line that shares most words with the product link ("apple-iphone-16-128-gb-...");
        // lines like "Currently unavailable online. Visit nearest store." are never a name (Reliance Digital)
        const slugWords = new Set(tokens(decodeURIComponent(url.pathname)));
        const lines = [...ok.querySelectorAll('*')].filter(e => !e.children.length).map(e => clean(e.textContent))
          .filter(t => t.length >= 10 && t.length <= 250 && !/₹|Rs\.?\s?\d|% off|rating|review|delivery|deliver|offer|emi|unavailable|visit|nearest|in stock|out of stock|sold out|add to|wishlist|compare/i.test(t));
        const score = t => tokens(t).filter(w => slugWords.has(w)).length;
        lines.sort((x, y) => score(y) - score(x) || y.length - x.length);
        const altOk = img && img.alt && img.alt.length >= 10 && score(img.alt) >= 2;
        const title = clean(a.getAttribute('title') || (altOk ? img.alt : '') || lines[0] || '');
        if (title.length < 8) continue;
        // short spec lines in the card ("6 GB RAM | 128 GB ROM"): used for RAM / storage / size only, never for the model
        const extra = [...ok.querySelectorAll('*')].filter(e => !e.children.length).map(e => clean(e.textContent)).filter(t => t.length <= 80 && /\b\d+\s?(gb|tb|ml|g|kg|l)\b/i.test(t) && !/₹/.test(t)).slice(0, 4).join(' | ');
        byUrl.set(key, { title, price: main.v, mrp, url: url.toString(), extra, inStock: !/out of stock|sold out|currently unavailable|coming soon/i.test(ok.textContent), src: 'cards' });
      }
      list = [...byUrl.values()];
    }
    return ownBrand(list.slice(0, 400), s);
  };

  // V2.1.87 GLOBAL: a search card with a CUT title ("CASIO Vintage Gold Dial Stainless Steel Band Digital Watch -...") leaves the model code
  // out, so the right product was only "similar". The card's own link names it ("/casio-b640wgg-9df-vintage-.../p/itm..."): when the cut
  // title has no model code, the code (and the piece written after it, "9df") is taken from the link's name part.
  E.cardSig = (title, url) => {
    let cs = E.signature(title, {});
    if (!/(\.{3}|\u2026)\s*$/.test(String(title || '')) || (cs.strong && cs.strong.size)) return cs;
    let seg = '';
    try { seg = decodeURIComponent(new URL(url).pathname).split('/').filter(x => x.split('-').length >= 4).sort((a, b) => b.length - a.length)[0] || ''; } catch (e) {}
    if (!seg) return cs;
    const w = seg.toLowerCase().split('-').filter(Boolean), ls = E.signature(w.join(' '), {}), add = [];
    w.forEach((x, i) => { if (ls.strong && ls.strong.has(x)) { add.push(x); if (/^\d{1,2}[a-z]{1,3}$/.test(w[i + 1] || '')) add.push(w[i + 1]); } });
    if (!add.length) return cs;
    // V2.1.88: the completed name is kept (fullTitle) and saved with the row, so the remembered row and the site read the code too
    // the link's first words before the code (the brand: some cards show it apart from the name) come back too when the name lacks them
    const base = String(title).replace(/[\s.\u2026-]+$/, ''), have = new Set(base.toLowerCase().split(/[^a-z0-9]+/));
    const lead = w.slice(0, w.findIndex(x => ls.strong.has(x))).filter(x => /^[a-z]{2,}$/.test(x) && !have.has(x)).slice(0, 2);
    const full = (lead.length ? lead.join(' ').toUpperCase() + ' ' : '') + base + ' ' + add.join(' ').toUpperCase();
    cs = E.signature(full, {}); cs.fullTitle = full;
    return cs;
  };

  /* ---------- live compare (store page and site bridge) ----------
     ask(msg) = a function that sends a message to the background script and resolves with its answer. */
  E.liveCompare = async ({ product, details, stores, ask, onUpdate, max = E.LIVE_MAX }) => {
    const sig = E.signature(product.title, details && details.fields);
    const sector = E.sectorOf(details && details.category, product.title);
    const q = E.query(product.title, sig);
    const targets = E.storesFor(sector, stores, product.store, product.title).filter(s => !NEVER_FETCH.has(s.slug) && E.searchUrl(s, q)).slice(0, max);
    const rows = [], similar = [], status = {};
    const inBand = v => E.inBand(v, product.price);
    // V1.5.3: an "exact" match far cheaper / dearer than this page is most likely another size: shown as similar
    const sameBand = v => !(product.price > 0) || (v >= product.price * 0.6 && v <= product.price * 1.6);
    const checked = targets.map(s => ({ slug: s.slug, name: s.name, search: E.searchUrl(s, q) }));
    const push = () => { try { onUpdate && onUpdate({ rows: rows.slice(), similar: similar.slice(), status: { ...status }, q, sector, checked }); } catch (e) {} };
    // remembered results (this browser 6 h, then PricePulse cache 12 h)
    let cached = null;
    try { cached = await ask({ type: 'pp-live-get', store: product.store, key: product.key }); } catch (e) {}
    let dbg = false; try { dbg = !!localStorage.getItem('ppDebug'); } catch (e) {}
    if (dbg) { cached = null; try { console.debug('[PP compare] debug ON: cache skipped, stores:', targets.map(t => t.slug).join(',')); } catch (e) {} }
    const fresh = cached && cached.ok && Array.isArray(cached.rows) ? cached.rows : [];
    const done = new Set(); // V2.0.4: only stores with a remembered price are skipped; a store searched before without a price is searched again (it was hidden from the list)
    for (const r of fresh) {
      const s = stores.find(x => x.slug === r.store); if (!s || r.store === product.store) continue;
      if (Date.now() - Date.parse(r.seenAt) > (r.shared ? 12 : 6) * 3600e3) continue;
      if (!inBand(r.price) || (product.booked && r.price === product.booked)) continue;   // V2.1.81: a pre-order page's booking amount is no store's price
      // V1.5.3: an older version may have saved a wrong match: check it again with today's rules
      let m = r.match, full = ''; try { const cs = E.cardSig(r.title || '', r.url || ''); full = cs.fullTitle || ''; try { cs.linkWords = decodeURIComponent(new URL(r.url).pathname).replace(/[^a-z0-9]+/gi, ' '); } catch (e) {} m = E.match(sig, cs); } catch (e) {}   // V2.1.88: a remembered cut name gets its code (and brand) from its link too
      if (!m) continue;
      if (m === 'exact' && !sameBand(r.price)) m = 'similar';
      ((m === 'exact') ? rows : similar).push({ ...r, title: full || r.title, match: m }); done.add(r.store); status[r.store] = 'cached';   // V2.1.89: and is handed on with the completed name
    }
    push();
    // one store: search, keep the cheapest exact match. Some stores rank badly when the brand word is in the
    // search (Vijay Sales: "Apple iPhone 16" lists iPhone 18 Pro first, "iPhone 16 128 GB" works), so a second
    // search without the brand runs when the first finds nothing exact.
    const qNoBrand = (() => { const bt = tokens(sig.brand); const w = q.split(' ').filter(x => !bt.includes(x.toLowerCase())); return w.length >= 2 && w.length < q.split(' ').length ? w.join(' ') : ''; })();
    // short name: brand + model words, without sizes / RAM / storage ("Instant Vortex Plus", "Samsung Galaxy M36")
    const qShort = (() => { const w = q.split(' ').filter(x => !/\d+(\.\d+)?\s?(gb|tb|l|ml|kg|g|w|inch|cm|mm)$/i.test(x) && !/^(gb|tb)$/i.test(x)); return w.slice(0, 4).join(' '); })();
    const searchOnce = async (s, words) => {
      const url = E.searchUrl(s, words);
      let res = null;
      try { res = await ask({ type: 'pp-fetch', url, store: s.slug }); } catch (e) {}
      if (!res || !res.ok || !res.html) return { err: res && res.blocked ? 'blocked' : 'failed', why: res ? (res.why || (res.ok ? 'empty html' : '')) : 'no response', url };
      let cands = []; try { cands = E.parseSearchText(res.html, s, res.url || url); } catch (e) { return { err: 'failed' }; }
      let best = null, bestSim = null;
      for (const c of cands) {
        if (c.inStock === false) continue;
        if (!inBand(c.price) || (product.booked && c.price === product.booked)) continue; // a bundle / accessory / wrong unit; V2.1.81: a pre-order booking amount
        const cs = E.cardSig(c.title, c.url);
        if (cs.fullTitle) c.fullTitle = cs.fullTitle;
        try { cs.linkWords = decodeURIComponent(new URL(c.url).pathname).replace(/[^a-z0-9]+/gi, ' '); } catch (e) {}
        if (c.extra) { const xs = E.signature(c.extra, {}); cs.ram = cs.ram || xs.ram; cs.storage = cs.storage || xs.storage; cs.qty = cs.qty || xs.qty; }
        let m = E.match(sig, cs);
        if (m === 'exact' && !sameBand(c.price)) m = 'similar';
        if (m === 'exact' && (!best || c.price < best.price)) best = c;
        else if (m === 'similar' && (!bestSim || c.price < bestSim.price)) bestSim = c;
      }
      return { cands, best, bestSim, len: res.html.length, url: res.url || url, json: /^\s*[\[{]/.test(res.html) }; // V2.0.2: json = the store's API answered (0 results = not found, not unreadable)
    };
    const one = async s => {
      if (done.has(s.slug)) return;
      status[s.slug] = 'checking'; push();
      let r = await searchOnce(s, q);
      if (r.err === 'failed') { await new Promise(t => setTimeout(t, 1500)); r = await searchOnce(s, q); } // V2.0.4: one more try (a slow / busy store)
      if (!r.err && !r.best && qNoBrand) { const r2 = await searchOnce(s, qNoBrand); if (!r2.err && (r2.best || (!r.bestSim && r2.bestSim))) r = r2; }
      // V2.0.4: some store searches answer 0 for a long name (Vijay Sales: "Instant Vortex Plus 6L Air Fryer" = 0, "Instant Vortex Plus" = found): try the short name once
      if (!r.err && !r.best && !r.cands.length && qShort && qShort !== q) { const r3 = await searchOnce(s, qShort); if (!r3.err && (r3.best || r3.bestSim || r3.cands.length)) r = r3; }
      if (r.err) { status[s.slug] = r.err; try { console.debug('[PP compare]', s.slug, r.err, r.why || '', r.url || ''); } catch (e) {} push(); return; }
      const seenAt = new Date().toISOString();
      const keyRe = safeRe(E.rule(s, 'key_regex'));
      const keyOf = u => { try { const x = new URL(u); return keyRe ? ((x.pathname + x.search).match(keyRe) || [])[1] || null : null; } catch (e) { return null; } };
      const row = c => ({ store: s.slug, name: s.name, key: keyOf(c.url), price: c.price, mrp: c.mrp || null, url: c.url, title: (c.fullTitle || c.title).slice(0, 200), image: /^https:\/\//.test(c.image || '') ? String(c.image).slice(0, 500) : '', inStock: true, seenAt, variant: [sig.ram, sig.storage, sig.qty].filter(Boolean).join(' / ') || null, delivery: null, deliveryCharge: null });
      if (r.best) { rows.push({ ...row(r.best), match: 'exact' }); status[s.slug] = 'found'; }
      else { status[s.slug] = (r.cands.length || r.json) ? 'no-match' : 'empty'; try { console.debug('[PP compare]', s.slug, status[s.slug], 'want:', q, JSON.stringify(sig), 'got:', r.cands.length, 'html:', r.len, r.url, r.cands.slice(0, 6).map(c => c.title.slice(0, 80) + ' | ' + c.price).join(' || ')); } catch (e) {} if (r.bestSim) similar.push({ ...row(r.bestSim), match: 'similar' }); }
      push();
    };
    // three stores at a time
    const queue = targets.slice();
    await Promise.all([0, 1, 2].map(async () => { while (queue.length) await one(queue.shift()); }));
    const newRows = rows.concat(similar).filter(r => !done.has(r.store));
    if (newRows.length || targets.some(s => !done.has(s.slug))) {
      try { await ask({ type: 'pp-live-put', store: product.store, key: product.key, rows: newRows, tried: targets.filter(s => ['found', 'no-match'].includes(status[s.slug])).map(s => s.slug) /* V2.0.4: a failed store is tried again next time */ }); } catch (e) {}
    }
    return { rows, similar, status, q, sector, sig, checked };
  };

  /* 2.2.2 ONE SYSTEM: prices PricePulse users saw on other store pages in the last 7 days (RPC pp_ext_price_by_fp), picked the same way
     on the Find page (site) and in the store-page panel (extension): newest fitting page per store; a page of the same colour beats another
     colour; rank 0 = another colour ('similar'), 1 = fits, 2 = exact (1 and 2 count as the same product). This file is also served by the
     site (price-pulse.in/engine.js): change it here, then copy it to the site folder. */
  E.pickSeen = (title, list, keyOf) => {
    const t = String(title || ''), sig = E.signature(t, {}), best = new Map(), k0 = keyOf || (x => String(x.store || '').toLowerCase().replace(/[^a-z0-9]+/g, '-'));
    for (const x of list || []) {
      if (!x || !x.store || !/^https:\/\//.test(x.url || '') || !(Number(x.price) > 0)) continue;
      const m = E.match(sig, E.signature(String(x.title || ''), {})); if (!m) continue;
      const k = k0(x), o = best.get(k), rk = E.colorClash(t, x.title) ? 0 : m === 'exact' ? 2 : 1;
      if (!o || rk > o.rk || (rk === o.rk && Date.parse(x.seen_at || 0) > Date.parse(o.x.seen_at || 0))) best.set(k, { x, rk });
    }
    return [...best.values()].map(({ x, rk }) => ({ x, match: rk ? 'exact' : 'similar' }));
  };
  E.LIVE_MAX = 15; // stores searched live, the same on the Find page and in the panel
  // a price far from the product's own price is another product (a cover, a booking amount): the same check everywhere
  E.inBand = (v, ref) => !(Number(ref) > 0) || (Number(v) >= ref * 0.4 && Number(v) <= ref * 2.2);
  // 2.2.2 ONE SYSTEM: the store's own search page for a shopper (a human page, not the API the live check reads), by store name;
  // moved here from the site (premium-v200.js STORE_SEARCH) so the Find page and the panel use one list
  const SEARCH_PAGES = [
    ['Amazon',q=>`https://www.amazon.in/s?k=${encodeURIComponent(q)}`],['Flipkart',q=>`https://www.flipkart.com/search?q=${encodeURIComponent(q)}`],['Croma',q=>`https://www.croma.com/searchB?q=${encodeURIComponent(q)}`],['Myntra',q=>`https://www.myntra.com/${encodeURIComponent(q.toLowerCase().replace(/\s+/g,'-'))}`],['AJIO',q=>`https://www.ajio.com/search/?text=${encodeURIComponent(q)}`],['Meesho',q=>`https://www.meesho.com/search?q=${encodeURIComponent(q)}`],
  ['Nykaa',q=>`https://www.nykaa.com/search/result/?q=${encodeURIComponent(q)}`],
  ['Purplle',q=>`https://www.purplle.com/search?q=${encodeURIComponent(q)}`],
  ['Reliance Digital',q=>`https://www.reliancedigital.in/search?q=${encodeURIComponent(q)}`],
  ['Tata CLiQ',q=>`https://www.tatacliq.com/search/?searchCategory=all&text=${encodeURIComponent(q)}`],
  ['JioMart',q=>`https://www.jiomart.com/search/${encodeURIComponent(q)}`],
  ['Vijay Sales',q=>`https://www.vijaysales.com/search-listing?q=${encodeURIComponent(q)}`],
  ['Nykaa Fashion',q=>`https://www.nykaafashion.com/catalogsearch/result/?q=${encodeURIComponent(q)}`],
  /* V279: new stores (search pages) */
  ['Samsung Shop',q=>`https://www.samsung.com/in/search/?searchvalue=${encodeURIComponent(q)}`],
  ['Lenovo Store',q=>`https://www.lenovo.com/in/en/search?text=${encodeURIComponent(q)}`],
  ['HP Store',q=>`https://www.hp.com/in-en/shop/catalogsearch/result/?q=${encodeURIComponent(q)}`],
  ['Dell Store',q=>`https://www.dell.com/en-in/search/${encodeURIComponent(q)}`],
  ['boAt',q=>`https://www.boat-lifestyle.com/search?q=${encodeURIComponent(q)}`],
  ['Adidas',q=>`https://www.adidas.co.in/search?q=${encodeURIComponent(q)}`],
  ['Nike',q=>`https://www.nike.com/in/w?q=${encodeURIComponent(q)}`],
  ['Puma',q=>`https://in.puma.com/in/en/search?q=${encodeURIComponent(q)}`],
  ['Shopsy',q=>`https://www.shopsy.in/search?q=${encodeURIComponent(q)}`],
  ['Snapdeal',q=>`https://www.snapdeal.com/search?keyword=${encodeURIComponent(q)}`],
  ['Pepperfry',q=>`https://www.pepperfry.com/site_product/search?q=${encodeURIComponent(q)}`],
  ['IKEA',q=>`https://www.ikea.com/in/en/search/?q=${encodeURIComponent(q)}`],
  ['BigBasket',q=>`https://www.bigbasket.com/ps/?q=${encodeURIComponent(q)}`],
  ['Blinkit',q=>`https://blinkit.com/s/?q=${encodeURIComponent(q)}`],
  ['Zepto',q=>`https://www.zeptonow.com/search?query=${encodeURIComponent(q)}`],
  ['Swiggy Instamart',q=>`https://www.swiggy.com/instamart/search?query=${encodeURIComponent(q)}`],
  ['FirstCry',q=>`https://www.firstcry.com/search?q=${encodeURIComponent(q)}`],
  ['Decathlon',q=>`https://www.decathlon.in/search?query=${encodeURIComponent(q)}`],
  /* search addresses checked on the live stores (1 Nov 2026) */
  ['Poorvika',q=>{const k=encodeURIComponent(q).replace(/%20/g,'+');return `https://www.poorvika.com/${k}/s?q=${k}`;}],
  ['Sangeetha Mobiles',q=>`https://www.sangeetha.com/search-result/${encodeURIComponent(q)}`],
  ['OnePlus Store',q=>`https://www.oneplus.in/search?keyword=${encodeURIComponent(q)}`],
  ['Xiaomi Store',q=>`https://www.mi.com/in/search/?keyword=${encodeURIComponent(q)}`],
  ['Bewakoof',q=>`https://www.bewakoof.com/search?q=${encodeURIComponent(q)}`],
  ['Tira',q=>`https://www.tirabeauty.com/products?q=${encodeURIComponent(q)}`],
  ['PharmEasy',q=>`https://pharmeasy.in/search/all?name=${encodeURIComponent(q)}`],
  ['Apollo Pharmacy',q=>`https://www.apollopharmacy.in/search-medicines/${encodeURIComponent(q)}`],
  ['Lenskart',q=>`https://www.lenskart.com/search?q=${encodeURIComponent(q)}`]
  ];
  E.searchPage = (store, q) => { const n = String((store && store.name) || store || '').toLowerCase(), f = q && SEARCH_PAGES.find(([x]) => x.toLowerCase() === n); return f ? f[1](String(q)) : ''; };
  // stores without a price get a "Search" row: the stores that sell this kind of product (store rules in the PricePulse database, same as the live check)
  // kind unknown = only the all-product stores ("*"), never a one-kind shop (Adidas / Lenskart for a pressure cooker)
  E.searchRows = ({ sector, title, stores, here, q }) => !q ? [] : E.storesFor(sector, stores, here, title)
    .filter(s => String(sector || '').trim() || String(E.rule(s, 'sectors') || '*').split(/[,\s]+/).includes('*'))
    // the all-product stores first (Amazon, Flipkart...), then the shops of this kind
    .map((s, i) => ({ s, i, all: String(E.rule(s, 'sectors') || '*').split(/[,\s]+/).includes('*') })).sort((a, b) => b.all - a.all || a.i - b.i)
    .map(({ s }) => ({ slug: s.slug, name: s.name, url: E.searchPage(s, q) })).filter(r => r.url);

    /* ===== PRICE KIT (6 Dec 2026): ONE copy of the price-history maths for the site, the Admin and the extension.
     Check rounds -> lowest-price series -> Deal Score / real discount / "lowest in N days". Was copied in brand-logo-normalizer.js
     (ppKit) and in the extension's content.js; both now call E.kit. Same file in both folders (engine.js). */
  E.kit = (() => {
  const DAY = 864e5;
  /* history rows [{retailer,price,availability,checkedAt,source}] of ONE product -> check rounds (newest first) */
  function snapshots(list,autoSet){
    const rows=[...(list||[])].filter(r=>Number.isFinite(Date.parse(r.checkedAt||''))).sort((a,b)=>Date.parse(a.checkedAt)-Date.parse(b.checkedAt));
    if(!rows.length)return [];
    const clusters=[];let cluster=[],clusterStart=0,lastTime=0;
    for(const row of rows){
      const t=Date.parse(row.checkedAt);
      if(!cluster.length||(t-lastTime<=45*60*1000&&t-clusterStart<=60*60*1000)){if(!cluster.length)clusterStart=t;cluster.push(row);}
      else{clusters.push(cluster);cluster=[row];clusterStart=t;}
      lastTime=t;
    }
    if(cluster.length)clusters.push(cluster);
    return clusters.map(group=>{
      const latest={};for(const row of group)latest[row.retailer]=row;
      const comparable=Object.values(latest).filter(r=>r.availability==='in_stock'&&Number.isFinite(r.price)&&r.price>0);
      if(comparable.length<2)return null;
      const lowest=Math.min(...comparable.map(r=>r.price));
      const winners=comparable.filter(r=>r.price===lowest).map(r=>r.retailer);
      const prices={},checkedAt={};for(const row of comparable){prices[row.retailer]=row.price;checkedAt[row.retailer]=row.checkedAt;}
      const fullyAutomated=!!autoSet&&comparable.every(r=>autoSet.has(r.source));
      return {time:Math.max(...comparable.map(r=>Date.parse(r.checkedAt))),winners,prices,checkedAt,fullyAutomated};
    }).filter(Boolean).sort((a,b)=>b.time-a.time);
  }
  /* check rounds -> lowest price per round, oldest first */
  function lowest(snaps){
    return (snaps||[]).map(s=>{let price=Infinity,store='';for(const [k,v] of Object.entries(s.prices||{})){if(Number.isFinite(v)&&v<price){price=v;store=k;}}return {time:s.time,price,store};})
      .filter(s=>Number.isFinite(s.price)&&s.price>0).sort((a,b)=>a.time-b.time);
  }
  /* Deal Score + real / inflated discount from a lowest-price series */
  function deal(series,current,storeCount,sav){
    if(!Number.isFinite(current)||!series||series.length<3)return null;
    const now=Date.now();
    const last30=series.filter(s=>now-s.time<=30*DAY).map(s=>s.price);
    const pts=(last30.length>=2?last30:series.map(s=>s.price));
    const avg=pts.reduce((a,b)=>a+b,0)/pts.length;
    const all=[...series.map(s=>s.price),current];
    const min=Math.min(...all),max=Math.max(...all);
    const pos=max>min?(max-current)/(max-min):.6;
    const vsAvg=Math.max(0,Math.min(1,((avg-current)/avg)*5+.5));
    const storesF=storeCount>=3?1:storeCount===2?.8:.4;
    let score=Math.round(100*(.55*pos+.3*vsAvg+.15*storesF));
    if(current<=min&&max>min)score=Math.max(score,85);
    score=Math.max(5,Math.min(99,score));
    const label=score>=80?'Great time to buy':score>=60?'Good price':score>=40?'Fair, you can wait':'Wait for a drop';
    const tone=score>=60?'good':score>=40?'fair':'high';
    const realPct=Math.round(((avg-current)/avg)*1000)/10;
    const mrpPct=sav?.percent||0;
    let real;
    if(realPct>=2)real={tone:'good',short:'Real drop',text:`${realPct}% below its 30-day average`};
    else if(mrpPct>=30&&realPct<1)real={tone:'warn',short:'Inflated MRP',text:`${mrpPct}% "off" MRP, but this is its usual price`};
    else real={tone:'plain',short:'Usual price',text:'Close to its 30-day average'};
    return {score,label,tone,real,avg:Math.round(avg),min,max,cur:current,realPct,mrpPct,days:Math.max(1,Math.round((now-series[0].time)/DAY))};
  }
  /* "lowest verified price in N days" (series of 3+ points over 7+ days), else 0 */
  function lowDays(series,price){
    const s=(series||[]).filter(x=>x.time>=Date.now()-90*DAY);
    const span=s.length?Math.min(90,Math.max(1,Math.round((Date.now()-s[0].time)/DAY))):0;
    if(s.length<3||span<7)return 0;const ps=s.map(x=>x.price);
    return price<=Math.min(...ps)&&Math.max(...ps)>Math.min(...ps)?span:0;
  }

  /* Deal alert progress: hit = price at or below the target; near = within 5% above it (site tiles + extension Alerts tab) */
  function target(targetPrice, current){
    const tp=Number(targetPrice),c=Number(current);
    if(!Number.isFinite(c)||c<=0||!Number.isFinite(tp)||tp<=0)return {has:false,hit:false,near:false,gap:0,pct:0};
    if(c<=tp)return {has:true,hit:true,near:false,gap:tp-c,pct:100};
    const gap=c-tp;return {has:true,hit:false,near:gap/tp<=0.05,gap,pct:Math.max(4,Math.min(100,Math.round(tp/c*100)))};
  }
  /* one word for an alert's state, the same on the site and in the extension */
  function alertWord(status, prog){return status==='paused'?'Paused':(status==='triggered'||(prog&&prog.hit))?'Target reached':(prog&&prog.near)?'Near target':'Watching';}
  return { snapshots, lowest, deal, lowDays, target, alertWord };
  })();

  window.__ppEngine = E;
})();
