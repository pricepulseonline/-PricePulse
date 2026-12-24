/* PricePulse V276 - site polish (29 Oct 2026)
   P1  Header row 1: Logo | Search | Wishlist | Deal Alerts | (space) | Get Pro | Sign in
   P2  Menu row 2: Home · All Categories · Sales · Coupons · Gift Cards (Soon) · Price Check · (space) · Live Deals
       + Sales page (#/sales, #/sales/<id>) with the store's theme, + Gift Cards page (#/gift-cards; V292: real brand list from pp_gift_brands)
   P5  Search button opens the one search box as a panel on pages where the box is hidden
   Loaded after compare-v251.js. script.js is never changed. */
(function(){
'use strict';
const K=window.ppLinkKit||{};
const H=K.H||(s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));
const M=K.M||(n=>'₹'+Math.round(n).toLocaleString('en-IN'));
document.body.classList.add('pp-v276');

const SVG={
  search:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>',
  sale:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11V4h7l10 10-7 7z"/><path d="m14 7 3 3"/><circle cx="7.5" cy="7.5" r="1.2"/></svg>',
  coupon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M10 9.5h.01M14 14.5h.01M14.5 9l-5 6"/></svg>',
  gift:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M5 12v9h14v-9M7.5 8a2.5 2.5 0 1 1 4.5-1.5V8M16.5 8A2.5 2.5 0 1 0 12 6.5"/></svg>',
  chart:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19h16"/><path d="m5 15 4-4 3 3 6-7"/><path d="M15 7h3v3"/></svg>',
  close:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'
};

/* ---------------- P1: header row 1 ---------------- */
function header(){
  const act=document.querySelector('.site-header .header-actions');if(!act)return;
  if(!document.getElementById('ppSearchTop')){
    const b=document.createElement('button');
    b.type='button';b.id='ppSearchTop';b.className='header-link pp-search-link';
    b.setAttribute('aria-label','Search products or paste a store link');
    b.innerHTML=`<span class="pp-search-ic">${SVG.search}</span><span>Search</span>`;
    act.prepend(b);
  }
  const deal=document.getElementById('dealTop');
  if(deal){
    const lab=[...deal.children].find(n=>n.tagName==='SPAN'&&!n.classList.contains('deal-bell'));
    if(lab&&lab.textContent.trim()==='Deal')lab.textContent='Deal Alerts';
    deal.setAttribute('aria-label','Deal Alerts');
    if(!act.querySelector('.pp-hdr-space'))deal.insertAdjacentHTML('afterend','<span class="pp-hdr-space" aria-hidden="true"></span>');
  }
}

/* ---------------- P2: menu row 2 ---------------- */
const MENU=[['sales','Sales','#/sales',SVG.sale,''],['offers','Coupons','#/offers',SVG.coupon,''],['gift-cards','Gift Cards','#/gift-cards',SVG.gift,'Soon'],['find','Price Check','#/find',SVG.chart,'']];
function menu(){
  const nav=document.querySelector('.category-nav');if(!nav||nav.querySelector('.pp-mnav'))return;
  const allBtn=document.getElementById('allCategoriesBtn');
  const html=MENU.map(([k,t,h,ic,tag])=>`<a class="pp-mnav" href="${h}" data-ppf-top="${k}" data-pp-mnav="${k}"><span class="pp-mnav-ic">${ic}</span><span>${t}</span>${tag?`<em class="pp-soon">${tag}</em>`:''}</a>`).join('')+'<span class="pp-mnav-space" aria-hidden="true"></span>';
  (allBtn||nav.firstElementChild).insertAdjacentHTML('afterend',html);
  const dl=nav.querySelector('.deals-nav');
  if(dl){dl.innerHTML='<i class="pp-live-dot" aria-hidden="true"></i><span>Live Deals</span>';dl.setAttribute('aria-label','Live Deals');nav.appendChild(dl);}
  active();
}
function active(){
  const r=(location.hash.match(/^#\/([a-z-]+)/)||[])[1]||'';
  document.querySelectorAll('[data-pp-mnav]').forEach(a=>{const on=a.dataset.ppMnav===r;a.classList.toggle('is-on',on);a.toggleAttribute('aria-current',on);});
  const dl=document.querySelector('.category-nav .deals-nav');if(dl)dl.classList.toggle('is-on',r==='deals');
}
window.addEventListener('hashchange',active);

/* ---------------- P5: search panel ---------------- */
function boxVisible(){return !document.body.classList.contains('pp-box-off');}
function openSearch(){
  const b=document.body,inp=document.getElementById('searchInput');if(!inp)return;
  if(boxVisible()){
    const r=inp.getBoundingClientRect();
    if(r.top<0||r.bottom>innerHeight)inp.scrollIntoView({behavior:'smooth',block:'center'});
    setTimeout(()=>inp.focus(),120);return;
  }
  const hdr=document.querySelector('.site-header');
  b.style.setProperty('--pp-hdr-b',Math.max(0,Math.round(hdr?hdr.getBoundingClientRect().bottom:64))+'px');
  b.classList.add('pp-search-open');
  if(!document.querySelector('.pp-search-scrim'))b.insertAdjacentHTML('beforeend','<div class="pp-search-scrim" data-pp-search-x></div>');
  /* V277 (P20): only the bar - no title / help line; a small X inside the bar closes it */
  const form=document.getElementById('siteSearch');
  if(form&&!form.querySelector('.pp-ob-x'))form.insertAdjacentHTML('beforeend',`<button type="button" class="pp-ob-x" data-pp-search-x aria-label="Close search">${SVG.close}</button>`);
  setTimeout(()=>{inp.focus();inp.ppfPlace?.();},60);
}
function closeSearch(){
  document.body.classList.remove('pp-search-open');
  document.querySelectorAll('.pp-search-scrim').forEach(x=>x.remove());
}
document.addEventListener('click',e=>{
  if(e.target.closest&&e.target.closest('#ppSearchTop')){e.preventDefault();document.body.classList.contains('pp-search-open')?closeSearch():openSearch();return;}
  if(e.target.closest&&e.target.closest('[data-pp-search-x]')){closeSearch();return;}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('pp-search-open'))closeSearch();});
window.addEventListener('hashchange',closeSearch);
document.addEventListener('submit',e=>{if(e.target&&e.target.id==='siteSearch')setTimeout(closeSearch,50);},true);
/* the box can come back (page change) while the panel is open: close the panel then */
new MutationObserver(()=>{if(document.body.classList.contains('pp-search-open')&&boxVisible())closeSearch();}).observe(document.body,{attributes:true,attributeFilter:['class']});

/* ---------------- P2: Sales page ---------------- */
/* Store colours: Admin can set them per sale (theme colour + dark shade); these are the defaults. */
const STORE_THEME={amazon:['#F28A1E','#10211B'],flipkart:['#FFD23F','#1D3FA8'],myntra:['#E6256B','#6E1040'],nykaa:['#E80071','#5A0E33'],nykaafashion:['#E80071','#5A0E33'],
  ajio:['#148362','#10211B'],tatacliq:['#E5484D','#E5484D'],croma:['#18D49D','#10211B'],vijaysales:['#E5484D','#E5484D'],reliancedigital:['#E42529','#E5484D'],meesho:['#A45656','#421516'],jiomart:['#148362','#10211B'],shopsy:['#148362','#10211B']};
const norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
const okHex=c=>/^#[0-9a-f]{6}$/i.test(String(c||'').trim());
function themeOf(s){const d=STORE_THEME[norm(s.store)]||['#18D49D','#10211B'];return [okHex(s.theme_color)?s.theme_color:d[0],okHex(s.theme_dark)?s.theme_dark:d[1]];}
function ink(hex){const n=parseInt(hex.slice(1),16),r=n>>16,g=n>>8&255,b=n&255;return (0.299*r+0.587*g+0.114*b)>150?'#10211B':'#FFFFFF';}
const DAY=864e5;
function stateOf(s,now=Date.now()){const a=Date.parse(s.starts_at),b=Date.parse(s.ends_at);return b<now?'ended':a<=now?'live':'upcoming';}
function when(s){
  const now=Date.now(),a=Date.parse(s.starts_at),b=Date.parse(s.ends_at),st=stateOf(s,now);
  const left=t=>{const d=Math.floor(t/DAY),h=Math.floor(t%DAY/36e5);return d>0?`${d}d ${h}h`:`${Math.max(1,h)}h`;};
  const dt=t=>new Date(t).toLocaleDateString('en-IN',{day:'numeric',month:'short'});
  if(st==='live')return {st,chip:'Live now',line:`Ends in ${left(b-now)} · ${dt(b)}`};
  if(st==='upcoming'){const d=Math.ceil((a-now)/DAY);return {st,chip:d<=1?'Starts tomorrow':`Starts in ${d} days`,line:`${dt(a)} – ${dt(b)}`};}
  return {st,chip:'Ended',line:`Ended ${dt(b)}`};
}
let salesP=null,sales=[];
function loadSales(force){
  if(salesP&&!force)return salesP;
  salesP=(async()=>{
    try{
      if(typeof supabaseClient==='undefined'||!supabaseClient)return [];
      let r=await supabaseClient.rpc('pp_public_sales_v276');
      if(r.error){r=await supabaseClient.rpc('pp_public_sale_events');} /* before the V276 SQL is run: old list (no colours/links) */
      return r.error||!Array.isArray(r.data)?[]:r.data;
    }catch(_){return [];}
  })().then(l=>{sales=l.filter(s=>s&&s.id&&s.title&&s.starts_at&&s.ends_at);return sales;});
  return salesP;
}
const logo=s=>{const kit=window.ppOffersKit;return kit?kit.logo(s):`<b>${H(s)}</b>`;};
const label=s=>{const kit=window.ppOffersKit;return kit?kit.storeLabel(s):String(s||'');};
const crumbs=(items)=>`<nav class="ppx-crumbs" aria-label="Breadcrumb"><a href="#home" class="ppx-back" data-ppx-action="back">${K.ICON&&K.ICON.back||'‹'}Back</a>${items.map((t,i)=>i<items.length-1&&t[1]?`<span>/</span><a href="${t[1]}">${H(t[0])}</a>`:`<span>/</span><span class="is-current">${H(t[0])}</span>`).join('')}</nav>`;
function saleCard(s){
  const w=when(s),[c,d]=themeOf(s);
  return `<a class="pp-sale-card is-${w.st}" href="#/sales/${encodeURIComponent(s.id)}" style="--sale-c:${c};--sale-d:${d}">
    <span class="pp-sale-logo">${s.store?logo(s.store):''}</span>
    <span class="pp-sale-chip is-${w.st}">${w.st==='live'?'<i aria-hidden="true"></i>':''}${H(w.chip)}</span>
    <b class="pp-sale-t">${H(s.title)}</b>
    <small class="pp-sale-l">${H(w.line)}</small>
    ${s.note?`<small class="pp-sale-n">${H(s.note)}</small>`:''}
    <em class="pp-sale-go">${w.st==='ended'?'See what dropped':'Open sale'} <i aria-hidden="true">→</i></em>
  </a>`;
}
let saleStore='',saleTab='';
function salesListHTML(){
  const stores=[...new Set(sales.map(s=>s.store).filter(Boolean))];
  const l=sales.filter(s=>!saleStore||norm(s.store)===norm(saleStore));
  const now=Date.now();
  const live=l.filter(s=>stateOf(s,now)==='live'),up=l.filter(s=>stateOf(s,now)==='upcoming'),ended=l.filter(s=>stateOf(s,now)==='ended'&&now-Date.parse(s.ends_at)<30*DAY);
  const sec=(t,sub,list,k)=>list.length&&(!saleTab||saleTab===k)?`<section class="pp-sales-sec"><div class="ppf-cp-sh"><h2>${t} <i>${list.length}</i></h2><p>${sub}</p></div><div class="pp-sales-grid">${list.map(saleCard).join('')}</div></section>`:'';
  const chip=(v,t)=>`<button type="button" class="ppf-lchip${norm(saleStore)===norm(v)?' is-on':''}" data-pp-salestore="${H(v)}">${v?`<span class="ppf-lchip-i">${logo(v)}</span>`:''}<span>${H(t||label(v))}</span></button>`;
  return `<div class="ppx-product ppx-list-page container pp-sales-page">${crumbs([['Sales','']])}
    <div class="pp-head-unit">
      <header class="pp-bar pp-onebar"><h1>Big sales, verified prices</h1><div class="pp-ob-stats"><span><i class="pp-live-dot" aria-hidden="true"></i><b>${live.length}</b> live now</span><span><b>${up.length}</b> upcoming</span><span>Official dates from each store</span></div></header>
      <div class="pp-panel pp-sales-panel"><div class="pp-tabs" role="tablist" aria-label="Sale status">${[['','All',l.length],['live','Live now',live.length],['upcoming','Upcoming',up.length],['ended','Ended',ended.length]].map(([k,t,n])=>`<button type="button" role="tab" aria-selected="${saleTab===k}" class="pp-tab${saleTab===k?' is-on':''}" data-pp-saletab="${k}"${k&&!n?' disabled':''}>${k==='live'?'<i class="pp-live-dot" aria-hidden="true"></i>':''}${t} <em>${n}</em></button>`).join('')}</div>
        ${stores.length>1?`<div class="ppf-cp-row">${chip('','All stores')}${stores.map(x=>chip(x)).join('')}</div>`:''}</div>
    </div>
    ${sec('Live now','Running right now. Prices on PricePulse are checked by us, not copied from the sale banner.',live,'live')}
    ${sec('Upcoming','Dates announced by the store. We add the deals once the sale starts.',up,'upcoming')}
    ${sec('Recently ended','What the prices did during the sale.',ended,'ended')}
    ${!live.length&&!up.length&&!ended.length?`<div class="ppf-cp-empty"><b>No store sales right now</b><span>Big sales are added here as soon as the store announces the dates. Meanwhile, see today's <a href="#/deals">Live Deals</a>.</span></div>`:''}
    <p class="ppf-off-note">Sale names and dates belong to the stores. PricePulse is not part of the store; links to stores may earn us a commission at no cost to you.</p>
  </div>`;
}
/* products whose verified lowest price right now is on this store */
function saleProducts(store){
  const idx=(K.productIndex&&K.productIndex())||[];
  return idx.map(p=>{
    let b=null;try{b=K.bestPrice(p);}catch(_){return null;}
    const st=b&&b.state||{};const offers=(st.inStock||[]).filter(o=>Number.isFinite(o.price));
    const here=offers.find(o=>norm(o.name)===norm(store));if(!here||!Number.isFinite(b.price)||here.price>b.price)return null;
    let ser=[];try{ser=(K.lowestSeries&&K.lowestSeries(p.id))||[];}catch(_){}
    const pts=ser.filter(x=>Date.now()-x.time<=30*DAY).map(x=>x.price);
    const avg=pts.length?pts.reduce((a,c)=>a+c,0)/pts.length:here.price;
    return {p,price:here.price,below:avg>here.price?Math.round((avg-here.price)/avg*1000)/10:0,cat:String(p.category||'').toLowerCase()};
  }).filter(Boolean).sort((a,b)=>b.below-a.below||a.price-b.price);
}
let saleCat='';
function saleHTML(s){
  const w=when(s),[c,d]=themeOf(s),ci=ink(c);
  const kit=window.ppOffersKit;
  const items=s.store?saleProducts(s.store).filter(x=>w.st!=='live'||x.below>0):[]; /* "price drops" = below its own 30-day average */
  const cats=[...new Set(items.map(x=>x.cat).filter(Boolean))];
  const shown=items.filter(x=>!saleCat||x.cat===saleCat);
  const offers=kit&&s.store?kit.all().filter(o=>kit.sameStore(o.store,s.store)):[];
  const card=x=>typeof window.ppPremiumCardHTML==='function'?window.ppPremiumCardHTML(x.p):'';
  const catName=c=>(K.catLabel?K.catLabel(c):c);
  const link=s.link||'';
  return `<div class="ppx-product ppx-list-page container pp-sales-page pp-sale-one" style="--sale-c:${c};--sale-d:${d};--sale-ink:${ci}">${crumbs([['Sales','#/sales'],[s.title,'']])}
    <div class="pp-head-unit">
      <header class="pp-bar pp-sale-hero">
        <div class="pp-bar-copy">
          <span class="pp-sale-chip is-${w.st}">${w.st==='live'?'<i aria-hidden="true"></i>':''}${H(w.chip)}</span>
          <h1>${H(s.title)}${s.store?` <span class="pp-sale-on">on ${H(label(s.store))}</span>`:''}</h1>
          <p>${H(s.note||'Verified price drops, checked by PricePulse.')}</p>
          <small class="pp-sale-when">${H(w.line)}</small>
        </div>
        <div class="pp-sale-side">${/^https:\/\//i.test(s.banner_url||'')?`<img class="pp-sale-banner" src="${H(s.banner_url)}" alt="" loading="lazy">`:s.store?`<span class="pp-sale-logo is-big">${logo(s.store)}</span>`:''}${link&&w.st!=='ended'?`<a class="pp-sale-shop" href="${H(link)}" target="_blank" rel="sponsored noopener">Shop the sale <i aria-hidden="true">↗</i></a>`:''}</div>
      </header>
      <div class="pp-panel pp-sale-panel">${cats.length>1?`<div class="pp-sale-cats">${[['','All']].concat(cats.map(x=>[x,catName(x)])).map(([v,t])=>`<button type="button" class="pp-sale-cat${saleCat===v?' is-on':''}" data-pp-salecat="${H(v)}">${H(t)}</button>`).join('')}</div>`:`<span class="pp-panel-note">${shown.length} verified ${shown.length===1?'product':'products'}</span>`}
        <span class="pp-panel-acts">${offers.length?`<a class="pp-pbtn" href="#ppSaleOffers" data-pp-jump="ppSaleOffers">🏷 Coupons <em>${offers.length}</em></a>`:''}${link&&w.st!=='ended'?`<a class="pp-pbtn is-go" href="${H(link)}" target="_blank" rel="sponsored noopener">Shop the sale ↗</a>`:''}</span></div>
    </div>
    <section class="pp-sale-zone">
      <div class="pp-sale-zh"><h2>${w.st==='live'?'Top price drops from':w.st==='upcoming'?'Lowest verified prices on':'Lowest verified prices now on'} ${H(label(s.store||'this store'))}</h2><p>${shown.length?`${shown.length} ${shown.length===1?'product':'products'} with the lowest verified price on ${H(label(s.store))}`:'Verified prices only'}</p></div>
      ${shown.length?`<div class="pp-sale-grid">${shown.slice(0,24).map(card).join('')}</div>`:`<div class="pp-sale-empty"><b>No verified price drops from ${H(label(s.store||'this store'))} yet</b><span>We only show prices we have checked. More products are added every day.</span>${link&&w.st!=='ended'?`<a class="pp-sale-shop is-line" href="${H(link)}" target="_blank" rel="sponsored noopener">Open the sale on ${H(label(s.store))} <i aria-hidden="true">↗</i></a>`:''}</div>`}
    </section>
    ${offers.length?`<section class="ppf-cp-sec pp-sale-offers" id="ppSaleOffers"><div class="ppf-cp-sh"><h2><span aria-hidden="true">🏷</span>Coupons and bank offers on ${H(label(s.store))} <i>${offers.length}</i></h2><p>Stack them with the sale price at checkout.</p></div>${kit.scroller(offers.slice(0,14).map(kit.ticket).join(''))}</section>`:''}
    <p class="ppf-off-note">"${H(s.title)}" is the store's own sale. PricePulse is not part of it. Prices shown are verified by PricePulse; the store's checkout price is final.</p>
  </div>`;
}
async function renderSales(param){
  window.ppShowPage('sales','<div class="ppx-product ppx-list-page container"><p class="ppf-muted" style="padding:60px 0;text-align:center">Loading sales…</p></div>');
  await Promise.all([loadSales(),window.ppOffersKit?window.ppOffersKit.load():null]);
  if(!/^#\/sales/.test(location.hash))return;
  if(param){
    const s=sales.find(x=>String(x.id)===String(param));
    if(!s){window.ppShowPage('sales',`<div class="ppx-product ppx-list-page container">${crumbs([['Sales','#/sales'],['Not found','']])}<div class="ppf-cp-empty"><b>This sale is not listed any more</b><span><a href="#/sales">See all store sales</a></span></div></div>`);return;}
    window.ppShowPage('sales',saleHTML(s));document.title=`${s.title} | PricePulse`;
  }else{window.ppShowPage('sales',salesListHTML());document.title='Store sales | PricePulse';}
  window.ppOffersKit&&window.ppOffersKit.markScrollers();
  active();
}
document.addEventListener('click',e=>{
  const st=e.target.closest&&e.target.closest('[data-pp-salestore]');
  if(st){saleStore=st.dataset.ppSalestore;const y=scrollY;window.ppShowPage('sales',salesListHTML());scrollTo(0,y);return;}
  const tb=e.target.closest&&e.target.closest('[data-pp-saletab]');
  if(tb){saleTab=tb.dataset.ppSaletab;const y=scrollY;window.ppShowPage('sales',salesListHTML());scrollTo(0,y);return;}
  const jp=e.target.closest&&e.target.closest('[data-pp-jump]');
  if(jp){const t=document.getElementById(jp.dataset.ppJump);if(t){e.preventDefault();scrollTo({top:t.getBoundingClientRect().top+scrollY-(stickOff()+80),behavior:'smooth'});}return;}
  const ct=e.target.closest&&e.target.closest('[data-pp-salecat]');
  if(ct){saleCat=ct.dataset.ppSalecat;const id=decodeURIComponent((location.hash.split('/')[2]||''));const s=sales.find(x=>String(x.id)===id);if(s){const y=scrollY;window.ppShowPage('sales',saleHTML(s));scrollTo(0,y);window.ppOffersKit&&window.ppOffersKit.markScrollers();}return;}
});
window.addEventListener('hashchange',()=>{if(!/^#\/sales\//.test(location.hash))saleCat='';});

/* ---------------- P2: Gift Cards page ----------------
   V292 (20 Nov 2026): real brand list. Data ONLY from Supabase pp_gift_brands via RPC pp_gift_brands_public()
   (seeded from the Hubble catalogue, later kept fresh by the Hubble API sync). Buying is not live yet:
   every "Buy" is "Notify me" (same pp_notify_signup_v276 form as before). If the list cannot load, the old
   coming-soon page shows instead. */
const GC={list:null,loading:null,cat:'all',online:false,sort:'disc',q:'',shown:24,cur:null,amt:0,cats:false,keep:null,mode:'off',rates:{}};
const GC_STORES=['tata cliq','tata cliq luxury','ajio','nykaa','nykaa fashion','myntra','croma','flipkart','amazon shopping','vijay sales','reliance digital','jio mart'];
const GC_CATS=[['fashion','Fashion',['Fashion','Footware','Hand Bags','Accessories']],['food','Food',['Food']],['electronics','Electronics',['Electronics']],['travel','Travel & Hotels',['Travel And Transport','Hotels']],['grocery','Grocery',['Grocery','Quick Commerce']],['beauty','Beauty',['Beauty']],['ott','Movies & OTT',['Entertainment','OTT']],['jewellery','Jewellery & Watches',['Jewellery','Watches']],['gaming','Gaming',['Gaming']],['home','Home',['Home Decor','Furnishing']],['health','Health & fitness',['Pharmacy','Fitness']],['kids','Kids',['Kids']],['luxury','Luxury',['Luxury']],['subs','Memberships',[]]];
const GCA={fashion:'200,120,255',food:'255,140,60',electronics:'80,220,200',travel:'90,170,255',grocery:'120,220,110',beauty:'255,110,160',ott:'255,90,90',jewellery:'255,205,90',gaming:'150,130,255',home:'230,180,120',health:'90,220,170',kids:'255,180,80',luxury:'232,185,84',subs:'120,170,255'};
const gcPct=x=>{x=Number(x)||0;return (Math.round(x*100)/100).toString();};
const gcOnline=b=>b.redeem!=='OFFLINE';
const gcWhere=b=>b.redeem==='OFFLINE'?'In store':b.redeem==='ONLINE'?'Online':'Online + store';
const gcInCat=(b,k)=>{if(k==='all')return true;const c=GC_CATS.find(x=>x[0]===k);if(!c)return true;if(k==='subs')return b.product_type!=='Gift cards';return (b.categories||[]).some(x=>c[2].includes(x));};
const gcCanHover=()=>window.matchMedia&&matchMedia('(hover:hover) and (pointer:fine)').matches;
async function gcLoad(){
  if(GC.list)return GC.list;
  if(GC.loading)return GC.loading;
  GC.loading=(async()=>{
    for(let i=0;i<20&&!(typeof supabaseClient!=='undefined'&&supabaseClient);i++)await new Promise(r=>setTimeout(r,250));
    try{if(typeof supabaseClient!=='undefined'&&supabaseClient){
      /* V370: buying mode from Admin. sdk = partner checkout: the price and "% off" are the partner's (rates per brand) */
      const [r,m]=await Promise.all([supabaseClient.rpc('pp_gift_brands_public'),Promise.resolve(supabaseClient.rpc('pp_gift_mode')).catch(()=>({}))]);
      const md=m&&!m.error&&m.data||{};GC.mode=md.mode==='sdk'?'sdk':'off';GC.rates=md.rates||{};
      document.body.classList.toggle('pp-gc-live',GC.mode==='sdk');
      if(!r.error&&Array.isArray(r.data)&&r.data.length){GC.list=r.data.map(b=>Object.assign({},b,{user_disc:Math.max(0,GC.mode==='sdk'?Number(GC.rates[b.id])||0:Number(b.badge_disc)||0),sort_boost:Number(b.pinned)||0}));}}}catch(_){}
    GC.loading=null;return GC.list;
  })();
  return GC.loading;
}
function gcCard(b,cls,amt){
  return `<div class="ppg-cd ${cls||''}"><img src="${H(b.thumb_url||'')}" alt="" loading="lazy" decoding="async" onerror="this.closest('.ppg-cd').classList.add('is-noimg')"><span class="ppg-cd-nm">${H(b.name)}</span><i class="ppg-shine" aria-hidden="true"></i>${amt?`<b class="ppg-amt">${amt}</b>`:''}</div>`;
}
const gcBadge=d=>d>0?`<span class="ppg-bd${d>=7?' is-gold':''}">Up to <span class="ppg-bn">${gcPct(d)}</span>% OFF</span>`:'<span class="ppg-bd">Face value</span>';
const M2=n=>'₹'+Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const GCQ={};
const gcCatLabel=b=>{const cs=b.categories||[];const c=GC_CATS.find(x=>x[0]!=='subs'&&cs.some(y=>x[2].includes(y)));return c?c[1]:'';};
function gcTile(b,showCat){
  const cl=showCat?gcCatLabel(b):'';
  return `<button type="button" class="ppg-tile" data-ppg-open="${H(b.id)}" aria-label="${H(b.name)}${b.user_disc>0?`, up to ${gcPct(b.user_disc)}% off`:''}">
    <span class="ppg-cd ppg-tilt"><img src="${H(b.thumb_url||'')}" alt="" loading="lazy" decoding="async" onerror="this.closest('.ppg-cd').classList.add('is-noimg')"><span class="ppg-cd-nm">${H(b.name)}</span><i class="ppg-shine" aria-hidden="true"></i>${gcOnline(b)?'':'<span class="ppg-st">In store</span>'}${gcBadge(b.user_disc)}</span>
    <span class="ppg-inf"><span class="ppg-nm">${H(b.name)}${cl?`<small>${H(cl)}</small>`:''}</span><span class="ppg-go" aria-hidden="true">→</span></span></button>`;
}
function gcFiltered(){
  const q=GC.q.trim().toLowerCase();
  let a=GC.list.filter(b=>gcInCat(b,GC.cat)&&(!GC.online||gcOnline(b))&&(!q||b.name.toLowerCase().includes(q)||(b.categories||[]).join(' ').toLowerCase().includes(q)));
  a=a.slice().sort(GC.sort==='az'?(x,y)=>x.name.localeCompare(y.name):(x,y)=>(y.sort_boost-x.sort_boost)||(y.user_disc-x.user_disc)||x.name.localeCompare(y.name));
  return a;
}

const GC_PER=20;
GC.view='feat';GC.page=1;GC.exp=false;
const isStoreB=b=>GC_STORES.includes(b.name.toLowerCase().trim());
function gcViewList(){
  const q=GC.q.trim().toLowerCase(),v=q?'all':GC.view;let a=GC.list.slice();
  if(v==='stores')a=a.filter(isStoreB);
  else if(v==='top')a=a.filter(b=>b.product_type==='Gift cards'&&b.user_disc>0);
  else if(v!=='all'&&v!=='feat')a=a.filter(b=>gcInCat(b,v));
  if(q)a=a.filter(b=>b.name.toLowerCase().includes(q)||(b.categories||[]).join(' ').toLowerCase().includes(q));
  if(GC.online)a=a.filter(gcOnline);
  a.sort(GC.sort==='az'?(x,y)=>x.name.localeCompare(y.name):(x,y)=>(v==='top'||GC.sort==='disc'?0:0)||(y.user_disc-x.user_disc)||(y.sort_boost-x.sort_boost)||x.name.localeCompare(y.name));
  return a;
}
function gcFiltered(){return gcViewList();}
function gcViewTitle(){
  if(GC.q.trim())return 'Results for “'+H(GC.q.trim())+'”';
  const v=GC.view;if(v==='stores')return 'Stores you compare on PricePulse';if(v==='top')return 'Biggest discounts';if(v==='all')return 'All brands';
  const c=GC_CATS.find(x=>x[0]===v);return c?c[1]:'All brands';
}
function gcListHTML(){
  const a=gcViewList(),n=a.length,sh=GC.exp?a:a.slice(0,GC_PER);
  const more=n>GC_PER&&!GC.exp?`<button type="button" class="ppg-va" data-ppg-expand>See all</button>`:'';
  return `<section class="ppg-sec"><div class="ppg-h2"><div><h2>${gcViewTitle()}</h2></div>${more}</div>
  ${n?`<div class="ppg-row ppg-all">${sh.map(b=>gcTile(b,GC.view==='all'||!!GC.q.trim())).join('')}</div>${more?`<div class="ppg-more"><button type="button" class="ppg-morebtn" data-ppg-expand>See all ${n} gift cards <i aria-hidden="true">↓</i></button></div>`:''}`:`<div class="ppg-empty">No brands match. Try another name or clear the filters. <button type="button" data-ppg-clear>Clear filters</button></div>`}</section>`;
}
function gcFeatHTML(){
  const L=GC.list;
  const stores=L.filter(isStoreB).sort((x,y)=>y.user_disc-x.user_disc);
  const top=L.filter(b=>b.product_type==='Gift cards'&&gcOnline(b)&&!isStoreB(b)).sort((x,y)=>y.user_disc-x.user_disc).slice(0,10);
  const cats=GC_CATS.filter(c=>c[0]!=='subs').map(c=>{const bs=L.filter(b=>gcInCat(b,c[0])).sort((x,y)=>(gcOnline(y)-gcOnline(x))||(y.user_disc-x.user_disc));return {k:c[0],t:c[1],bs,max:bs.length?Math.max(...bs.map(b=>b.user_disc)):0};}).filter(c=>c.bs.length>=3).slice(0,8);
  const sec=(h,s,rows,more,lbl)=>rows.length?`<section class="ppg-sec"><div class="ppg-h2"><div><h2>${h}</h2><small>${s}</small></div>${more?`<button type="button" class="ppg-va" data-ppg-view="${more}">${lbl||'View all'}</button>`:''}</div><div class="ppg-row ppg-swipe">${rows.map(gcTile).join('')}</div></section>`:'';
  return `${cats.length?`<section class="ppg-sec"><div class="ppg-h2"><div><h2>Shop by category</h2><small>The most you can save in each category</small></div></div><div class="ppg-cats">${cats.map(c=>`<button type="button" class="ppg-cat" data-ppg-view="${c.k}" style="--ca:${GCA[c.k]||'232,185,84'}" data-ppg-logos="${H(JSON.stringify(c.bs.filter(b=>b.thumb_url).slice(0,12).map(b=>b.thumb_url)))}"><span class="ppg-cw" aria-hidden="true"><span class="ppg-cwi">${c.bs.filter(b=>b.thumb_url).slice(0,6).map(b=>`<span class="ppg-c6"><img src="${H(b.thumb_url)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'"></span>`).join('')}</span></span><span class="ppg-csh" aria-hidden="true"></span><span class="ppg-ctx"><b>${c.t}</b><span class="ppg-cn">${c.bs.length} brands</span><small>UP TO<em>${gcPct(c.max)}<i>% OFF</i></em></small></span><span class="ppg-cg" aria-hidden="true">→</span></button>`).join('')}</div></section>`:''}
  ${sec('Stores you compare on PricePulse','Use them on the stores we compare prices for',stores.slice(0,10),'stores','See all')}
  ${sec('Biggest discounts','The highest discounts right now',top,'top','See all')}`;
}
function gcMainHTML(){return (GC.view==='feat'&&!GC.q.trim())?gcFeatHTML():gcListHTML();}
const GC_ICO={fashion:'👗',electronics:'📱',food:'🍔',travel:'✈️',beauty:'💄',ott:'🎬',grocery:'🛒',jewellery:'💎',home:'🛋️',kids:'🧸',gaming:'🎮',health:'💪',luxury:'👑',subs:'🎟️'};
function gcCatBtn(){return `<button type="button" class="ppg-tab ppc-catb${GC.cats?' is-on':''}" data-ppg-cats aria-expanded="${!!GC.cats}"><i class="ppg-ti" aria-hidden="true">\uD83D\uDDC2\uFE0F</i><span>All categories</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>`;}
function gcSrchBtn(){return `<button type="button" class="ppg-sbtn ppc-sbtn" data-ppg-tosearch aria-label="Search gift card brands">${SVG.search}<span>Search</span></button>`;}
function gcToggleCats(){
  if(GC.cats){if(GC_CATS.some(c=>c[0]===GC.view)){GC.keep=GC.view;GC.view='feat';}GC.cats=false;}
  else{if(GC.keep){GC.view=GC.keep;GC.keep=null;}GC.cats=true;}
  GC.q='';document.querySelectorAll('[data-ppg-q]').forEach(i=>{i.value='';});GC.page=1;GC.exp=false;
  const b=document.getElementById('ppgBody');if(b)b.classList.toggle('is-cl',!GC.cats);
  const hk=document.querySelector('#ppgSide .ppg-side-k');if(hk)hk.innerHTML=gcCatBtn()+gcSrchBtn();
  gcRefreshAll();
}
function gcSideHTML(noHead){
  const L=GC.list,v=GC.q.trim()?'':GC.view;
  const cats=GC_CATS.filter(c=>L.some(b=>gcInCat(b,c[0])));
  return (noHead?'':`<div class="ppg-side-k">${gcCatBtn()}${gcSrchBtn()}</div>`)+`<div class="ppg-side-list" role="list">${cats.map(c=>`<button type="button" role="listitem" class="ppg-side-it${v===c[0]?' is-on':''}" data-ppg-view="${c[0]}" aria-pressed="${v===c[0]}"><span><i class="ppg-ic" aria-hidden="true">${GC_ICO[c[0]]||'🎁'}</i>${c[1]}</span><em>${L.filter(b=>gcInCat(b,c[0])).length}</em></button>`).join('')}<label class="ppg-sortbox"><span>Sort by</span><select data-ppg-sort aria-label="Sort brands"><option value="disc"${GC.sort==='disc'?' selected':''}>Highest discount</option><option value="az"${GC.sort==='az'?' selected':''}>A to Z</option></select></label></div>`;
}
function gcTabsHTML(){
  const v=GC.q.trim()?'':GC.view;
  const t=(k,l,i)=>`<button type="button" class="ppg-tab${v===k?' is-on':''}" data-ppg-view="${k}" aria-pressed="${v===k}"><i class="ppg-ti" aria-hidden="true">${i}</i><span>${l}</span></button>`;
  return `<div class="ppg-tabs-in">${gcCatBtn()}${gcSrchBtn()}${t('all','All brands','🎁')}${t('feat','Highlights','✨')}${t('stores','Stores you compare','🛍️')}${t('top','Biggest discounts','🔥')}</div><button type="button" class="ppg-side-tog${GC.online?' is-on':''}" data-ppg-online aria-pressed="${GC.online}"><span>Online only</span><i class="ppg-sw" aria-hidden="true"></i></button>`;
}
function gcPageHTML(){
  const L=GC.list,email=(typeof currentUser!=='undefined'&&currentUser&&currentUser.email)||'';
  const stores=L.filter(isStoreB).sort((x,y)=>y.user_disc-x.user_disc);
  const fan=(stores.length>=3?stores:L.slice().sort((x,y)=>y.user_disc-x.user_disc)).slice(0,3);
  const maxD=Math.max(0,...L.filter(b=>b.product_type==='Gift cards').map(b=>b.user_disc));
  return `<div class="ppx-product ppx-list-page container pp-gift-page ppg-page">${crumbs([['Gift Cards','']])}
  <section class="ppg-hero">
    <div class="ppg-hero-tx"><div class="ppg-eb">PRICEPULSE GIFT CARDS <em>Coming soon</em></div>
      <h1>Pay less at the stores<br>you <span>already shop.</span></h1>
      <p>Buy a store gift card below its value, then pay with it as usual. Stack coupons and bank offers on top.</p>
      <form class="ppg-sb" data-ppg-search role="search"><span aria-hidden="true">${SVG.search}</span><input type="search" placeholder="Search ${L.length}+ brands" aria-label="Search gift card brands" value="${H(GC.q)}" data-ppg-q><button type="submit">Search</button></form>
      <div class="ppg-tr"><span>Delivered by email</span><span>${L.length}+ brands</span><span>Online or in store</span></div></div>
    <div class="ppg-fan" aria-hidden="true">${fan.map((b,i)=>gcCard(b,'ppg-big ppg-f'+(i===0?2:i===1?1:3),i===0?'₹1,000':'')).join('')}${fan[0]?`<span class="ppg-flt">Up to ${gcPct(maxD)}% off</span>`:''}</div>
  </section>
  <div class="ppg-body${GC.cats?'':' is-cl'}" id="ppgBody"><aside class="ppg-side" id="ppgSide" aria-label="Categories">${gcSideHTML()}</aside><div class="ppg-right"><div class="ppg-tabs" id="ppgTabs">${gcTabsHTML()}</div><div class="ppg-main" id="ppgMain">${gcMainHTML()}</div></div></div>
  <section class="ppg-stack"><div><h3>Stack the savings on one order</h3><p>Pay with a discounted gift card, then add a coupon and a bank offer if the store allows.</p></div><div class="ppg-steps"><span class="is-g">🎁 Gift card</span><i>+</i><a href="#/offers">🏷️ Coupon</a><i>+</i><a href="#/offers">💳 Bank offer</a></div></section>
  <section class="ppg-notify"><div><h3>Buying opens soon</h3><p>Get one email when you can buy gift cards on PricePulse. No spam, and you can ask us to remove it any time.</p></div>
    <form class="pp-notify" id="ppGiftNotify" novalidate><label for="ppGiftEmail" class="ppg-vh">Email</label><div class="pp-notify-row"><input id="ppGiftEmail" type="email" autocomplete="email" placeholder="name@example.com" value="${H(email)}"><button type="submit" class="ppx-btn ppx-btn-primary">Notify me</button></div><p class="pp-notify-msg" id="ppGiftMsg" role="status"></p></form></section>
  <p class="ppf-off-note">Discounts shown are the most you can get and can change. Gift cards are issued by the brand through our partner.</p>
  </div>`;
}
function gcRefreshAll(keepScroll){
  const m=document.getElementById('ppgMain');if(!m||!GC.list)return;
  m.innerHTML=gcMainHTML();
  const sd=document.getElementById('ppgSide');if(sd){const sl=sd.querySelector('.ppg-side-list'),x=sl?sl.scrollLeft:0;const hk=sd.querySelector('.ppg-side-k');if(hk){Array.from(sd.children).forEach(c=>{if(c!==hk)c.remove();});hk.insertAdjacentHTML('afterend',gcSideHTML(true));const si=hk.querySelector('input');if(si&&document.activeElement!==si)si.value=GC.q;}else sd.innerHTML=gcSideHTML();const n2=sd.querySelector('.ppg-side-list');if(n2)n2.scrollLeft=x;}
  const tb=document.getElementById('ppgTabs');if(tb){const ti=tb.querySelector('.ppg-tabs-in'),x2=ti?ti.scrollLeft:0;tb.innerHTML=gcTabsHTML();const t2=tb.querySelector('.ppg-tabs-in');if(t2)t2.scrollLeft=x2;}
  gcTiltBind(m);
}
function gcToBodyTop(){const a=document.getElementById('ppgBody');if(a){const y=a.getBoundingClientRect().top+scrollY-(stickOff()+12);if(scrollY>y||true)scrollTo({top:y,behavior:'smooth'});}}
function gcTiltBind(root){
  if(!gcCanHover())return;
  (root||document).querySelectorAll('.ppg-tilt:not([data-tb])').forEach(c=>{c.dataset.tb=1;
    c.addEventListener('mousemove',e=>{const r=c.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;c.style.transform=`rotateY(${(x*14).toFixed(1)}deg) rotateX(${(-y*14).toFixed(1)}deg) translateY(-5px) scale(1.03)`;});
    c.addEventListener('mouseleave',()=>{c.style.transform='';});});
  const hero=document.querySelector('.ppg-hero'),fan=document.querySelector('.ppg-fan');
  if(hero&&fan&&!hero.dataset.tb){hero.dataset.tb=1;hero.addEventListener('mousemove',e=>{const r=hero.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;fan.style.transform=`rotateY(${(x*8).toFixed(1)}deg) rotateX(${(-y*8).toFixed(1)}deg)`;});hero.addEventListener('mouseleave',()=>{fan.style.transform='';});}
}
/* 3 Dec 2026 (user): amount boxes = low amounts first, high amounts after, the LAST one is the brand's own max (a ₹50,000 brand no longer
   stops at ₹10,000). Any-amount brands: 3 low + about a quarter, a half and the full max. Fixed-amount brands with more than 6 amounts:
   the 3 lowest + the 3 highest. */
const GC_NICE=[10,20,50,100,200,250,500,1000,2000,2500,5000,10000,15000,20000,25000,30000,40000,50000,75000,100000,150000,200000,250000,500000];
function gcAmounts(b){
  const al=gcAllowed(b);
  if(al)return al.length<=6?al:[...al.slice(0,3),...al.slice(-3)];
  const mn=Number(b.min_value)||1,mx=Number(b.max_value)||0;
  if(!(mx>0)||mx>=1e9)return [500,1000,2000,2500,5000,10000].filter(v=>v>=mn);
  const nice=GC_NICE.filter(v=>v>=mn&&v<=mx),le=x=>{const c=nice.filter(v=>v<=x);return c.length?c[c.length-1]:0;};
  const hi=[...new Set([le(mx/4),le(mx/2),mx].filter(v=>v>=mn))],below=nice.filter(v=>v<hi[0]);
  const lo=[500,1000,2000].filter(v=>below.includes(v));
  for(let i=below.length-1;i>=0&&lo.length<3;i--)if(!lo.includes(below[i]))lo.push(below[i]);
  return [...new Set([...lo,...hi])].sort((x,y)=>x-y);
}
/* 2 Dec: amount box on every brand. Fixed-amount brands accept only the amounts the brand sells (null = any amount in range). */
function gcAllowed(b){if(!b||b.denom_type==='FLEXIBLE')return null;const a=[...new Set((b.denoms||[]).map(Number).filter(v=>v>0))].sort((x,y)=>x-y);return a.length?a:null;}
function gcOwnHint(b){const al=gcAllowed(b);if(!al)return `Any amount from ${M(Number(b.min_value)||1)} to ${M(Number(b.max_value)||0)}`;
  return al.length===1?`This card comes in ${M(al[0])} only`:'Available: '+al.slice(0,12).map(v=>M(v)).join(', ')+(al.length>12?'…':'');}
/* why an amount is not allowed for this brand ('' = allowed). One text for the brand page box and the Saving stack box. */
function gcOwnErr(b,v){if(gcAmtOk(b,v))return '';const al=gcAllowed(b);
  return al?(al.length===1?`This card comes in ${M(al[0])} only`:'Choose one of: '+al.slice(0,12).map(x=>M(x)).join(', ')+(al.length>12?'…':'')):`Enter an amount between ${M(Number(b.min_value)||1)} and ${M(Number(b.max_value)||1e9)}`;}
/* wallet: not open yet (GC_WAL_LIVE false = the row is locked, "Coming soon"). ONE on / off state (GC.wal) and ONE row for the brand page
   and the Saving stack, so a switch turned on in the stack is already on when the brand page opens ("&wal=1" does the same for a link
   from outside, e.g. the extension). */
const GC_WAL_LIVE=false;
function gcWalRow(){const on=GC_WAL_LIVE&&!!GC.wal;
  return `<div class="ppg-wal${GC_WAL_LIVE?'':' is-soon'}${on?' is-on':''}"${GC_WAL_LIVE?` role="switch" tabindex="0" aria-checked="${on}" data-ppg-wal`:''}><span class="ppg-wal-ic">₹</span><div><b>Use wallet balance</b>${GC_WAL_LIVE?'':'<small>Coming soon</small>'}</div><i class="ppg-wal-sw" aria-hidden="true"></i></div>`;}
function gcAmtOk(b,v){const al=gcAllowed(b);v=Number(v);return al?al.includes(v):v>=(Number(b.min_value)||1)&&v<=(Number(b.max_value)||1e9);}
function gcOwnMin(b){const al=gcAllowed(b);return al?al[0]:(Number(b.min_value)||1);}
/* V314: each brand has its own page (#/gift-cards/<id>). The old popup is gone: same card, amounts and checkout, plus
   key facts, a "Stack the savings" calculator, tabs, products we track on that store and similar brands. */
const gcStoreName=b=>String(b.name||'').replace(/\s+shopping$/i,'').trim();
const gcCatOf=b=>{const cs=b.categories||[];return GC_CATS.find(x=>x[0]!=='subs'&&cs.some(y=>x[2].includes(y)))||null;};
function gcHow(b){
  return b.how_to_use?String(b.how_to_use).split(/\n+/).map(s=>s.replace(/^\s*[\d.)•-]+\s*/,'').trim()).filter(Boolean).slice(0,6)
    :(gcOnline(b)?['Add items to your cart on the store','At payment, pick Gift card and enter the code','Add a coupon or bank offer if the store allows']:['Visit the brand\'s store','Show the gift card code at billing','Ask the store about other offers you can add']);
}
function gcTracked(b){
  const ok=window.ppOffersKit&&window.ppOffersKit.sameStore;
  if(!isStoreB(b)||!ok||!K.productIndex||!K.bestPrice)return [];
  const sn=gcStoreName(b),seen=new Set(),out=[];
  for(const p of K.productIndex()){
    if(seen.has(p.id))continue;seen.add(p.id);
    let st;try{st=K.bestPrice(p).state||{};}catch(_){continue;}
    const o=(st.offers||[]).find(x=>Number(x.price)>0&&x.availability==='in_stock'&&ok(x.name,sn));
    if(o)out.push({id:p.id,name:p.name,price:Number(o.price),photo:K.photoOf?K.photoOf(p):''});
  }
  return out.sort((x,y)=>y.price-x.price).slice(0,4);
}
function gcTrackedHTML(b){
  const L=gcTracked(b);if(!L.length)return '';
  const d=b.user_disc;
  return `<section class="ppg-sec ppg-bp-sec"><div class="ppg-h2"><div><h2>Products we track on ${H(gcStoreName(b))}</h2><small>Today's price on ${H(gcStoreName(b))}${d>0?', and what this gift card takes off':''}</small></div></div>
  <div class="ppg-bp-prods">${L.map(p=>`<a class="ppg-bp-pr" href="#/product/${encodeURIComponent(p.id)}"><span class="ppg-bp-pi">${p.photo?`<img src="${H(p.photo)}" alt="" loading="lazy">`:''}</span><span class="ppg-bp-pn">${H(p.name)}</span><b>${M(p.price)}</b>${d>0?`<small>Save ${M(p.price*d/100)} more with this gift card</small>`:''}</a>`).join('')}</div></section>`;
}
function gcBrandHTML(b){
  const am=gcAmounts(b),cat=gcCatOf(b),flex=b.denom_type==='FLEXIBLE',sn=gcStoreName(b),email=(typeof currentUser!=='undefined'&&currentUser&&currentUser.email)||'';
  const facts=[['🛍️',gcWhere(b)],['📅',b.expiry_months?'Valid '+b.expiry_months+' months':'Validity in terms'],['✉️','Delivered by email'],['💳',flex?'Any amount '+M(b.min_value)+' to '+M(b.max_value):'Fixed amounts']];
  const terms=b.terms?`<div class="ppg-bp-tx">${H(b.terms).replace(/\n/g,'<br>')}</div>`:'<div class="ppg-bp-tx">Full terms are shown before you pay.</div>';
  const faq=[['Where do I get the gift card?','By email, right after you pay.'],['Can I get a refund?','Gift cards cannot be refunded once delivered.'],['Can I add a coupon or bank offer?',`Yes, if ${H(sn)} allows it at checkout. See the Terms tab for limits.`],['Can I buy it now?','Not yet. Buying opens soon. Leave your email below to get one email when it opens.']];
  const tabs=[['how','How to use',`<ol class="ppg-how">${gcHow(b).map(s=>`<li>${H(s)}</li>`).join('')}</ol>`],['terms','Terms',terms],['faq','FAQ',`<dl class="ppg-bp-faq">${faq.map(f=>`<dt>${f[0]}</dt><dd>${f[1]}</dd>`).join('')}</dl>`]];
  const sim=cat?GC.list.filter(x=>x.id!==b.id&&gcInCat(x,cat[0])).sort((x,y)=>(gcOnline(y)-gcOnline(x))||(y.user_disc-x.user_disc)||x.name.localeCompare(y.name)).slice(0,6):[];
  const bd=b.user_disc>0?`<div class="ppg-bh-bd"><small>UP TO</small><b>${gcPct(b.user_disc)}%<i>OFF</i></b></div>`:'<div class="ppg-bh-bd is-fv"><b>Face value</b></div>';
  return `<div class="ppx-product ppx-list-page container pp-gift-page ppg-page ppg-bp"><div class="ppg-bp-top">${crumbs([['Gift Cards','#/gift-cards'],[b.name+' gift card','']])}<button type="button" class="ppg-bp-shr" data-ppg-share><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg><span>Share</span></button></div>
  <section class="ppg-bh"><div class="ppg-bh-tx"><div class="ppg-eb">GIFT CARD${cat?' · '+H(cat[1]).toUpperCase():''} <em>Coming soon</em></div><h1>${H(b.name)} gift card</h1><p>Buy it below its value, then pay with it ${b.redeem==='OFFLINE'?'at '+H(sn)+' stores':'on '+H(sn)} as usual.</p></div>${bd}</section>
  <div class="ppg-bp-body">
    <div class="ppg-bp-l">
      <div class="ppg-bp-stage"><div class="ppg-bp-art"><div class="ppg-cd ppg-pc ppg-tilt" id="ppgPc"><img src="${H(b.thumb_url||'')}" alt="${H(b.name)} gift card" onerror="this.closest('.ppg-cd').classList.add('is-noimg')"><span class="ppg-cd-nm">${H(b.name)}</span><i class="ppg-shine" aria-hidden="true"></i><b class="ppg-amt" id="ppgAmt">${GC.amt?M(GC.amt):''}</b></div></div>
      <div class="ppg-bp-deal" aria-live="polite"><div class="ppg-bp-dk">YOUR DEAL</div>
        <div class="ppg-bp-dl is-big"><span>You pay</span><b data-ppg-d="pay">…</b></div>
        <div class="ppg-bp-dl"><span>You get to spend</span><b data-ppg-d="val">${GC.amt?M(GC.amt):'…'}</b></div>
        <div class="ppg-bp-dl is-g"><span>Saved now</span><b data-ppg-d="save">…</b></div>
        <ol class="ppg-bp-steps"><li>Pay on PricePulse</li><li>Get the code by email</li><li>Pay with it ${b.redeem==='OFFLINE'?'at '+H(sn):'on '+H(sn)}</li></ol></div></div>
      <ul class="ppg-bp-facts">${facts.map(f=>`<li><i aria-hidden="true">${f[0]}</i>${H(f[1])}</li>`).join('')}</ul>
    </div>
    <aside class="ppg-bp-r" aria-label="Checkout"><div class="ppg-bp-buy">${am.length||flex?`<div class="ppg-ord"><div class="ppg-k">YOUR ORDER</div>
      <div class="ppg-ord-in"><span>₹</span><input id="ppgOwn" type="text" aria-label="Gift card amount" inputmode="numeric" autocomplete="off" placeholder="${gcOwnMin(b).toLocaleString('en-IN')}" value="${GC.amt?Number(GC.amt).toLocaleString('en-IN'):''}" data-ppg-own></div><div class="ppg-mm" id="ppgOwnMsg">${H(gcOwnHint(b))}</div>
      <div class="ppg-dn" role="radiogroup" aria-label="Gift card amount">${am.map(v=>`<button type="button" role="radio" aria-checked="${v===GC.amt}" class="${v===GC.amt?'is-on':''}" data-ppg-amt="${v}"><span>${M(v)}</span><small data-ppg-cs="${v}"></small></button>`).join('')}</div></div>`:''}<div id="ppgQ" class="ppg-q" aria-live="polite"></div>
      <ul class="ppg-bp-tr"><li>Delivered by email</li><li>No refund once delivered</li></ul></div></aside>
    <div class="ppg-bp-m">
      <section class="ppg-bp-stk"><div class="ppg-bp-sh"><h3>Stack the savings</h3></div><label class="ppg-bp-ol"><span>Your order on ${H(sn)}</span> <span class="ppg-bp-in"><span>₹</span><input type="number" inputmode="numeric" min="1" value="3000" aria-label="Your order amount" data-ppg-ord></span></label><div id="ppgStk" aria-live="polite"></div></section>
      <section class="ppg-bp-tabs"><div class="ppg-bp-tl" role="tablist">${tabs.map((t,i)=>`<button type="button" role="tab" id="ppgT-${t[0]}" aria-controls="ppgP-${t[0]}" aria-selected="${i===0}" class="${i===0?'is-on':''}" data-ppg-tab="${t[0]}">${t[1]}</button>`).join('')}</div>${tabs.map((t,i)=>`<div class="ppg-bp-tp" role="tabpanel" id="ppgP-${t[0]}" aria-labelledby="ppgT-${t[0]}"${i?' hidden':''}>${t[2]}</div>`).join('')}</section>
    </div>
  </div>
  ${gcTrackedHTML(b)}
  ${sim.length?`<section class="ppg-sec ppg-bp-sec"><div class="ppg-h2"><div><h2>Similar brands</h2><small>More ${H(cat[1])} gift cards</small></div><button type="button" class="ppg-va" data-ppg-catgo="${cat[0]}">See all</button></div><div class="ppg-row ppg-swipe">${sim.map(x=>gcTile(x,true)).join('')}</div></section>`:''}
  <section class="ppg-notify"><div><h3>Buying opens soon</h3><p>Get one email when you can buy gift cards on PricePulse. No spam, and you can ask us to remove it any time.</p></div>
    <form class="pp-notify" id="ppGiftNotify" novalidate><label for="ppGiftEmail" class="ppg-vh">Email</label><div class="pp-notify-row"><input id="ppGiftEmail" type="email" autocomplete="email" placeholder="name@example.com" value="${H(email)}"><button type="submit" class="ppx-btn ppx-btn-primary">Notify me</button></div><p class="pp-notify-msg" id="ppGiftMsg" role="status"></p></form></section>
  <p class="ppf-off-note">Discounts shown are the most you can get and can change. Gift cards are issued by the brand through our partner.</p>
  <div class="ppg-bp-bar" id="ppgBar" aria-hidden="true"><span><small>You pay</small><b data-ppg-d="pay">…</b></span><button type="button" data-ppg-tobuy tabindex="-1">Buy now <em>Opens soon</em></button></div>
  </div>`;
}
/* V315: "Your deal" panel + phone bar follow the chosen amount and payment method */
function gcDealDraw(q,sel){
  const F=q?Number(q.amount):GC.amt,p=sel?Number(sel.pay):null;
  document.querySelectorAll('[data-ppg-d]').forEach(e=>{const k=e.dataset.ppgD;
    e.textContent=k==='val'?M(F):p==null?'—':k==='pay'?M2(p):(F-p>0?M2(F-p):'₹0');});
}
/* V315: each amount chip shows what you save on it (best method, from pp_gift_quote) */
async function gcChipSaves(b){
  const am=gcAmounts(b);
  await Promise.all(am.map(async v=>{
    const key=b.id+'|'+v;let q=GCQ[key];
    if(GC.mode==='sdk')q=gcSdkQ(b,v);/* V465: same partner % as Price details (the DB quote is for our own-API mode) */
    else if(!q){try{const r=await supabaseClient.rpc('pp_gift_quote',{p_brand:b.id,p_amount:v});q=r&&!r.error&&r.data&&r.data.ok?r.data:null;}catch(_){q=null;}if(q)GCQ[key]=q;}
    if(GC.cur!==b||!q||!q.methods)return;
    const ok=q.methods.filter(m=>m.available);if(!ok.length)return;
    const sv=Math.floor(v-Math.min(...ok.map(m=>Number(m.pay))));
    const el=document.querySelector(`[data-ppg-cs="${v}"]`);if(el&&sv>0)el.textContent='Save '+M(sv);
  }));
}
let gcBarIO=null;
function gcBarBind(){
  const bar=document.getElementById('ppgBar'),buy=document.querySelector('.ppg-bp-buy'),nf=document.getElementById('ppGiftNotify');if(!bar||!buy)return;
  const vis=new Set();if(gcBarIO)gcBarIO.disconnect();
  const place=()=>{const n=document.getElementById('ppBottomNav');const h=n&&getComputedStyle(n).display!=='none'?n.getBoundingClientRect().height:0;bar.style.bottom=(h+10)+'px';};
  gcBarIO=new IntersectionObserver(es=>{es.forEach(e=>{e.isIntersecting?vis.add(e.target):vis.delete(e.target);});place();bar.classList.toggle('is-on',!vis.size&&scrollY>200);},{threshold:0});
  gcBarIO.observe(buy);if(nf)gcBarIO.observe(nf);
  const onS=()=>{if(!document.body.contains(bar)){removeEventListener('scroll',onS);return;}bar.classList.toggle('is-on',!vis.size&&scrollY>200);};
  addEventListener('scroll',onS,{passive:true});place();
}
function gcShare(b){
  const url=location.href.split('#')[0]+'#/gift-cards/'+encodeURIComponent(b.id);
  const text=`${b.name} gift card${b.user_disc>0?`, up to ${gcPct(b.user_disc)}% off`:''} on PricePulse`;
  if(navigator.share){navigator.share({title:text,text,url}).catch(()=>{});return;}
  window.open('https://wa.me/?text='+encodeURIComponent(text+' '+url),'_blank','noopener');
}
function gcStackDraw(){
  const box=document.getElementById('ppgStk'),b=GC.cur;if(!box||!b)return;
  const inp=document.querySelector('[data-ppg-ord]'),v=Math.round(Number(inp&&inp.value)||0);
  if(!(v>0)){box.innerHTML='<p class="ppg-bp-err">Enter your order amount.</p>';return;}
  const sn=gcStoreName(b),g=b.user_disc>0?Math.floor(v*b.user_disc/100):0;
  const OK=window.ppOffersKit,net=isStoreB(b)&&OK&&OK.netAt?OK.netAt({},sn,v):null,o=net?Math.max(0,Math.round(net.save)):0;
  const row=(l,x,cls)=>`<div class="${cls||''}"><span>${l}</span><b>${x}</b></div>`;
  box.innerHTML=`<div class="ppg-bp-sr">${row(`Gift card${b.user_disc>0?` (up to ${gcPct(b.user_disc)}%)`:''}`,g?M(g):'₹0')}
    ${isStoreB(b)?row(`Coupons and bank offers on ${H(sn)}`,net?(o?M(o):'None right now'):'Loading…'):''}
    ${row('Total you save',M(g+o),'is-tot')}</div>
    <p class="ppg-bp-sn">${isStoreB(b)?'Estimate. Offer limits and terms of the store apply.':`Add a coupon or bank offer at checkout if ${H(sn)} allows it. <a href="#/offers">See coupons</a>`}</p>`;
}
let gcOwnT=0;
function gcOwn(inp){
  const b=GC.cur,msg=document.getElementById('ppgOwnMsg');if(!b||!msg)return;
  const raw=String(inp.value).replace(/[^\d]/g,''),v=Number(raw),ok=gcOwnHint(b);
  const buy=on=>{const x=document.querySelector('[data-ppg-buy]');if(x)x.disabled=!on;};
  if(raw&&inp.value!==v.toLocaleString('en-IN')){inp.value=v.toLocaleString('en-IN');}
  clearTimeout(gcOwnT);
  if(!raw){msg.textContent=ok;msg.classList.remove('is-err');buy(true);return;}
  const er=gcOwnErr(b,v);if(er){msg.textContent=er;msg.classList.add('is-err');buy(false);return;}
  msg.textContent=ok;msg.classList.remove('is-err');buy(true);
  gcOwnT=setTimeout(()=>gcSetAmt(v),350);
}
function gcSetAmt(v){
  GC.amt=v;document.querySelectorAll('[data-ppg-amt]').forEach(b=>{const on=+b.dataset.ppgAmt===v;b.classList.toggle('is-on',on);b.setAttribute('aria-checked',on);});
  const a=document.getElementById('ppgAmt'),pc=document.getElementById('ppgPc');
  document.querySelectorAll('[data-ppg-d="val"]').forEach(e=>{e.textContent=M(v);});if(a){a.classList.add('is-sw');setTimeout(()=>{a.textContent=M(v);a.classList.remove('is-sw');},170);}
  if(pc){pc.classList.remove('is-flash');void pc.offsetWidth;pc.classList.add('is-flash');}
  gcQuote();
}
/* V370: partner checkout price = card value minus the partner's discount. One "method": the partner page lets the shopper pick UPI / card. */
const gcSdkQ=(b,amt)=>{const d=Math.max(0,Number(GC.rates[b.id])||0),F=Number(amt)||0;return {ok:true,sdk:true,amount:F,methods:[{method:'sdk',label:'UPI or card',pay:Math.round(F*(1-d/100)*100)/100,available:true}]};};
/* V292: Save8-style checkout. Prices come from pp_gift_quote (vendor fee + gateway fee + GST + our profit worked out in the database). */
async function gcQuote(){
  const box=document.getElementById('ppgQ'),b=GC.cur,amt=GC.amt;if(!box||!b||!amt)return;
  if(GC.mode==='sdk'){gcQuoteDraw(gcSdkQ(b,amt));return;}
  const key=b.id+'|'+amt;let q=GCQ[key];
  if(!q){box.innerHTML='<div class="ppg-q-load">Working out your price…</div>';
    try{const r=await supabaseClient.rpc('pp_gift_quote',{p_brand:b.id,p_amount:amt});q=r&&!r.error&&r.data&&r.data.ok?r.data:null;}catch(_){q=null;}
    if(q)GCQ[key]=q;
    if(!GC.cur||GC.cur.id!==b.id||GC.amt!==amt)return;}
  if(!q||!q.methods||!q.methods.length){box.innerHTML='<div class="ppg-q-load">Prices for this amount will show here soon.</div>';gcDealDraw(null,null);return;}
  gcQuoteDraw(q);
}
function gcQuoteDraw(q){
  const box=document.getElementById('ppgQ');if(!box)return;
  const ok=q.methods.filter(m=>m.available);
  if(!ok.length){box.innerHTML='<div class="ppg-q-load">This amount is not available right now.</div>';gcDealDraw(q,null);return;}
  const best=ok.reduce((a,m)=>Number(m.pay)<Number(a.pay)?m:a,ok[0]);
  if(!ok.some(m=>m.method===GC.pm))GC.pm=best.method;
  const sel=ok.find(m=>m.method===GC.pm)||best,F=Number(q.amount),bp=Number(best.pay),sp=Number(sel.pay),fee=Math.round((sp-bp)*100)/100,save=Math.round((F-sp)*100)/100,disc=Math.round((F-bp)*100)/100;
  const pct=x=>(Math.round(x/F*1000)/10).toString();gcDealDraw(q,sel);
  if(q.sdk){box.innerHTML=`${gcWalRow()}<div class="ppg-k">PRICE DETAILS</div><div class="ppg-sum">
      <div><span>Gift card value</span><b>${M(F)}</b></div>
      <div><span>Gift card discount${disc>0?` <em>${pct(disc)}% off</em>`:''}</span><b class="is-g">${disc>0?'− '+M2(disc):'₹0'}</b></div>
      <div class="is-tot"><span>You pay</span><b>${M2(sp)}</b></div>
      <p class="${save>0?'is-g':''}">${save>0?`Net saving ${M2(save)} (${pct(save)}%).`:'You pay the card value.'}</p></div>
    <button type="button" class="ppg-pay" data-ppg-buy>Buy for ${M2(sp)} <span aria-hidden="true">→</span></button>
    <div class="ppg-pay-note">Sign in needed. Your gift card code comes by email and stays in My orders.</div>`;return;}
  box.innerHTML=`<div class="ppg-k">PRICE DETAILS</div><div class="ppg-sum">
      <div><span>Gift card value</span><b>${M(F)}</b></div>
      <div><span>Gift card discount${disc>0?` <em>${pct(disc)}% off</em>`:''}</span><b class="is-g">${disc>0?'− '+M2(disc):'₹0'}</b></div>
      <div><span>Convenience fee</span><b>${fee>0?'+ '+M2(fee):'<i>No fee</i>'}</b></div>
      <div class="is-tot"><span>You pay</span><b>${M2(sp)}</b></div>
      <p class="${save>0?'is-g':''}">${save>0?`Net saving ${M2(save)} (${pct(save)}%).`:'You pay the card value. No saving on this method.'}</p></div>
    <div class="ppg-k">CHOOSE PAYMENT <small>Final prices, including fees</small></div>
    <div class="ppg-pm" role="radiogroup" aria-label="Payment method">${q.methods.map(m=>{const on=m.method===sel.method,f=Math.round((Number(m.pay)-bp)*100)/100;
      return m.available?`<button type="button" role="radio" aria-checked="${on}" class="${on?'is-on':''}" data-ppg-pm="${H(m.method)}"><span class="ppg-pm-l">${H(m.label)}${m.method===best.method&&ok.length>1?'<em class="ppg-best">Best</em>':''}<i aria-hidden="true"></i></span><b>${M2(m.pay)}</b><small class="${f>0?'':'is-g'}">${f>0?'+'+M2(f)+' fee':'No fee'}</small></button>`
        :`<button type="button" disabled class="is-off"><span class="ppg-pm-l">${H(m.label)}</span><b>—</b><small>Not available</small></button>`;}).join('')}</div>
    <button type="button" class="ppg-pay" data-ppg-notify>Pay ${M2(sp)} via ${H(sel.label)} <em>Opens soon</em></button>
    <div class="ppg-pay-note">Buying opens soon. Tap to get one email when it goes live.</div>`;
}
function giftOldHTML(){
  const email=(typeof currentUser!=='undefined'&&currentUser&&currentUser.email)||'';
  return `<div class="ppx-product ppx-list-page container pp-gift-page">${crumbs([['Gift Cards','']])}
    <div class="pp-head-unit">
      <header class="pp-bar pp-onebar"><h1>Gift cards for less</h1><div class="pp-ob-stats"><span class="pp-ob-tag is-gold">Coming soon</span><span>Store gift cards below face value</span></div></header>
      <div class="pp-panel pp-gift-btns"><span class="pp-panel-note">Launching soon. Get one email when it is live.</span>
        <span class="pp-panel-acts"><button type="button" class="pp-pbtn is-go" data-pp-giftfocus>🔔 Notify me</button><a class="pp-pbtn" href="#/offers">Coupons &amp; offers</a><a class="pp-pbtn" href="#/find">Price Check</a></span></div>
    </div>
      <div class="pp-panel pp-gift-panel pp-gift-body">
        <ol class="pp-gift-how"><li><b>1</b><span><strong>Buy a gift card</strong>Amazon, Flipkart, Myntra and more, below face value.</span></li><li><b>2</b><span><strong>Shop with it</strong>Pay with the gift card on the store as usual.</span></li><li><b>3</b><span><strong>Stack the savings</strong>Coupons and sale prices still apply.</span></li></ol>
        <form class="pp-notify" id="ppGiftNotify" novalidate>
          <label for="ppGiftEmail">Get one email when gift cards go live</label>
          <div class="pp-notify-row"><input id="ppGiftEmail" type="email" autocomplete="email" placeholder="name@example.com" value="${H(email)}"><button type="submit" class="ppx-btn ppx-btn-primary">Notify me</button></div>
          <p class="pp-notify-msg" id="ppGiftMsg" role="status"></p>
          <small>One email when it launches. No spam, and you can ask us to remove it any time.</small>
        </form>
      </div>
    <p class="ppf-off-note">Meanwhile, save with <a href="#/offers">coupons and bank offers</a> or check <a href="#/find">what you really pay</a>.</p>
  </div>`;
}
function gcSkeleton(){return `<div class="ppx-product ppx-list-page container pp-gift-page ppg-page">${crumbs([['Gift Cards','']])}<section class="ppg-hero ppg-skel" aria-busy="true"><div class="ppg-hero-tx"><div class="ppg-eb">PRICEPULSE GIFT CARDS <em>Coming soon</em></div><h1>Pay less at the stores<br>you <span>already shop.</span></h1><p>Loading brands…</p></div></section></div>`;}
/* 2 Dec (V465): one source = the partner. Fresh User % / min / max / fixed amounts from gift-sdk "rate" (live partner data) before the brand page
   and checkout show anything; 10 min per brand; brand page waits max 5 s (then our saved data), checkout opens only on partner data */
const gcFreshAt={},gcFreshP={},gcFreshNo={};
const gcFreshOk=b=>Date.now()-(gcFreshAt[b.id]||0)<6e5;/* partner data read in the last 10 min */
function gcFresh(b,force){
  if(GC.mode!=='sdk'||!b)return Promise.resolve(false);
  if(gcFreshP[b.id])return gcFreshP[b.id];
  if(gcFreshOk(b)||(!force&&Date.now()-(gcFreshNo[b.id]||0)<6e4))return Promise.resolve(false);/* no answer: ask again after 1 min (checkout always asks) */
  return gcFreshP[b.id]=(async()=>{
    let d=null;try{const r=await Promise.race([supabaseClient.functions.invoke('gift-sdk',{body:{action:'rate',brand:b.id}}),new Promise(z=>setTimeout(()=>z(null),force?9000:5000))]);d=r&&!r.error&&r.data&&r.data.ok&&r.data.fresh?r.data:null;}catch(_){}
    delete gcFreshP[b.id];if(!d){gcFreshNo[b.id]=Date.now();return false;}gcFreshAt[b.id]=Date.now();
    const ud=Math.max(0,Number(d.user_disc)||0),dn=Array.isArray(d.denoms)?[...new Set(d.denoms.map(Number).filter(v=>v>0))].sort((x,y)=>x-y):null;
    const ch=ud!==Number(b.user_disc)||(d.min!=null&&+d.min!==+b.min_value)||(d.max!=null&&+d.max!==+b.max_value)||(dn&&String(dn)!==String(b.denoms||[]));
    GC.rates[b.id]=ud;b.user_disc=ud;if(d.min!=null)b.min_value=+d.min;if(d.max!=null)b.max_value=+d.max;
    if(dn){b.denoms=dn;b.denom_type=dn.length?'FIXED':'FLEXIBLE';}
    return ch;
  })();
}
async function renderGiftBrand(id){
  document.title='Gift card | PricePulse';
  if(!GC.list)window.ppShowPage('gift-cards',gcSkeleton());
  active();
  const L=await gcLoad();
  if(!/^#\/gift-cards\/./.test(location.hash||''))return;
  let key=id;try{key=decodeURIComponent(id);}catch(_){}
  const b=L&&L.find(x=>x.id===key);
  if(!b){window.ppShowPage('gift-cards',`<div class="ppx-product ppx-list-page container pp-gift-page">${crumbs([['Gift Cards','#/gift-cards'],['Not found','']])}<div class="ppf-cp-empty"><b>This gift card is not listed right now</b><span><a href="#/gift-cards">See all gift cards</a></span></div></div>`);document.title='Gift card not found | PricePulse';return;}
  /* partner data first, then the page is drawn once (no % / amount change after it shows) */
  const fw=gcFresh(b);if(GC.mode==='sdk'&&!gcFreshOk(b))window.ppShowPage('gift-cards',gcSkeleton());
  await fw;if(!/^#\/gift-cards\/[^/]+$/.test(location.hash||''))return;
  /* same brand drawn again (login comes back, return from checkout): the chosen amount stays if the partner still allows it */
  const err=GC.amtErr;GC.amtErr=0;
  const want=GC.want&&GC.want.id===b.id?GC.want.amt:0;GC.want=null;
  const keep=GC.cur===b&&GC.amt&&gcAmtOk(b,GC.amt);GC.cur=b;const am=gcAmounts(b);
  if(want&&gcAmtOk(b,want))GC.amt=want;else if(!keep)GC.amt=am.includes(1000)?1000:(am[0]||Number(b.min_value)||0);GC.pm=GC.pm||'upi';
  window.ppShowPage('gift-cards',gcBrandHTML(b));scrollTo(0,0);
  document.title=b.name+' gift card | PricePulse';
  gcTiltBind(document);gcQuote();gcStackDraw();gcChipSaves(b);gcBarBind();active();
  const OK=window.ppOffersKit;if(OK&&OK.load)Promise.resolve(OK.load()).then(()=>{if(GC.cur===b&&document.getElementById('ppgStk'))gcStackDraw();}).catch(()=>{});
  if(err){const m=document.getElementById('ppgOwnMsg');if(m){m.textContent=`${M(err)} is not available for this gift card right now. ${gcOwnHint(b)}.`;m.classList.add('is-err');}}
}
/* V370: partner checkout page (#/gift-cards/<id>/buy). Our header and back link, the partner's checkout in a frame below.
   The link comes from the gift-sdk Edge Function (fresh 60 s login JWT for this user; needs the mobile number). */
let gcCoDone=false;
/* V372: premium checkout (our part only; the partner's own page sits inside the frame as it is) */
const gcIcoLock='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const gcIcoMail='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7 8 6 8-6"/></svg>';
const gcIcoBag='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8h12l-1 12H7L6 8Z"/><path d="M9 8a3 3 0 0 1 6 0"/></svg>';
const gcIcoOk='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
const gcMini=(b,cls)=>`<span class="ppg-mc ${cls||''}"><img src="${H(b&&(b.thumb_url||b.thumb)||'')}" alt="" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('is-noimg')"><i>${H(b&&b.name||'')}</i></span>`;
function gcCoSteps(n){return `<ol class="ppg-cs">${[['Pay securely',gcIcoLock],['Card created',gcIcoBag],['Code by email',gcIcoMail]].map((s,i)=>`<li class="${i<n?'is-done':i===n?'is-on':''}"><span>${i<n?gcIcoOk:s[1]}</span>${s[0]}</li>`).join('')}</ol>`;}
/* 1 Dec: partner page opens faster - connection to the partner is made while the shopper is still on our page */
function gcPre(){if(gcPre.done)return;gcPre.done=1;['https://sdk.myhubble.money','https://sdk.dev.myhubble.money'].forEach(h=>{const l=document.createElement('link');l.rel='preconnect';l.href=h;l.crossOrigin='';document.head.appendChild(l);});}
const gcLoadBox='<div class="ppg-co-msg" id="ppgCoLd"><span class="ppg-co-spin"></span>Opening secure checkout…<small>Usually 2-3 seconds</small><i class="ppg-co-sk"><i></i><i></i><i></i><i></i></i></div>';
async function renderGiftBuy(id){
  document.title='Checkout | PricePulse';
  if(!GC.list)window.ppShowPage('gift-cards',gcSkeleton());
  const L=await gcLoad();if(!/^#\/gift-cards\/.+\/buy$/.test(location.hash||''))return;
  const b=L&&L.find(x=>x.id===id),back='#/gift-cards/'+encodeURIComponent(id);
  if(!b||GC.mode!=='sdk'){location.replace(back);return;}
  gcPre();await gcFresh(b,true);if(!/^#\/gift-cards\/.+\/buy$/.test(location.hash||''))return;
  const live=gcFreshOk(b);/* false = partner did not answer: page shows, checkout does not open (amount not confirmed) */
  if(!GC.amt||GC.cur!==b){GC.cur=b;const am=gcAmounts(b);GC.amt=am.includes(1000)?1000:(am[0]||Number(b.min_value)||1000);}
  if(!gcAmtOk(b,GC.amt)){GC.amtErr=GC.amt;location.replace(back);return;}
  const q=gcSdkQ(b,GC.amt),pay=q.methods[0].pay,save=Math.max(0,GC.amt-pay);gcCoDone=false;GC.coPay=pay;
  /* opened straight on this link: the login session comes back a moment after the page */
  for(let i=0;i<12&&!(typeof currentUser!=='undefined'&&currentUser);i++)await new Promise(r=>setTimeout(r,250));
  if(!/^#\/gift-cards\/.+\/buy$/.test(location.hash||''))return;
  const signed=typeof currentUser!=='undefined'&&currentUser;
  window.ppShowPage('gift-cards',`<div class="ppx-product ppx-list-page container pp-gift-page ppg-page ppg-co">${crumbs([['Gift Cards','#/gift-cards'],[b.name+' gift card',back],['Checkout','']])}
    <section class="ppg-bh ppg-co-hero is-slim">${gcMini(b)}<div class="ppg-bh-tx"><div class="ppg-eb">${gcIcoLock}SECURE CHECKOUT</div><h1>${H(b.name)} gift card</h1><p>${M(GC.amt)} gift card · code sent to your email</p></div>
      <div class="ppg-bh-bd ppg-co-pay"><small>YOU PAY</small><b>${M2(pay)}</b>${save>0?`<em>You save ${M2(save)}</em>`:''}</div></section>
    <div class="ppg-co-box">${gcCoSteps(0)}
    <div class="ppg-co-fr" id="ppgCoFr">${signed?gcLoadBox:`<div class="ppg-co-msg"><b>Sign in to buy</b><span>Your gift card code is sent to your email and saved in My orders.</span><button type="button" class="ppg-pay" data-ppg-signin>Sign in</button></div>`}</div>
    <div class="ppg-co-lk" id="ppgCoLk"><a href="${back}">‹ Cancel and go back</a><a href="#/gift-cards/help">Need help?</a></div></div>
    <ul class="ppg-co-tr"><li>${gcIcoLock}Secure payment by our gift card partner</li><li>${gcIcoMail}Code by email in minutes</li><li>${gcIcoBag}Every order saved in My orders</li></ul>
    <p class="ppf-off-note">Check the amount before you pay. Gift cards cannot be refunded once delivered.</p></div>`);
  document.title=b.name+' gift card checkout | PricePulse';active();scrollTo(0,0);
  if(!signed)return;
  if(!live){const f=document.getElementById('ppgCoFr');if(f)f.innerHTML='<div class="ppg-co-msg"><b>Checkout could not open</b><span>We could not confirm the latest price with our gift card partner. Please try again in a minute.</span><button type="button" class="ppg-pay" data-ppg-retry>Try again</button></div>';return;}
  let url='';
  let why='';
  try{const r=await supabaseClient.functions.invoke('gift-sdk',{body:{action:'url',brand:b.id,amount:GC.amt}});url=r&&!r.error&&r.data&&r.data.ok?r.data.url:'';why=r&&r.data&&r.data.error||'';}catch(_){url='';}
  const fr=document.getElementById('ppgCoFr');if(!fr)return;
  if(why==='mobile'){fr.innerHTML='<div class="ppg-co-msg"><b>Add your mobile number</b><span>Our gift card partner needs your 10-digit mobile number to deliver your gift card.</span><button type="button" class="ppg-pay" data-ppg-mobile>Add mobile number</button></div>';return;}
  GC.demo=url==='demo';
  if(GC.demo)url='gift-demo.html?n='+encodeURIComponent(b.name)+'&a='+GC.amt+'&p='+pay;
  if(!url){fr.innerHTML='<div class="ppg-co-msg"><b>Checkout could not open</b><span>Please try again in a minute.</span><button type="button" class="ppg-pay" data-ppg-retry>Try again</button></div>';return;}
  /* 2 Dec: the partner's payment page in a narrow card (its phone layout: one clean Pay page, no search bar, no sheet over another page) */
  if(!GC.demo)fr.classList.add('is-pay');
  fr.innerHTML=gcLoadBox+'<iframe id="ppgCoIf" title="Secure checkout" allow="clipboard-write *; payment *" src="'+H(url)+'"></iframe>';
  if(!GC.demo)requestAnimationFrame(()=>gcCoFit(fr));
}
/* the payment card fully on screen: between the sticky header and the phone bottom bar; moves the page only as much as needed */
function gcCoFit(fr){
  const lk=document.getElementById('ppgCoLk'),bn=document.getElementById('ppBottomNav'),bb=bn&&getComputedStyle(bn).display!=='none'&&getComputedStyle(bn).position==='fixed'?bn.getBoundingClientRect().height:0;
  const r=fr.getBoundingClientRect(),need=(lk?lk.getBoundingClientRect().bottom:r.bottom)-(innerHeight-bb)+8,max=r.top-((typeof stickOff==='function'?stickOff():64)+8);
  if(need>0&&max>0)scrollBy({top:Math.min(need,max),behavior:'smooth'});
}
/* 2 Dec: help (#/gift-cards/help) = the partner's own Help & support page, signed in as this user. Orders, payments and refunds are answered by the partner. */
function gcHelpUrl(u){const i=String(u||'').indexOf('?');return i>0&&/^https:\/\/sdk\.(dev\.)?myhubble\.money\//.test(u)?u.slice(0,i).replace(/\/?$/,'/')+'help'+u.slice(i):'';}
async function renderGiftHelp(){
  document.title='Gift card help | PricePulse';
  const here=()=>/^#\/gift-cards\/help$/.test(location.hash||'');
  for(let i=0;i<12&&!(typeof currentUser!=='undefined'&&currentUser);i++)await new Promise(r=>setTimeout(r,250));
  if(!here())return;
  const signed=typeof currentUser!=='undefined'&&currentUser;gcPre();
  const alt='<span>For anything else, <a href="#/info/contact">contact us</a>.</span>';
  window.ppShowPage('gift-cards',`<div class="ppx-product ppx-list-page container pp-gift-page ppg-page ppg-co ppg-hp">${crumbs([['Gift Cards','#/gift-cards'],['My orders','#/gift-cards/orders'],['Help','']])}
    <section class="ppg-bh ppg-co-hero is-slim"><div class="ppg-bh-tx"><div class="ppg-eb">${gcIcoMail}GIFT CARD HELP</div><h1>Help with your gift card</h1></div></section>
    <div class="ppg-co-box"><div class="ppg-co-fr is-pay is-help" id="ppgHpFr">${signed?gcLoadBox.replace('Opening secure checkout…','Opening help…'):`<div class="ppg-co-msg"><b>Sign in to get help</b><span>Help for your orders opens after you sign in.</span><button type="button" class="ppg-pay" data-ppg-signin>Sign in</button></div>`}</div>
    <div class="ppg-co-lk"><a href="#/gift-cards/orders">‹ Back to my orders</a><a href="#/gift-cards">Gift cards</a></div></div>
    <p class="ppf-off-note">Orders, payments and refunds are handled by our gift card partner.</p></div>`);
  active();scrollTo(0,0);if(!signed)return;
  let url='',why='';
  try{const r=await supabaseClient.functions.invoke('gift-sdk',{body:{action:'url'}});url=r&&!r.error&&r.data&&r.data.ok?gcHelpUrl(r.data.url):'';why=r&&r.data&&r.data.error||'';}catch(_){url='';}
  const fr=document.getElementById('ppgHpFr');if(!fr||!here())return;
  if(why==='mobile'){fr.innerHTML='<div class="ppg-co-msg"><b>Add your mobile number</b><span>Our gift card partner needs your 10-digit mobile number to open help for your orders.</span><button type="button" class="ppg-pay" data-ppg-mobile>Add mobile number</button></div>';return;}
  if(!url){fr.innerHTML='<div class="ppg-co-msg"><b>Help could not open</b><span>Please try again in a minute.</span>'+alt+'<button type="button" class="ppg-pay" data-ppg-retry>Try again</button></div>';return;}
  fr.innerHTML=gcLoadBox.replace('Opening secure checkout…','Opening help…')+'<iframe id="ppgHpIf" title="Gift card help" allow="clipboard-write *" src="'+H(url)+'"></iframe>';
  setTimeout(()=>{const l=fr.querySelector('#ppgCoLd');if(l)l.remove();},6000);
}
/* 1-2 Dec: after payment the partner frame is hidden and our own screen shows: creating -> ready (webhook sets the order to delivered) / failed.
   Card number + PIN: the webhook saves them encrypted (pp_gift_orders.codes_enc); only gift-sdk {action:'codes'} opens them, for the order's own user. Never in Admin. */
function gcCodeHTML(cards){
  /* V465: card made but no code from the partner after ~2 min = it comes by email (the partner sends it); no endless spinner */
  if(cards==='late')return `<div class="ppg-cdp is-wait"><div class="ppg-cdp-h">${gcIcoMail}Your gift card code<span>Sent by email</span></div><div class="ppg-cdp-w">Your code has been sent to your email by our gift card partner. If it is not in your inbox in a few minutes, check spam or <a href="#/gift-cards/help">get help</a>.</div></div>`;
  if(!cards||!cards.length)return `<div class="ppg-cdp is-wait"><div class="ppg-cdp-h">${gcIcoLock}Your gift card code<span>Only you can see this</span></div><div class="ppg-cdp-w"><span class="ppg-co-spin"></span>Your code is on its way. It shows here and comes to your email.</div></div>`;
  const sp=n=>String(n).replace(/\s+/g,'').replace(/(.{4})(?=.)/g,'$1 ');
  /* Hubble: a card has number + PIN, or only one of them (by cardType) -> show whichever came; Show button on the first box */
  return cards.map((c,i)=>{const n=String(c.n||'').trim(),p=String(c.p||'').trim(),sh='<button type="button" data-ppg-show>Show</button>';
    return `<div class="ppg-cdp"><div class="ppg-cdp-h">${gcIcoLock}Your gift card code${cards.length>1?' '+(i+1):''}<span>Only you can see this</span></div>
    <div class="ppg-cdp-g">${n?`<div><small>CARD NUMBER</small><div class="ppg-cdp-v"><b data-v="${H(sp(n))}">•••• •••• ${H(n.replace(/\s+/g,'').slice(-4))}</b>${sh}<button type="button" data-ppg-copy="${H(n.replace(/\s+/g,''))}">Copy</button></div></div>`:''}
    ${p?`<div><small>PIN</small><div class="ppg-cdp-v"><b data-v="${H(p)}">••••••</b>${n?'':sh}<button type="button" data-ppg-copy="${H(p)}">Copy</button></div></div>`:''}</div>
    <div class="ppg-cdp-f">Keep this code private. Anyone with ${n&&p?'the card number and PIN':n?'the card number':'the PIN'} can spend the card.</div></div>`;}).join('');
}
function gcResHTML(b,st,pay,cards,till){
  const save=Math.max(0,GC.amt-(pay||0)),em=typeof currentUser!=='undefined'&&currentUser&&currentUser.email,mail=em?`<b>${H(em)}</b>`:'your email',sn=gcStoreName(b);
  const art=`<div class="ppg-rs-art${st==='make'?' is-make':''}"><div class="ppg-cd ppg-pc"><img src="${H(b.thumb_url||'')}" alt="${H(b.name)} gift card" onerror="this.closest('.ppg-cd').classList.add('is-noimg')"><span class="ppg-cd-nm">${H(b.name)}</span><i class="ppg-shine" aria-hidden="true"></i><b class="ppg-amt">${M(GC.amt)}</b></div>${st==='ready'?`<span class="ppg-rs-bdg">${gcIcoOk}</span>`:''}</div>`;
  const tiles=`<div class="ppg-rs-t"><div><small>GIFT CARD</small><b>${M(GC.amt)}</b></div><div><small>YOU PAID</small><b>${M2(pay||0)}</b></div>${save>0?`<div class="is-sv"><small>YOU SAVED</small><b>${M2(save)}</b></div>`:''}</div>`;
  const tl=till?new Date(till):null,tillTx=tl&&!isNaN(tl)?'Valid till '+tl.toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):b.expiry_months?'Valid '+b.expiry_months+' months':'Validity in terms';
  const facts=`<div class="ppg-rs-f"><span>🛍️ ${b.redeem==='OFFLINE'?'Use at '+H(sn)+' stores':'Use on '+H(sn)+(b.redeem==='ONLINE'?' (online)':'')}</span><span>📅 ${tillTx}</span></div>`;
  const prog=n=>`<div class="ppg-rs-pg">${['Payment received','Creating your gift card','Code here + by email'].map((x,i)=>`<div class="${i<n?'is-ok':i===n?'is-on':''}"><i>${i<n?gcIcoOk:i===n?'<span class="ppg-co-spin"></span>':i+1}</i>${x}</div>`).join('')}</div>`;
  let tx='',low='';
  if(st==='make')tx=`<div class="ppg-rs-eb"><span class="ppg-co-spin"></span>CREATING YOUR CARD</div><h2>Almost there</h2><p>Payment of <b>${M2(pay||0)}</b> received. Your ${H(b.name)} gift card is being created.</p>${prog(1)}<div class="ppg-rs-note">You can close this page. The code comes to ${mail} and stays in My orders.</div>`;
  else if(st==='fail')tx=`<div class="ppg-rs-eb is-bad">PAYMENT NOT COMPLETED</div><h2>The gift card could not be created</h2><p>If money was taken, it is refunded to you automatically by our gift card partner.</p><div class="ppg-rs-b"><a class="ppg-pay" href="#/gift-cards/${encodeURIComponent(b.id)}">Try again</a><a class="ppg-ok-alt" href="#/gift-cards/orders">View my orders</a>${GC.demo?'':'<a class="ppg-rs-hp" href="#/gift-cards/help">Need help?</a>'}</div>`;
  else{tx=`<div class="ppg-rs-eb">${gcIcoOk}CARD READY</div><h2>Your ${H(b.name)} gift card is ready</h2><p>Also sent to ${mail} and saved in My orders.</p>${tiles}${facts}${GC.demo?'<small class="ppg-rs-demo">Test order. No money was taken.</small>':''}`;
    const how=gcHow(b).slice(0,3);
    low=`${GC.demo?'':gcCodeHTML(cards)}<ol class="ppg-rs-how">${how.map(x=>`<li>${H(x)}</li>`).join('')}</ol>
      <div class="ppg-rs-b"><a class="ppg-pay" href="#/gift-cards/orders">View my orders</a><a class="ppg-ok-alt" href="#/gift-cards">Buy another</a>${GC.demo?'':'<a class="ppg-rs-hp" href="#/gift-cards/help">Need help?</a>'}</div>`;}
  return `<div class="ppg-rs-wrap" id="ppgRes" data-st="${st}"><div class="ppg-rs">${art}<div class="ppg-rs-tx">${tx}</div></div>${low?`<div class="ppg-rs-low">${low}</div>`:''}</div>`;
}
function gcCoShow(b,st,pay,cards,till){
  const fr=document.getElementById('ppgCoFr');if(!fr)return;
  fr.classList.add('is-hide');const lk=document.getElementById('ppgCoLk');if(lk)lk.remove();
  const old=document.getElementById('ppgRes'),html=gcResHTML(b,st,pay,cards,till);
  if(old)old.outerHTML=html;else fr.insertAdjacentHTML('beforebegin',html);
  const cs=document.querySelector('.ppg-co .ppg-cs');if(cs)cs.outerHTML=gcCoSteps(st==='ready'?3:st==='fail'?0:1);
  const eb=document.querySelector('.ppg-co-hero .ppg-eb'),bd=document.querySelector('.ppg-co-pay'),save=Math.max(0,GC.amt-(pay||0));
  if(eb)eb.innerHTML=st==='ready'?gcIcoOk+'ORDER COMPLETE':st==='fail'?'ORDER NOT COMPLETED':gcIcoOk+'PAYMENT RECEIVED';
  if(bd&&st!=='fail')bd.innerHTML=st==='ready'&&save>0?`<small>YOU SAVED</small><b>${M2(save)}</b>`:`<small>YOU PAID</small><b>${M2(pay||0)}</b>${save>0?`<em>You saved ${M2(save)}</em>`:''}`;
  if(!old){const h=document.querySelector('.ppg-co-hero');if(h)scrollTo({top:Math.max(0,h.getBoundingClientRect().top+scrollY-(typeof stickOff==='function'?stickOff()+12:90)),behavior:'smooth'});}
}
/* order status + codes from our DB (the partner's webhook sets delivered / failed / refunded); every 2 s, then 4 s, up to ~9 min */
async function gcCoWatch(b,pay){
  const tk=GC.coTk=Date.now(),here=()=>GC.coTk===tk&&/^#\/gift-cards\/.+\/buy$/.test(location.hash||'');
  if(GC.demo){await new Promise(r=>setTimeout(r,2500));if(here())gcCoShow(b,'ready',pay);return;}
  let shown=false;
  for(let i=0;i<150;i++){
    await new Promise(r=>setTimeout(r,i<30?2000:4000));if(!here())return;
    let d=null;try{const r=await supabaseClient.functions.invoke('gift-sdk',{body:{action:'codes',brand:b.id}});d=r&&!r.error&&r.data&&r.data.ok?r.data:null;}catch(_){}
    if(!here())return;if(!d)continue;
    if(d.status==='failed'||d.status==='refunded'){gcCoShow(b,'fail',pay);return;}
    if(d.status==='delivered'&&!shown){gcCoShow(b,'ready',pay,d.cards,d.till);shown=Date.now();}
    if(shown&&d.cards&&d.cards.length){gcCoShow(b,'ready',pay,d.cards,d.till);return;}
    if(shown&&shown!==1&&Date.now()-shown>12e4){gcCoShow(b,'ready',pay,'late',d.till);shown=1;}
  }
}
/* partner frame events: app_ready / close / error; analytics payment_success (or voucher_generation_fail = paid, code delayed) -> one row in My orders.
   Hubble's webhook (gift-sdk) later sets the real status: delivered / failed / refunded. */
window.addEventListener('message',e=>{
  /* partner frame only. Demo checkout (Admin > Demo) is our own page: accepted only from the checkout frame itself */
  const demoFr=GC.demo&&document.getElementById('ppgCoIf');
  if(!(demoFr&&e.source===demoFr.contentWindow)&&!/(^|\.)myhubble\.money$/.test((()=>{try{return new URL(e.origin).hostname;}catch(_){return '';}})()))return;
  const d=typeof e.data==='string'?(()=>{try{return JSON.parse(e.data);}catch(_){return {};}})():(e.data||{});
  const hp=document.getElementById('ppgHpFr');
  if(hp){if(d.type==='action'&&d.action==='app_ready'){const l=hp.querySelector('#ppgCoLd');if(l)l.remove();}else if(d.type==='action'&&d.action==='close')location.hash='#/gift-cards/orders';return;}
  const fr=document.getElementById('ppgCoFr'),b=GC.cur;if(!fr||!b)return;
  if(d.type==='action'&&d.action==='app_ready'){const l=document.getElementById('ppgCoLd');if(l)l.remove();fr.classList.add('is-ready');return;}
  /* 2 Dec: the partner's QR sheet sits at the bottom of its page and never fills it. While a sheet is open the frame shows the bottom part only (CSS .is-qr), so QR + timer are in view. */
  if(d.operationType==='modalStateChange'){if(fr.classList.contains('is-pay')){fr.classList.toggle('is-qr',!!d.isOpen);
    if(d.isOpen)requestAnimationFrame(()=>gcCoFit(fr));}return;}
  /* close: after a payment -> My orders (new order on top), before it -> back to the gift card */
  if(d.type==='action'&&d.action==='close'){location.hash=gcCoDone?'#/gift-cards/orders':'#/gift-cards/'+encodeURIComponent(b.id);return;}
  if(d.type==='action'&&d.action==='error'){fr.innerHTML='<div class="ppg-co-msg"><b>Checkout could not open</b><span>Please try again in a minute.</span><button type="button" class="ppg-pay" data-ppg-retry>Try again</button></div>';return;}
  if(d.type==='analytics'&&/^(payment_success|voucher_generation_fail)$/.test(String(d.event||''))&&!gcCoDone){gcCoDone=true;GC.newOrder=Date.now();
    const pr=d.properties||{},paid=Number(pr.amount)||GC.coPay||0;
    try{supabaseClient.rpc('pp_gift_order_log',{p:{brand:b.id,amount:GC.amt,pay:pr.amount??null,event:String(d.event),ref:String(pr.referenceId||pr.orderId||''),props:pr}}).then(r=>{const x=r&&(r.error||(r.data&&r.data.ok===false&&r.data));if(x)console.warn('[PP gift] order not saved',x);},e=>console.warn('[PP gift] order not saved',e));}catch(_){}
    gcCoShow(b,'make',paid);gcCoWatch(b,paid);}
});
/* V372: My orders (#/gift-cards/orders), premium. Rows come from pp_gift_my_orders. */
const gcOrdSt={reported:['Placed','Your code is sent to your email by our gift card partner.'],paid:['Paid','Payment received. Your code is on its way.'],delivered:['Delivered','Your code was sent to your email.'],failed:['Failed','You were not charged. Please try again.'],refunded:['Refunded','Your money is on its way back.']};
const gcOrdDt=t=>{const d=new Date(t);return isNaN(d)?'':d.toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})};
const gcOrdTm=t=>{const d=new Date(t);return isNaN(d)?'':d.toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'})};
async function renderGiftOrders(){
  document.title='My gift card orders | PricePulse';
  const cr=crumbs([['Gift Cards','#/gift-cards'],['My orders','']]);
  const hero=(bd,j)=>`<section class="ppg-bh ppg-oh${j?' is-join':''}"><div class="ppg-bh-tx"><div class="ppg-eb">${gcIcoBag}YOUR GIFT CARDS</div><h1>My gift card orders</h1><p>Every gift card you buy on PricePulse. Codes are sent to your email.</p></div>${bd||''}</section>`;
  const shell=(b,bd,j)=>`<div class="ppx-product ppx-list-page container pp-gift-page ppg-orders">${cr}${hero(bd,j)}<div class="ppg-ob${j?' is-join':''}">${b}</div></div>`;
  const sk='<div class="ppg-ot-grid">'+'<div class="ppg-ot is-sk"><span class="ppg-cd"></span><b></b><small></small></div>'.repeat(4)+'</div>';
  window.ppShowPage('gift-cards',shell(sk));scrollTo(0,0);
  for(let i=0;i<12&&!(typeof currentUser!=='undefined'&&currentUser);i++)await new Promise(r=>setTimeout(r,250));
  if(!/^#\/gift-cards\/orders$/.test(location.hash||''))return;
  const empty=(t,s,btn)=>`<div class="ppg-ord-empty"><span class="ppg-oe-ic">${gcIcoBag}</span><b>${t}</b><span>${s}</span>${btn}</div>`;
  if(!(typeof currentUser!=='undefined'&&currentUser)){window.ppShowPage('gift-cards',shell(empty('Sign in to see your orders','Your gift card orders are saved to your PricePulse account.','<button type="button" class="ppg-pay" data-ppg-signin>Sign in</button>')));return;}
  let rows=null;
  try{const [r]=await Promise.all([Promise.resolve(supabaseClient.rpc('pp_gift_my_orders')),gcLoad()]);rows=r&&!r.error&&Array.isArray(r.data)?r.data:null;}catch(_){rows=null;}
  if(!/^#\/gift-cards\/orders$/.test(location.hash||''))return;
  if(rows===null){window.ppShowPage('gift-cards',shell(empty('Orders could not load','Please check your connection and try again.','<button type="button" class="ppg-pay" data-ppg-ordretry>Try again</button>')));return;}
  if(!rows.length){window.ppShowPage('gift-cards',shell(empty('No gift card orders yet','Buy a gift card below its value and it shows up here.','<a class="ppg-pay" href="#/gift-cards">Browse gift cards</a>')));return;}
  rows.sort((a,c)=>String(c.at).localeCompare(String(a.at)));
  let tot=0;rows.forEach(o=>{const a=Number(o.amount)||0,p=Number(o.pay)||0;if(a>0&&p>0&&a>p&&o.status!=='failed'&&o.status!=='refunded')tot+=a-p;});
  const fresh=GC.newOrder&&Date.now()-GC.newOrder<120000;GC.newOrder=0;
  const em=currentUser.email||'';
  const bd=`<div class="ppg-bh-bd ppg-oh-bd"><small>YOU SAVED</small><b>${M2(tot)}</b><em>on ${rows.length} order${rows.length>1?'s':''}</em></div>`;
  const list=rows.map((o,i)=>{const st=gcOrdSt[o.status]||gcOrdSt.reported,amt=Number(o.amount)||0,pay=Number(o.pay)||0,sv=amt>pay&&pay>0?amt-pay:0,stc=H(o.status||'reported'),nw=fresh&&i===0;
    const chips=`<span class="ppg-ord-ch">${o.demo?'<em class="ppg-ord-st is-demo">TEST</em>':''}<em class="ppg-ord-st is-${stc}">${H(st[0])}</em></span>`;
    return `<a class="ppg-tile ppg-ot${nw?' is-new':''}" href="#/gift-cards/orders/${encodeURIComponent(String(o.id||''))}" aria-label="${H(o.name||'Gift card')} order details">
      <span class="ppg-cd ppg-tilt"><img src="${H(o.thumb||'')}" alt="" loading="lazy" decoding="async" onerror="this.closest('.ppg-cd').classList.add('is-noimg')"><span class="ppg-cd-nm">${H(o.name||'Gift card')}</span><i class="ppg-shine" aria-hidden="true"></i>${sv>0?`<span class="ppg-bd is-gold">Saved ${M2(sv)}</span>`:''}${nw?'<span class="ppg-st ppg-ot-nw">New</span>':''}${amt>0?`<b class="ppg-amt">${M(amt)}</b>`:''}</span>
      <span class="ppg-inf"><span class="ppg-nm">${H(o.name||'Gift card')}<small>${H(gcOrdDt(o.at))}</small></span>${chips}</span>
      <span class="ppg-ot-ft">${pay>0?`<span>Paid <b>${M2(pay)}</b></span>`:'<span></span>'}<span class="ppg-ot-vd">View details<i aria-hidden="true">→</i></span></span></a>`;}).join('');
  window.ppShowPage('gift-cards',shell(`<section class="ppg-ob-box" aria-label="Your purchased gift cards"><div class="ppg-ot-grid">${list}</div></section>${gcOrdMore(rows)}<p class="ppf-off-note">Gift card codes are sent to your email by our gift card partner. Gift cards cannot be refunded once delivered.</p>`,bd,true));
  gcTiltBind(document);
}
/* V375: below the orders list: gift cards picked from the categories they bought, top savings, coupon links for their stores */
function gcOrdMore(rows){
  const L=GC.list||[];if(!L.length)return '';
  const own=new Set(rows.map(o=>o.brand)),mine=L.filter(b=>own.has(b.id));
  const cats=[...new Set(mine.map(b=>{const c=gcCatOf(b);return c&&c[0];}).filter(Boolean))];
  const pick=cats.length?L.filter(b=>!own.has(b.id)&&cats.some(c=>gcInCat(b,c))).sort((x,y)=>(gcOnline(y)-gcOnline(x))||(y.user_disc-x.user_disc)||x.name.localeCompare(y.name)).slice(0,6):[];
  const used=new Set([...own,...pick.map(b=>b.id)]);
  const top=L.filter(b=>!used.has(b.id)&&b.product_type==='Gift cards'&&gcOnline(b)&&b.user_disc>0).sort((x,y)=>(y.user_disc-x.user_disc)||(y.sort_boost-x.sort_boost)||x.name.localeCompare(y.name)).slice(0,6);
  const sk=n=>n.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const st=mine.filter(b=>gcOnline(b)&&isStoreB(b)).map(gcStoreName).filter((n,i,a)=>a.indexOf(n)===i).slice(0,4);
  const sec=(h,sm,a,all)=>`<section class="ppg-sec ppg-bp-sec"><div class="ppg-h2"><div><h2>${h}</h2><small>${sm}</small></div>${all}</div><div class="ppg-row ppg-swipe">${a.map(x=>gcTile(x,true)).join('')}</div></section>`;
  return (pick.length?sec('Picked for you','More gift cards like the ones you bought',pick,'<a class="ppg-va" href="#/gift-cards">See all</a>'):'')
    +(st.length?`<section class="ppg-op-cp ppg-om-cp"><span class="ppg-op-cpi" aria-hidden="true">%</span><div><b>Save more on your stores</b><span>Use your gift card with a coupon or bank offer at checkout.</span></div><nav class="ppg-om-st" aria-label="Coupons for your stores">${st.map(n=>`<a href="#/offers/${encodeURIComponent(sk(n))}">${H(n)} coupons</a>`).join('')}</nav></section>`:'')
    +(top.length?sec('Top savings right now','Gift cards with the biggest discount today',top,'<a class="ppg-va" href="#/gift-cards">See all gift cards</a>'):'');
}
/* V374: one order's page (#/gift-cards/orders/<id>): order details first, then gift card marketing (coupons, similar brands, tracked products, top savings) */
async function renderGiftOrder(oid){
  let key=oid;try{key=decodeURIComponent(oid);}catch(_){}
  const here=()=>(location.hash||'')==='#/gift-cards/orders/'+oid;
  document.title='Gift card order | PricePulse';
  const cr=t=>crumbs([['Gift Cards','#/gift-cards'],['My orders','#/gift-cards/orders'],[t,'']]);
  const page=(t,b)=>`<div class="ppx-product ppx-list-page container pp-gift-page ppg-page ppg-op">${cr(t)}${b}</div>`;
  const empty=(t,s,btn)=>`<div class="ppg-ord-empty"><span class="ppg-oe-ic">${gcIcoBag}</span><b>${t}</b><span>${s}</span>${btn}</div>`;
  window.ppShowPage('gift-cards',page('Order',`<div class="ppg-op-sk"><span></span><span></span></div>`));scrollTo(0,0);
  for(let i=0;i<12&&!(typeof currentUser!=='undefined'&&currentUser);i++)await new Promise(r=>setTimeout(r,250));
  if(!here())return;
  if(!(typeof currentUser!=='undefined'&&currentUser)){window.ppShowPage('gift-cards',page('Order',empty('Sign in to see this order','Your gift card orders are saved to your PricePulse account.','<button type="button" class="ppg-pay" data-ppg-signin>Sign in</button>')));return;}
  let rows=null;
  try{const [r]=await Promise.all([Promise.resolve(supabaseClient.rpc('pp_gift_my_orders')),gcLoad()]);rows=r&&!r.error&&Array.isArray(r.data)?r.data:null;}catch(_){rows=null;}
  if(!here())return;
  if(rows===null){window.ppShowPage('gift-cards',page('Order',empty('This order could not load','Please check your connection and try again.','<button type="button" class="ppg-pay" data-ppg-ordretry>Try again</button>')));return;}
  const o=rows.find(x=>String(x.id)===String(key));
  if(!o){window.ppShowPage('gift-cards',page('Order',empty('Order not found','It is not in your gift card orders.','<a class="ppg-pay" href="#/gift-cards/orders">See my orders</a>')));return;}
  const L=GC.list||[],b=L.find(x=>x.id===o.brand)||null;
  const nm=o.name||(b&&b.name)||'Gift card',amt=Number(o.amount)||0,pay=Number(o.pay)||0,sv=amt>pay&&pay>0?amt-pay:0;
  const stk=o.status||'reported',st=gcOrdSt[stk]||gcOrdSt.reported,stc=H(stk),em=currentUser.email||'',oid2='PP'+String(o.id||'');
  const sn=b?gcStoreName(b):nm,cat=b?gcCatOf(b):null,img=o.thumb||(b&&b.thumb_url)||'';
  document.title=nm+' gift card order | PricePulse';
  const bad=stk==='failed'||stk==='refunded';
  const steps=[['Order placed',gcOrdDt(o.at)+', '+gcOrdTm(o.at),true],
    bad?[stk==='failed'?'Payment failed':'Refunded',st[1],'x']:['Payment done',pay>0?M2(pay)+' paid':'',true],
    bad?null:['Code sent to your email',stk==='paid'?'On its way. It can take up to 30 minutes.':'Check your inbox and spam folder',stk!=='paid']].filter(Boolean);
  const facts=b?[['🛍️',gcWhere(b)],['📅',b.expiry_months?'Valid '+b.expiry_months+' months':'Validity in terms'],['✉️','Delivered by email'],['🧾','No refund once delivered']]:[];
  const coup=b&&gcOnline(b)&&isStoreB(b)?`<section class="ppg-op-cp"><span class="ppg-op-cpi" aria-hidden="true">%</span><div><b>Stack more savings on ${H(sn)}</b><span>Use this gift card with a ${H(sn)} coupon or bank offer at checkout.</span></div><a class="ppg-pay" href="#/offers/${encodeURIComponent(sn.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''))}">See ${H(sn)} coupons</a></section>`:'';
  const sim=cat?L.filter(x=>x.id!==o.brand&&gcInCat(x,cat[0])).sort((x,y)=>(gcOnline(y)-gcOnline(x))||(y.user_disc-x.user_disc)||x.name.localeCompare(y.name)).slice(0,6):[];
  const used=new Set([o.brand,...sim.map(x=>x.id)]);
  const top=L.filter(x=>!used.has(x.id)&&x.product_type==='Gift cards'&&gcOnline(x)&&x.user_disc>0).sort((x,y)=>(y.user_disc-x.user_disc)||(y.sort_boost-x.sort_boost)||x.name.localeCompare(y.name)).slice(0,6);
  const bd=sv>0?`<div class="ppg-bh-bd ppg-oh-bd"><small>YOU SAVED</small><b>${M2(sv)}</b><em>on this order</em></div>`:'';
  const html=page(nm+' order',`
  <section class="ppg-bh"><div class="ppg-bh-tx"><div class="ppg-eb">${gcIcoBag}ORDER #${H(oid2)}</div><h1>${H(nm)}${amt>0?' '+M(amt):''} gift card</h1><p>${H(st[1])}</p></div>${bd}</section>
  <div class="ppg-bp-body">
    <div class="ppg-bp-l">
      <div class="ppg-bp-stage"><div class="ppg-bp-art"><div class="ppg-cd ppg-pc ppg-tilt"><img src="${H(img)}" alt="${H(nm)} gift card" onerror="this.closest('.ppg-cd').classList.add('is-noimg')"><span class="ppg-cd-nm">${H(nm)}</span><i class="ppg-shine" aria-hidden="true"></i>${amt>0?`<b class="ppg-amt">${M(amt)}</b>`:''}</div></div>
      <div class="ppg-bp-deal"><div class="ppg-bp-dk">YOUR ORDER</div>
        ${amt>0?`<div class="ppg-bp-dl"><span>Gift card value</span><b>${M(amt)}</b></div>`:''}
        ${pay>0?`<div class="ppg-bp-dl is-big"><span>You paid</span><b>${M2(pay)}</b></div>`:''}
        ${sv>0?`<div class="ppg-bp-dl is-g"><span>You saved</span><b>${M2(sv)}</b></div>`:''}
        <div class="ppg-bp-dl"><span>Order</span><b>#${H(oid2)}</b></div>
        <div class="ppg-bp-dl"><span>Placed on</span><b>${H(gcOrdDt(o.at))}</b></div></div></div>
      ${facts.length?`<ul class="ppg-bp-facts">${facts.map(f=>`<li><i aria-hidden="true">${f[0]}</i>${H(f[1])}</li>`).join('')}</ul>`:''}
    </div>
    <aside class="ppg-bp-r" aria-label="Order status"><div class="ppg-bp-buy ppg-op-st">
      <div class="ppg-op-sh"><b>Order status</b><span class="ppg-ord-ch">${o.demo?'<em class="ppg-ord-st is-demo">TEST</em>':''}<em class="ppg-ord-st is-${stc}">${H(st[0])}</em></span></div>
      <ol class="ppg-op-tl">${steps.map(x=>`<li class="${x[2]==='x'?'is-x':x[2]?'is-ok':'is-wait'}"><b>${H(x[0])}</b>${x[1]?`<small>${H(x[1])}</small>`:''}</li>`).join('')}</ol>
      ${em?`<div class="ppg-op-em"><small>Code sent to</small><b>${H(em)}</b></div>`:''}
      <div class="ppg-ord-help"><b>Code not in your inbox?</b><span>Check spam and promotions first. It can take up to 30 minutes. Still missing? <a href="#/gift-cards/help">Get help</a> with order #${H(oid2)}.</span></div>
      <div class="ppg-op-bt">${b?`<a class="ppg-pay" href="#/gift-cards/${encodeURIComponent(o.brand)}">Buy again</a>`:''}<a class="ppg-op-al" href="#/gift-cards/orders">All my orders</a></div>
    </div></aside>
    <div class="ppg-bp-m">
      ${o.code&&!o.demo?`<div id="ppgOpCode">${gcCodeHTML(null)}</div>`:''}
      ${b?`<section class="ppg-op-how"><h3>How to use your ${H(nm)} gift card</h3><ol class="ppg-how">${gcHow(b).map(x=>`<li>${H(x)}</li>`).join('')}</ol></section>`:''}
      ${coup}
    </div>
  </div>
  ${sim.length?`<section class="ppg-sec ppg-bp-sec"><div class="ppg-h2"><div><h2>Similar brands</h2><small>More ${H(cat[1])} gift cards for less</small></div><button type="button" class="ppg-va" data-ppg-catgo="${cat[0]}">See all</button></div><div class="ppg-row ppg-swipe">${sim.map(x=>gcTile(x,true)).join('')}</div></section>`:''}
  ${b?gcTrackedHTML(b):''}
  ${top.length?`<section class="ppg-sec ppg-bp-sec"><div class="ppg-h2"><div><h2>Top savings right now</h2><small>Gift cards with the biggest discount today</small></div><a class="ppg-va" href="#/gift-cards">See all gift cards</a></div><div class="ppg-row ppg-swipe">${top.map(x=>gcTile(x,true)).join('')}</div></section>`:''}
  <p class="ppf-off-note">Gift card codes are sent to your email by our gift card partner. Gift cards cannot be refunded once delivered.</p>`);
  window.ppShowPage('gift-cards',html);scrollTo(0,0);gcTiltBind(document);active();
  /* 2 Dec: the order's own card number + PIN (opened by gift-sdk only for this user) */
  if(o.code&&!o.demo){let d=null;try{const r=await supabaseClient.functions.invoke('gift-sdk',{body:{action:'codes',id:o.id}});d=r&&!r.error&&r.data&&r.data.ok?r.data:null;}catch(_){}
    const box=document.getElementById('ppgOpCode');if(box)box.innerHTML=d&&d.cards&&d.cards.length?gcCodeHTML(d.cards):'<div class="ppg-cdp"><div class="ppg-cdp-w">The code could not load here. It is in your email.</div></div>';}
}
async function renderGift(param){
  /* 3 Dec 2026: "#/gift-cards/<brand>?amt=10000" (Buy button in the Saving stack / the extension) opens the brand page with that amount filled in
     ("&wal=1" = wallet switch already on, once the wallet is open) */
  {const hm=/^#\/gift-cards\/([^/?]+)\?amt=(\d{1,7})(&wal=1)?$/.exec(location.hash||'');
    if(hm){let id=hm[1];try{id=decodeURIComponent(id);}catch(_){}GC.want={id,amt:Number(hm[2])};if(hm[3])GC.wal=true;try{history.replaceState(null,'',location.href.split('#')[0]+'#/gift-cards/'+hm[1]);}catch(_){}}}
  if(param==='orders')return renderGiftOrders();
  if(param==='help')return renderGiftHelp();
  if(param&&/^orders\/./.test(param))return renderGiftOrder(param.slice(7));
  if(param&&/\/buy$/.test(param))return renderGiftBuy(param.replace(/\/buy$/,''));
  if(param)return renderGiftBrand(param);
  GC.cur=null;
  document.title='Gift cards | PricePulse';
  if(!GC.list)window.ppShowPage('gift-cards',gcSkeleton());
  active();
  const L=await gcLoad();
  if(!/^#\/gift-cards/.test(location.hash||''))return;
  window.ppShowPage('gift-cards',L?gcPageHTML():giftOldHTML());
  if(!L)document.title='Gift cards (coming soon) | PricePulse';
  gcTiltBind(document);active();
  if(L&&GC.backY!=null){const y=GC.backY;GC.backY=null;requestAnimationFrame(()=>scrollTo(0,y));}
  else if(L&&GC.goBody){GC.goBody=false;requestAnimationFrame(()=>gcToBodyTop());}
}
/* Gift card data for other pages (Coupons page section, product page Saving stack row). Same list + tile as the Gift cards page. */
const gcNorm=x=>String(x||'').toLowerCase().replace(/[^a-z0-9]/g,'');
window.ppGiftKit={load:gcLoad,tile:gcTile,pct:gcPct,list:()=>GC.list||[],
  top(n,store){const L=GC.list||[];let a=L.filter(b=>b.product_type==='Gift cards'&&gcOnline(b)&&b.user_disc>0);
    if(store){const b=this.forStore(store);return b?[b]:[];}
    return a.sort((x,y)=>(y.user_disc-x.user_disc)||(y.sort_boost-x.sort_boost)||x.name.localeCompare(y.name)).slice(0,n);},
  forStore(name){const s=gcNorm(name);if(!s||!GC.list)return null;
    const A={amazonin:'amazon',flipkartcom:'flipkart',tatacliq:'tatacliq',cliq:'tatacliq'};const t=A[s]||s;
    /* strict: brand must BE this store (exact name, or name minus " shopping"). No prefix guessing, so Fresh/Pay/Luxe/Reseller variants never show on the wrong store. */
    const c=GC.list.filter(b=>b.product_type==='Gift cards'&&gcOnline(b)&&b.user_disc>0&&(gcNorm(b.name)===t||gcNorm(gcStoreName(b))===t));
    c.sort((x,y)=>(y.user_disc-x.user_disc));return c[0]||null;},
  /* 3 Dec 2026 (user): the gift card for a product = its price by the partner's own rule for that brand (same rule as the amount box
     on the brand page): fixed-amount brands = the biggest amount they sell up to the price, any-amount brands = the price within min / max */
  amt(b,price){const p=Math.round(Number(price)||0),al=gcAllowed(b);
    if(al){const le=al.filter(v=>v<=p);return le.length?le[le.length-1]:al[0];}
    const mn=Number(b.min_value)||0,mx=Number(b.max_value)||0;let a=p;if(mn&&a<mn)a=mn;if(mx&&a>mx)a=mx;return a;},
  fresh:gcFresh,ok:gcAmtOk,err:gcOwnErr,hint:gcOwnHint,walRow:gcWalRow,
  buyHash(b,amt){return '#/gift-cards/'+encodeURIComponent(b.id)+'?amt='+amt;},
  /* amt = the amount typed in the Saving stack box (allowed ones only); none = the product's own amount */
  async quote(b,price,amt){if(GC.mode==='sdk'){try{await gcFresh(b);}catch(_){}}/* the partner's own % / min / max / amounts first, as on the brand page */
    const a=amt&&gcAmtOk(b,amt)?Number(amt):this.amt(b,price);if(!a)return null;if(GC.mode==='sdk')return gcSdkQ(b,a);
    const ask=async v=>{const key=b.id+'|'+v;if(GCQ[key])return GCQ[key];let q=null;try{const r=await supabaseClient.rpc('pp_gift_quote',{p_brand:b.id,p_amount:v});q=r&&!r.error&&r.data&&r.data.ok?r.data:null;}catch(_){q=null;}if(q)GCQ[key]=q;return q;};
    let q=await ask(a);
    if(!q&&b.denom_type==='FLEXIBLE'){const am=gcAmounts(b).filter(v=>v<=a),f=am[am.length-1];if(f&&f!==a)q=await ask(f);}
    return q;},
  warm(){if(GC.list||this._w)return;this._w=1;gcLoad().then(l=>{if(l)window.dispatchEvent(new Event('ppf-gifts'));});}};
/* page opened straight on Coupons / a product: those pages drew before this file ran, so load the list now and let them redraw */
/* V378: home page "Save more" box shows a gift cards row, so the list loads there too */
if(/^#\/(offers|product|account)/.test(location.hash)||/^#?(home)?$/.test(location.hash))window.ppGiftKit.warm();
window.addEventListener('hashchange',()=>{if(/^#?(home)?$/.test(location.hash))window.ppGiftKit.warm();});
/* account page: the My orders tile shows once the buy mode is known (body.pp-gc-live) */
window.addEventListener('hashchange',()=>{if(/^#\/account/.test(location.hash))window.ppGiftKit.warm();});
document.addEventListener('click',e=>{
  const t=e.target.closest&&e.target;if(!t)return;
  const op=t.closest('[data-ppg-open]');if(op){if(!document.querySelector('.ppg-bp'))GC.backY=scrollY;location.hash='#/gift-cards/'+encodeURIComponent(op.dataset.ppgOpen);return;}
  if(t.closest('[data-ppg-share]')){GC.cur&&gcShare(GC.cur);return;}
  if(t.closest('[data-ppg-buy]')){if(!GC.cur)return;if(!(typeof currentUser!=='undefined'&&currentUser)){if(typeof renderAuthStart==='function')renderAuthStart();return;}location.hash='#/gift-cards/'+encodeURIComponent(GC.cur.id)+'/buy';return;}
  if(t.closest('[data-ppg-signin]')){if(typeof renderAuthStart==='function')renderAuthStart();return;}
  if(t.closest('[data-ppg-mobile]')){if(typeof renderProfileForm==='function'&&typeof currentUser!=='undefined'&&currentUser)renderProfileForm(currentUser.email,typeof currentProfile!=='undefined'?currentProfile:null);return;}
  if(t.closest('[data-ppg-show]')){const p=t.closest('.ppg-cdp');if(p)p.querySelectorAll('[data-v]').forEach(e=>{e.textContent=e.dataset.v;});t.closest('[data-ppg-show]').remove();return;}
  const cp=t.closest('[data-ppg-copy]');if(cp){try{navigator.clipboard.writeText(cp.dataset.ppgCopy);}catch(_){}cp.textContent='Copied ✓';cp.classList.add('is-ok');return;}
  if(t.closest('[data-ppg-retry]')){if(/^#\/gift-cards\/help$/.test(location.hash||''))renderGiftHelp();else if(GC.cur)renderGiftBuy(GC.cur.id);return;}
  if(t.closest('[data-ppg-ordretry]')){const m=/^#\/gift-cards\/orders\/(.+)$/.exec(location.hash||'');if(m)renderGiftOrder(m[1]);else renderGiftOrders();return;}

  if(t.closest('[data-ppg-tobuy]')){const x=document.querySelector('.ppg-bp-buy');if(x)scrollTo({top:x.getBoundingClientRect().top+scrollY-(stickOff()+12),behavior:'smooth'});return;}
  const tb=t.closest('[data-ppg-tab]');if(tb){const k=tb.dataset.ppgTab;document.querySelectorAll('[data-ppg-tab]').forEach(x=>{const on=x===tb;x.classList.toggle('is-on',on);x.setAttribute('aria-selected',on);});document.querySelectorAll('.ppg-bp-tp').forEach(x=>{x.hidden=x.id!=='ppgP-'+k;});return;}
  const cg=t.closest('[data-ppg-catgo]');if(cg){GC.cats=true;GC.view=cg.dataset.ppgCatgo;GC.q='';GC.exp=false;GC.backY=null;GC.goBody=true;location.hash='#/gift-cards';return;}
  const wl=t.closest('[data-ppg-wal]');if(wl){GC.wal=!GC.wal;gcQuote();window.dispatchEvent(new Event('ppf-gifts'));return;}
  const am=t.closest('[data-ppg-amt]');if(am){const ow=document.querySelector('[data-ppg-own]');if(ow){clearTimeout(gcOwnT);ow.value=Number(am.dataset.ppgAmt).toLocaleString('en-IN');const m=document.getElementById('ppgOwnMsg'),b=GC.cur;if(m&&b){m.textContent=gcOwnHint(b);m.classList.remove('is-err');}}gcSetAmt(+am.dataset.ppgAmt);return;}
  const pm=t.closest('[data-ppg-pm]');if(pm){GC.pm=pm.dataset.ppgPm;const q=GC.cur&&GCQ[GC.cur.id+'|'+GC.amt];if(q)gcQuoteDraw(q);return;}
  if(t.closest('[data-ppg-notify]')){const f=document.getElementById('ppGiftNotify'),i=document.getElementById('ppGiftEmail');if(f){scrollTo({top:f.getBoundingClientRect().top+scrollY-(stickOff()+120),behavior:'smooth'});setTimeout(()=>i&&i.focus({preventScroll:true}),400);}return;}
  const cb=t.closest('[data-ppg-cats]');if(cb){gcToggleCats();return;}
  const vw=t.closest('[data-ppg-view]');if(vw){GC.view=vw.dataset.ppgView||'feat';GC.q='';document.querySelectorAll('[data-ppg-q]').forEach(i=>{i.value='';});GC.page=1;GC.exp=false;gcRefreshAll();gcToBodyTop();return;}
  if(t.closest('[data-ppg-expand]')){GC.exp=true;gcRefreshAll();return;}
  if(t.closest('[data-ppg-online]')){GC.online=!GC.online;GC.exp=false;gcRefreshAll();return;}
  if(t.closest('[data-ppg-clear]')){GC.view='all';GC.online=false;GC.q='';GC.page=1;GC.exp=false;document.querySelectorAll('[data-ppg-q]').forEach(i=>{i.value='';});gcRefreshAll();return;}
});
document.addEventListener('change',e=>{if(e.target&&e.target.matches&&e.target.matches('[data-ppg-sort]')){GC.sort=e.target.value;GC.page=1;gcRefreshAll();}});
let gcQT=0;
document.addEventListener('input',e=>{const el=e.target;if(!el||!el.matches)return;if(el.matches('[data-ppg-own]')){gcOwn(el);return;}if(el.matches('[data-ppg-ord]')){gcStackDraw();return;}});
document.addEventListener('input',e=>{if(e.target&&e.target.matches&&e.target.matches('[data-ppg-q]')){GC.q=e.target.value;document.querySelectorAll('[data-ppg-q]').forEach(i=>{if(i!==e.target)i.value=GC.q;});GC.page=1;GC.exp=false;clearTimeout(gcQT);gcQT=setTimeout(gcRefreshAll,150);}});
document.addEventListener('submit',e=>{if(!e.target||!e.target.matches||!e.target.matches('[data-ppg-search]'))return;e.preventDefault();GC.q=(e.target.querySelector('input')||{}).value||'';GC.page=1;gcRefreshAll();gcToBodyTop();});
/* V299b: the Search button in the Category list takes you to the hero search box */
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-ppg-tosearch]');if(!b)return;e.preventDefault();const i=document.querySelector('.ppg-hero [data-ppg-q]');if(!i)return;i.closest('form').scrollIntoView({behavior:'smooth',block:'center'});setTimeout(()=>{try{i.focus({preventScroll:true});}catch(_){i.focus();}},450);});
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-pp-giftfocus]');if(!b)return;const f=document.getElementById('ppGiftNotify'),i=document.getElementById('ppGiftEmail');if(!f)return;scrollTo({top:f.getBoundingClientRect().top+scrollY-(stickOff()+90),behavior:'smooth'});setTimeout(()=>i&&i.focus({preventScroll:true}),350);});
document.addEventListener('input',e=>{if(e.target&&e.target.id==='ppGiftEmail'){const m=document.getElementById('ppGiftMsg');if(m){m.textContent='';m.className='pp-notify-msg';}}});
document.addEventListener('submit',async e=>{
  if(!e.target||e.target.id!=='ppGiftNotify')return;
  e.preventDefault();
  const inp=document.getElementById('ppGiftEmail'),msg=document.getElementById('ppGiftMsg'),btn=e.target.querySelector('button');
  const v=String(inp.value||'').trim();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)){msg.textContent='Enter a valid email address.';msg.className='pp-notify-msg is-err';inp.focus();return;}
  btn.disabled=true;btn.textContent='Saving…';
  let ok=false;
  try{if(typeof supabaseClient!=='undefined'&&supabaseClient){const r=await supabaseClient.rpc('pp_notify_signup_v276',{p_email:v,p_topic:'giftcards'});ok=!r.error;}}catch(_){}
  btn.disabled=false;btn.textContent='Notify me';
  if(ok){msg.textContent='Done. We will email you once, when gift cards go live.';msg.className='pp-notify-msg is-ok';inp.value='';}
  else{msg.textContent='Could not save right now. Please try again in a minute.';msg.className='pp-notify-msg is-err';}
});

/* ---------------- V277 (P18 + P24): the white panel under each page head stays under the header while you scroll ----------------
   The dark bar scrolls away; the panel (filters / tabs / buttons) sticks. --pp-hdr-h = live header height. */
function stickOff(){const h=document.querySelector('.site-header');return Math.round(h?h.getBoundingClientRect().height:64);}
function setHdrH(){const v=stickOff();const b=document.body.style;b.setProperty('--pp-hdr-h',v+'px');b.setProperty('--ppx-sticky',v+'px');b.setProperty('--ppx-sticky-m',v+'px');}
const STICK='.pp-head-unit>.pp-panel:not(.pp-gift-body),.pp-head-unit>.ppf-cp-bar,.ppx-cmpx-hero+.pp-panel,#ppxWishHost .pp-wishlist-summary,#ppxAlertHost .pp-da-toolbar,.pp-dtabs-bar,.ppx-dl-filters,.ppg-tabs,.ppg-side';
let stT=0;
let lastH=0;
function markStuck(){stT=0;const hh=stickOff();if(hh!==lastH){lastH=hh;setHdrH();}const top=hh+2;document.querySelectorAll(STICK).forEach(el=>{if(!el.offsetParent){el.classList.remove('is-stuck');return;}const r=el.getBoundingClientRect();el.classList.toggle('is-stuck',scrollY>40&&r.top<=top);});const eb=document.querySelector('.ppg-page .ppg-tabs'),em=document.querySelector('.ppg-page .ppg-main');if(eb&&em){const mb=em.getBoundingClientRect().bottom;eb.classList.toggle('is-end',scrollY>40&&(mb<hh+156||(mb<innerHeight&&scrollY+innerHeight>=document.documentElement.scrollHeight-4)));}}
addEventListener('scroll',()=>{if(!stT)stT=requestAnimationFrame(markStuck);},{passive:true});
addEventListener('resize',()=>{setHdrH();markStuck();});
window.addEventListener('hashchange',()=>setTimeout(()=>{setHdrH();markStuck();},60));
/* P24: Home "Popular deals" category chips go in their own white bar right above the cards (sticky only while the cards are on screen,
   because the bar lives inside the deals block and stops where that block ends) */
function dealTabsBar(){
  const grid=document.getElementById('dealGrid'),tabs=document.querySelector('#deals .deal-tabs');
  if(!grid||!tabs)return false;
  let bar=document.querySelector('.pp-dtabs-bar');
  if(!bar){bar=document.createElement('div');bar.className='pp-dtabs-bar';bar.setAttribute('role','region');bar.setAttribute('aria-label','Deal categories');}
  if(bar.nextElementSibling!==grid)grid.before(bar);
  if(tabs.parentElement!==bar)bar.appendChild(tabs);
  return true;
}

if(typeof window.ppRegisterRoute==='function'){
  window.ppRegisterRoute('sales',renderSales);
  window.ppRegisterRoute('gift-cards',renderGift);
}
const run=()=>{header();menu();};
run();
setHdrH();
if(!dealTabsBar()){let n=0;const t=setInterval(()=>{if(dealTabsBar()||++n>40)clearInterval(t);},250);}
new MutationObserver(()=>{if(!document.getElementById('ppSearchTop')||!document.querySelector('.pp-mnav'))run();}).observe(document.querySelector('.site-header')||document.body,{childList:true,subtree:true});
})();
/* V312 category card logo wave: one card at a time */
(function(){if(window.__ppgCA)return;window.__ppgCA=1;
if(window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches)return;
const pos=new WeakMap();let i=0,busy=false;
const load=s=>new Promise(r=>{const m=new Image();m.onload=m.onerror=r;m.src=s;});
async function play(){
  if(busy||document.hidden)return;
  const cards=[...document.querySelectorAll('.ppg-cat[data-ppg-logos]')].filter(c=>{const r=c.getBoundingClientRect();return r.width>0&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth;});
  if(!cards.length)return;
  i%=cards.length;let card=cards[i],t=0;while(card.matches(':hover')&&t<cards.length){i=(i+1)%cards.length;card=cards[i];t++;}i++;
  let list;try{list=JSON.parse(card.dataset.ppgLogos||'[]');}catch(e){return;}
  const imgs=[...card.querySelectorAll('.ppg-cwi img')];if(!imgs.length||list.length<=imgs.length)return;
  busy=true;const p=pos.has(card)?pos.get(card):imgs.length;
  const srcs=imgs.map((_,k)=>list[(p+k)%list.length]);pos.set(card,p+imgs.length);
  await Promise.all(srcs.map(load));
  card.classList.add('is-run');
  [0,3,1,4,2,5].filter(k=>k<imgs.length).forEach((k,n)=>setTimeout(()=>{const im=imgs[k];im.classList.add('is-fl');setTimeout(()=>{im.style.visibility='';im.src=srcs[k];requestAnimationFrame(()=>requestAnimationFrame(()=>im.classList.remove('is-fl')));},500);},n*140));
  setTimeout(()=>{card.classList.remove('is-run');busy=false;},2100);
}
setTimeout(()=>setInterval(play,3400),1500);
})();
