/* =====================================================================
   PricePulse V252 — Find best price page + one search box (file name kept: compare-v251.js)
   - #/find            : landing (how it works, hot verified deals, recently compared, categories)
   - #/find/<link>     : compare result for one store link
   - #/welcome         : extension installed page (opened by the extension)
   - ONE search box: on home the header search hides while the hero box is on screen,
     everywhere else the header search is the only box (rotating store logo placeholder)
   - Mobile home: deal card moves up into the first screen (short lead, one-row trending,
     trust cards + stats after the deal card)
   - price-pulse.in/<store link> (404.html) also lands on #/find/<link>
   - Extension bridge (1.4+): live prices from other stores (window.postMessage, see EXT BRIDGE)
   Loaded after premium-v200.js. script.js is not changed.
   ===================================================================== */
(function(){
'use strict';
if(window.__ppFindV251)return;
window.__ppFindV251=true;
const K=window.ppLinkKit;
if(!K||typeof window.ppRegisterRoute!=='function'){console.warn('PricePulse V252: premium-v200.js hooks missing');return;}
const {H,M}=K;

/* Chrome Web Store page of the extension. Empty = install banners stay hidden.
   Paste the real link here after the extension is published. */
const EXT_STORE_URL=window.PP_EXT_STORE_URL||'';
const SITE='https://price-pulse.in/';
const CONTACT='support@price-pulse.in';

/* ---------- logos ---------- */
/* V280 (L47): line icons instead of emoji */
const EI_P={tag:'<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12.5V4h8.5L21 13.5 13.5 21z"/><circle cx="7.5" cy="8.5" r="1.3"/></svg>',bank:'<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9.5 12 4l9 5.5M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/></svg>',gift:'<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M5 12v8h14v-8M12 8c-2.5 0-4-1-4-2.5S9.5 3 11 4.2 12 8 12 8zm0 0c2.5 0 4-1 4-2.5S14.5 3 13 4.2 12 8 12 8z"/></svg>',card:'<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6.5 15h4"/></svg>',fire:'<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3c1 3.5 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.2 2-4 .2 1.3.8 2 1.6 2.4C10.2 8.6 10.6 5.5 12 3z"/></svg>',bell:'<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/></svg>',chart:'<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 17l5-5 4 3 8-9M15 6h5v5"/></svg>'};
const ei=k=>`<i class="ppf-ei">${EI_P[k]||''}</i>`;
const ROTATE=[
  ['Amazon','logos/amazon-wordmark.svg'],['Flipkart','logos/flipkart-wordmark.svg'],['Croma','logos/croma-wordmark.svg'],
  ['Myntra','logos/myntra-logo.png'],['Vijay Sales','logos/stores/vijay-sales.svg'],['Nykaa','logos/stores/nykaa.svg'],
  ['Reliance Digital','logos/reliance-digital-logo.png'],['AJIO','logos/ajio-wordmark.svg'],['Tata CLiQ','logos/tatacliq-logo.png']];
const MORE_LOGOS={vijaysales:'logos/stores/vijay-sales.svg',nykaa:'logos/stores/nykaa.svg',nykaafashion:'logos/stores/nykaa-fashion.svg',purplle:'logos/stores/purplle.svg',shopsy:'logos/stores/shopsy.svg',adidas:'logos/stores/adidas.svg',croma:'logos/croma-wordmark.svg'};
function logo(store){const k=String(store||'').toLowerCase().replace(/[^a-z0-9]/g,'');if(MORE_LOGOS[k])return `<img src="${MORE_LOGOS[k]}" alt="${H(store)} logo">`;const l=K.storeLogoFor(storeLabel(store));return /<img/.test(l||'')?l:`<b class="ppf-st-name">${H(storeLabel(store))}</b>`;}
const normStore=x=>String(x||'').toLowerCase().replace(/[^a-z0-9]/g,'');
/* 2 Dec 2026 GLOBAL: one store is one store whether a row names it by its Admin slug ("sangeetha") or its Admin name ("Sangeetha Mobiles")
   (a store with a price also kept its "Search results" row). Names come from Admin (PRICEPULSE_CATALOG_STORES), nothing is listed here. */
let _stMap=null,_stN=-1;
function storeMap(){const all=window.PRICEPULSE_CATALOG_STORES||{};const n=Object.keys(all).length;if(n!==_stN||!_stMap){_stN=n;_stMap=new Map();Object.keys(all).forEach(slug=>{const v=all[slug]||{},k=normStore(v.slug||slug),e={key:k,name:String(v.name||'').trim()};_stMap.set(k,e);if(e.name&&!_stMap.has(normStore(e.name)))_stMap.set(normStore(e.name),e);});}return _stMap;}
const storeKey=x=>{const k=normStore(x),e=storeMap().get(k);return e?e.key:k;};
const sameStore=(a,b)=>storeKey(a)===storeKey(b);
function storeLabel(s){const hit=ROTATE.find(([n])=>normStore(n)===normStore(s));if(hit)return hit[0];const e=storeMap().get(normStore(s));if(e&&e.name)return e.name;return String(s||'').replace(/[-_]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());}
function storeShort(l){l=String(l||'');return l.length>11&&/\s/.test(l)?l.split(/\s+/)[0]:l;}
const ICON_BOX='<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 5 41 14v20L24 43 7 34V14z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M7 14l17 9 17-9M24 23v20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/></svg>';
const CATS=[['mobiles','Mobiles'],['laptops','Laptops'],['electronics','Electronics'],['home','Home & Kitchen'],['fashion','Fashion'],['appliances','Appliances'],['beauty','Beauty']];
const catName=c=>(CATS.find(x=>x[0]===c)||[0,K.catLabel(c)])[1];

/* V258: placeholder logo ("Search or paste any [logo] link"): own list (the Find page strip keeps ROTATE).
   Every 3 s the logo rolls up and the next one rolls in from below; the slot width follows the logo, so "link" always sits right after it. */
const PH_LOGOS=[
  ['Amazon','logos/amazon-logo.png'],['Flipkart','logos/flipkart-logo.png'],['Myntra','logos/myntra-logo.png'],['Croma','logos/stores/croma-round.svg'],
  ['AJIO','logos/ajio-logo.png'],['Nykaa','logos/stores/nykaa.svg'],['Reliance Digital','logos/reliance-digital-logo.png'],['Tata CLiQ','logos/tatacliq-logo.png'],
  ['Meesho','logos/stores/meesho.png'],['Vijay Sales','logos/stores/vijay-sales.svg'],['JioMart','logos/jiomart-logo.png'],['Nykaa Fashion','logos/stores/nykaa-fashion.svg']];
/* V279: round store icon + store NAME (the old wordmark logos showed the name; the round icons do not) */
const PH_ICON={'Amazon':'amazon','Flipkart':'flipkart','Myntra':'myntra','Croma':'croma','AJIO':'ajio','Nykaa':'nykaa','Reliance Digital':'reliance-digital','Tata CLiQ':'tata-cliq','Meesho':'meesho','Vijay Sales':'vijay-sales','JioMart':'jiomart','Nykaa Fashion':'nykaa-fashion'};
function rotator(){return `<span class="ppf-rot" aria-hidden="true">${PH_LOGOS.map(([n,src],i)=>`<span class="ppf-rot-it${i?'':' is-on'}"><img src="${PH_ICON[n]?'logos/store-icons/'+PH_ICON[n]+'.png':src}" alt="" data-pp79="1" class="pp79-sic"><b>${n}</b></span>`).join('')}</span>`;}
let rotI=0;
const ROT_STILL=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function rotFit(r){const on=r.querySelector('.ppf-rot-it.is-on');if(on&&on.offsetWidth)r.style.width=on.offsetWidth+'px';}
setInterval(()=>{
  if(document.hidden)return;
  const prev=rotI;rotI=(rotI+1)%PH_LOGOS.length;
  document.querySelectorAll('.ppf-rot').forEach(r=>{
    const ims=r.querySelectorAll('.ppf-rot-it');
    ims.forEach((im,i)=>{im.classList.toggle('is-on',i===rotI);im.classList.toggle('is-out',i===prev&&!ROT_STILL);});
    rotFit(r);
    setTimeout(()=>ims[prev]?.classList.remove('is-out'),550);
  });
},3000);
window.addEventListener('load',()=>document.querySelectorAll('.ppf-rot').forEach(rotFit));

/* V257: "Works with" logos in the box: 3 round slots, all 12 stores in turns.
   Every 3 s each slot flips like a coin (one after another); the logo changes when the coin is edge-on. */
{const slots=[...document.querySelectorAll('.pp-ob-works .pp-ob-ic')];let g=0;
 /* L2 (V281): slots can hold ALL stores (filled by polish-v280.js); each slot shows a different store, all of them in turns */
 const nOf=()=>slots.length?slots[0].children.length:0;
 const still=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 const show=(sl,i)=>{const n=nOf(),st=Math.max(1,Math.floor(n/Math.max(1,slots.length)));[...sl.children].forEach((im,k)=>im.classList.toggle('is-on',k===(g+i*st)%n));};
 setInterval(()=>{
   if(document.hidden||nOf()<2)return;g=(g+1)%nOf();
   slots.forEach((sl,i)=>{
     if(still){show(sl,i);return;}
     setTimeout(()=>{sl.classList.remove('is-flip');void sl.offsetWidth;sl.classList.add('is-flip');setTimeout(()=>show(sl,i),300);},i*150);
   });
 },3000);}

/* placeholder overlay on an input: "Search or paste any [logo] link" */
function addRotatingPlaceholder(input){
  if(!input||input.dataset.ppfPh)return;
  input.dataset.ppfPh='1';
  const form=input.closest('form')||input.parentElement;
  if(getComputedStyle(form).position==='static')form.style.position='relative';
  const ph=document.createElement('span');
  ph.className='ppf-ph';
  ph.innerHTML=`<span class="ppf-ph-l">Search or paste any</span><span class="ppf-ph-s">Paste</span>${rotator()}<span>link</span>`;
  form.appendChild(ph);
  input.setAttribute('placeholder','');
  input.setAttribute('aria-label','Search a product or paste a product link');
  const place=()=>{
    const fr=form.getBoundingClientRect(),ir=input.getBoundingClientRect();
    if(!ir.width){ph.hidden=true;return;}
    const cs=getComputedStyle(input);
    ph.style.left=(ir.left-fr.left+parseFloat(cs.paddingLeft||0)+parseFloat(cs.borderLeftWidth||0))+'px';
    ph.style.top=(ir.top-fr.top)+'px';
    ph.style.height=ir.height+'px';
    ph.style.maxWidth=Math.max(60,ir.width-parseFloat(cs.paddingLeft||0)-8)+'px';
    ph.style.fontSize=cs.fontSize;
    ph.classList.toggle('is-short',ir.width<300);
    ph.hidden=!!input.value;
    input.ppfSync&&input.ppfSync();
    const rt=ph.querySelector('.ppf-rot');if(rt)rotFit(rt);
  };
  ['input','change','focus','blur'].forEach(ev=>input.addEventListener(ev,place));
  window.addEventListener('resize',place);
  try{new ResizeObserver(place).observe(input);}catch(_){}
  place();setTimeout(place,600);
  input.ppfPlace=place;
}
const headerInput=()=>document.getElementById('searchInput');
function focusHeaderSearch(value){
  const inp=headerInput();if(!inp)return;
  if(value!==undefined){inp.value=value;inp.dispatchEvent(new Event('input',{bubbles:true}));}
  window.scrollTo({top:0,behavior:'smooth'});
  setTimeout(()=>{inp.focus();if(value)inp.select();inp.ppfPlace?.();},120);
}
/* V253: one search box (#siteSearch under the category row, in index.html) on every page */
addRotatingPlaceholder(headerInput());
/* V265: "Clear" button replaces the "Works with" logos while the box holds text */
{const inp=headerInput();
 if(inp){
  const box=inp.closest('.pp-onebox')||inp.closest('form');
  const works=box&&box.querySelector('.pp-ob-works');
  if(box&&!box.querySelector('.pp-ob-clear')){
    const b=document.createElement('button');b.type='button';b.className='pp-ob-clear';b.textContent='Clear';b.setAttribute('aria-label','Clear the search box');
    (works||inp).insertAdjacentElement(works?'beforebegin':'afterend',b);
    b.addEventListener('click',()=>{
      inp.value='';inp.dispatchEvent(new Event('input',{bubbles:true}));
      box.classList.remove('is-link');sync();inp.focus();inp.ppfPlace?.();
    });
  }
  function sync(){if(box)box.classList.toggle('has-text',!!inp.value);}
  inp.ppfSync=sync;
  ['input','change','focus','blur','keyup','paste'].forEach(ev=>inp.addEventListener(ev,()=>setTimeout(sync,0)));
  sync();
 }}
/* leaving the Find page: a pasted link should not stay in the box */
let wasFind=false;
function clearLinkOffFind(){const inp=headerInput();const onFind=document.body.dataset.ppPage==='find'&&document.body.classList.contains('pp-page-mode');const left=wasFind&&!onFind;wasFind=onFind;if(!inp||!left)return;if(K.parseStoreLink(inp.value)){inp.value='';inp.ppfPlace?.();inp.closest('form')?.classList.remove('is-link');}}
new MutationObserver(clearLinkOffFind).observe(document.body,{attributes:true,attributeFilter:['class','data-pp-page']});
/* V276 (P5): the one box (paste a link / search) sits only where it is needed.
   Home: under the category row (top of the hero). Find (Price Check) page: inside the page head.
   Every other page: hidden; the header "Search" button opens it as a panel (polish-v276.js). */
const BOX=document.getElementById('siteSearch'),BOX_ROW=document.querySelector('#ppOneBoxRow .container');
function boxSlot(page){
  const v=document.getElementById('ppPageView');if(!v||v.hidden)return null;
  return page==='find'?v.querySelector('.ppf-box-slot'):null;
}
function placeBox(){
  if(!BOX||!BOX_ROW)return;
  const b=document.body,inPage=b.classList.contains('pp-page-mode');
  const page=inPage?b.dataset.ppPage:'';
  const slot=inPage?boxSlot(page):null;
  const off=b.classList.contains('pp-pro-page-open')||(inPage&&!slot);
  if(slot){if(BOX.parentElement!==slot)slot.appendChild(BOX);}
  else if(BOX.parentElement!==BOX_ROW)BOX_ROW.prepend(BOX);
  b.classList.toggle('pp-box-inpage',!!slot);
  b.classList.toggle('pp-box-off',!slot&&off);
  BOX.querySelector('input')?.ppfPlace?.();
}
new MutationObserver(placeBox).observe(document.body,{attributes:true,attributeFilter:['class','data-pp-page']});
{const v=document.getElementById('ppPageView');if(v)new MutationObserver(placeBox).observe(v,{childList:true});}
placeBox();

/* V258: home: the hero background runs up behind the box row (no colour break between box and hero).
   --pp-ob-row-h = live height of the row (it grows when the install strip shows). */
{const row=document.getElementById('ppOneBoxRow');
 const setH=()=>document.body.style.setProperty('--pp-ob-row-h',(row&&row.offsetHeight||0)+'px');
 if(row){setH();try{new ResizeObserver(setH).observe(row);}catch(_){window.addEventListener('resize',setH);}}}

/* ---------- mobile home: deal card inside the first screen ---------- */
const SHORT_LEAD='Compare verified prices across stores and buy at the right time.';
function heroMobile(){
  const copy=document.querySelector('.hero-copy'),art=document.querySelector('.hero-grid .hero-art');
  const trust=document.querySelector('.ppx-hero-trust'),stats=document.getElementById('ppxHeroStats'),lead=document.querySelector('.hero .hero-lead');
  if(!copy||!art||!trust)return false;
  const m=window.matchMedia('(max-width:620px)').matches;
  if(lead){if(!lead.dataset.ppfLong)lead.dataset.ppfLong=lead.textContent;lead.textContent=m?SHORT_LEAD:lead.dataset.ppfLong;}
  let after=document.querySelector('.ppf-hero-after');
  if(m&&trust.parentElement===copy){
    if(!after){after=document.createElement('div');after.className='ppf-hero-after';}
    art.after(after);after.append(trust);if(stats)after.append(stats);
  }else if(!m&&after){copy.append(trust);if(stats)copy.append(stats);after.remove();}
  return true;
}
if(!heroMobile()){let n=0;const t=setInterval(()=>{if(heroMobile()||++n>40)clearInterval(t);},250);}
window.matchMedia('(max-width:620px)').addEventListener?.('change',heroMobile);

/* ---------- EXT BRIDGE (extension 1.4+) ----------
   Extension content script on price-pulse.in:
     sets <html data-pp-ext="1.4.0"> and posts {pp:'ext',type:'pp-hello',version}
   Site asks:   {pp:'site',type:'pp-find',id,url}
   Extension:   {pp:'ext',type:'pp-find-result',id,url,product:{name,brand,model,variant,price,mrp,image,store,rating,ratingCount},
                 rows:[{store,price,mrp,url,title,match:'exact'|'similar',inStock,seenAt,delivery,deliveryCharge,variant}],
                 offers:[{store,text,kind:'bank'|'emi'|'exchange'|'coupon',value}],error}
   ------------------------------------------------ */
let extVersion=document.documentElement.dataset.ppExt||'';
const extWaiters=[];
let findReq=null;
window.addEventListener('message',e=>{
  if(e.source!==window||!e.data||e.data.pp!=='ext')return;
  const d=e.data;
  if(d.type==='pp-hello'){extVersion=String(d.version||'1');document.documentElement.dataset.ppExt=extVersion;extWaiters.splice(0).forEach(f=>f(true));onExtChange();}
  if(d.type==='pp-find-result'&&findReq&&d.id===findReq.id)findReq.done(d);
  if(d.type==='pp-find-progress'&&findReq&&d.id===findReq.id&&findReq.onProgress)findReq.onProgress(d);
});
function hasExtension(){return !!(extVersion||document.documentElement.dataset.ppExt);}
function waitExtension(ms=1200){return hasExtension()?Promise.resolve(true):new Promise(res=>{extWaiters.push(res);setTimeout(()=>res(hasExtension()),ms);});}
function askExtension(url,onProgress){
  return new Promise(res=>{
    const id='f'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
    let last=null;
    /* progress messages keep arriving while the extension works; if it is slow, show what we have */
    const t=setTimeout(()=>{if(findReq&&findReq.id===id)findReq=null;res(last?{...last,error:'timeout'}:{error:'timeout'});},45000);
    findReq={id,onProgress:d=>{last=d;try{onProgress&&onProgress(d);}catch(_){}},done:d=>{clearTimeout(t);if(findReq&&findReq.id===id)findReq=null;res(d);}};
    /* a page opened from a file (local test copy) has an opaque origin ("file://" or "null"), so a postMessage aimed at it is silently dropped */
    try{window.postMessage({pp:'site',type:'pp-find',id,url},location.protocol==='file:'||!location.origin||location.origin==='null'?'*':location.origin);}
    catch(_){clearTimeout(t);if(findReq&&findReq.id===id)findReq=null;res({error:'post-failed'});}
  });
}
const isDesktopChrome=()=>/Chrome\/\d+/.test(navigator.userAgent)&&!/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)&&window.matchMedia('(min-width:900px)').matches;
function canOfferInstall(){return !!EXT_STORE_URL&&isDesktopChrome()&&!hasExtension();}

/* install strip under the hero search (desktop Chrome, no extension, store link set) */
function dismissed(){try{return localStorage.getItem('ppfExtStrip')==='x';}catch(_){return false;}}
function renderInstallStrip(){
  document.getElementById('ppfExtStrip')?.remove();
  if(!canOfferInstall()||dismissed())return;
  const hero=document.getElementById('siteSearch');if(!hero||document.body.classList.contains('pp-page-mode'))return;
  const s=document.createElement('div');
  s.id='ppfExtStrip';s.className='ppf-strip';
  s.innerHTML=`<span class="ppf-strip-dot" aria-hidden="true"></span><span>See verified prices from other stores right on Amazon, Flipkart and Croma.</span><a href="${H(EXT_STORE_URL)}" target="_blank" rel="noopener">Add to Chrome, it's free →</a><button type="button" aria-label="Hide">×</button>`;
  s.querySelector('button').addEventListener('click',()=>{try{localStorage.setItem('ppfExtStrip','x');}catch(_){}s.remove();});
  hero.after(s);
}
function onExtChange(){renderInstallStrip();if(/^#\/welcome/.test(location.hash))renderWelcome();}
setTimeout(renderInstallStrip,1600);

/* ---------- small helpers ---------- */
function ago(t){const ms=Date.now()-(typeof t==='number'?t:Date.parse(t||''));if(!Number.isFinite(ms)||ms<0)return '';const h=Math.floor(ms/3600000);if(h<1){const m=Math.floor(ms/60000);return m<2?'just now':`${m} min ago`;}if(h<24)return `${h}h ago`;const d=Math.floor(h/24);return `${d}d ago`;}
let toastT=0;
function toast(msg){let t=document.getElementById('ppfToast');if(!t){t=document.createElement('div');t.id='ppfToast';t.className='ppf-toast';t.setAttribute('role','status');document.body.appendChild(t);}t.textContent=msg;t.classList.add('is-on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('is-on'),2200);}
async function share(title,url){
  try{if(navigator.share){await navigator.share({title,url});return;}}catch(_){return;}
  try{await navigator.clipboard.writeText(url);toast('Link copied');}catch(_){toast(url);}
}
const signedIn=()=>{try{return typeof currentUser!=='undefined'&&!!currentUser;}catch(_){return false;}};
const findUrl=link=>`${SITE}#/find/${encodeURIComponent(link)}`;
const recKey=link=>link.isText?link.query:link.url; /* V407: a name search is remembered / shared by its words */

/* product name from the link address (better than the word-guesser for display + store search) */
const FILLER=/^(buy|online|at|best|price|prices|in|india|indias|offer|offers|sale|new|latest|with|free|delivery|shop|official|store)$/i;
const UNIT=/^(\d+(?:\.\d+)?)(gb|tb|mb|mah|w|ml|l|kg|g|mm|cm|inch|inches|hz|mp|pcs|pc|ltr|litre|litres)$/i;
const BRANDCASE={iphone:'iPhone',ipad:'iPad',ipod:'iPod',imac:'iMac',macbook:'MacBook',airpods:'AirPods',airtag:'AirTag',oneplus:'OnePlus',playstation:'PlayStation',boat:'boAt',realme:'realme',oppo:'OPPO',vivo:'vivo',iqoo:'iQOO',poco:'POCO',jbl:'JBL',lg:'LG',hp:'HP',asus:'ASUS',msi:'MSI',tcl:'TCL',jiomart:'JioMart'};
function niceWord(w){
  { const bc=BRANDCASE[String(w).toLowerCase()]; if(bc)return bc; }
  if(/^\d+g$/i.test(w))return w.toUpperCase();
  const u=w.match(UNIT);if(u)return u[1]+(/^(gb|tb|mb|mah|w|hz|mp)$/i.test(u[2])?u[2].toUpperCase().replace('MAH','mAh'):u[2].toLowerCase());
  if(/^(tv|ac|hd|uhd|fhd|uv|pc|led|lcd|oled|qled|usb|ssd|hdd|ram|anc|tws|spf|bldc|ips)$/i.test(w))return w.toUpperCase();
  if(/^(ml|kg|gm|mm|cm|ltr)$/i.test(w))return w.toLowerCase();
  if(/^[a-z]+$/.test(w))return w[0].toUpperCase()+w.slice(1);
  if(/^[a-z][a-z0-9]*\d[a-z0-9]*$/i.test(w))return w[0].toUpperCase()+w.slice(1);
  return w;
}
function slugTitle(link){
  let u;try{u=new URL(link.url);}catch(_){return '';}
  const bad=/^(dp|p|gp|product|products|buy|d|aw|s|pd|item|itm\w*|ref=.*|[A-Z0-9]{10}|\d+|p\d+|mp\d+)$/i;
  let best=[];
  u.pathname.split('/').forEach(seg=>{
    let s=seg;try{s=decodeURIComponent(seg.replace(/\+/g,' '));}catch(_){s=seg.replace(/\+/g,' ');}
    if(!s||bad.test(s)||/\.(html?|php|aspx?)$/i.test(s)&&s.split(/[-_ ]/).length<3)return;
    const words=s.replace(/\.(html?|php|aspx?)$/i,'').split(/[-_\s]+/).filter(Boolean);
    if(words.length>best.length)best=words;
  });
  if(best.length<2)return '';
  let words=best.filter(w=>!/^\d{6,}$/.test(w)&&!FILLER.test(w)&&!/^[A-Z0-9]{10}$/.test(w)).map(w=>w.replace(/[^\p{L}\p{N}.%&+']/gu,'')).filter(Boolean);
  /* "the derma co the derma co ..." -> once */
  for(let n=Math.min(4,Math.floor(words.length/2));n>=1;n--){const a=words.slice(0,n).join(' ').toLowerCase(),b=words.slice(n,2*n).join(' ').toLowerCase();if(a===b){words=words.slice(n);break;}}
  return words.slice(0,16).map(niceWord).join(' ').replace(/\s+/g,' ').trim();
}
function searchQuery(title){return title.split(' ').filter(w=>w.length>1||/\d/.test(w)).slice(0,8).join(' ');}
/* category from words when the guesser says "other" */
const CAT_WORDS=[
  ['beauty',/\b(serum|cream|moisturi[sz]er|face ?wash|cleanser|sunscreen|sunblock|spf|lotion|shampoo|conditioner|lipstick|lip ?balm|kajal|eyeliner|mascara|foundation|toner|niacinamide|salicylic|hyaluronic|retinol|ceramide|vitamin c|hair ?oil|body ?wash|perfume|deodorant|skin ?care|hydrating|barrier|face ?mask|scrub|primer|nail)\b/i],
  ['mobiles',/\b(smartphone|mobile phone|iphone|galaxy [asmfz]\d+|redmi|poco|iqoo|vivo [vty]\d+|oppo|realme|oneplus|infinix|tecno|lava|moto g|nord|pixel \d|dimensity|snapdragon [678]|5g)\b/i],
  ['laptops',/\b(laptop|notebook|macbook|chromebook|ultrabook)\b/i],
  ['appliances',/\b(refrigerator|fridge|washing machine|air conditioner|microwave|geyser|water heater|dishwasher|air purifier|water purifier|chimney)\b/i],
  ['electronics',/\b(earbuds|earphones|headphones|headset|speaker|soundbar|smartwatch|smart watch|power ?bank|charger|television|smart tv|monitor|tablet|camera|keyboard|mouse)\b/i],
  ['fashion',/\b(t-?shirt|shirt|jeans|kurta|kurti|saree|dress|shoes|sneakers|sandals|slippers|jacket|hoodie|trousers|track ?pants|shorts|leggings|handbag|backpack|sunglasses|socks)\b/i],
  ['home',/\b(cookware|kadai|pan|pressure cooker|mixer|grinder|kettle|bottle|bedsheet|pillow|mattress|curtain|air fryer|toaster|iron|lamp|towel|container)\b/i]];
function guessCat(text){for(const [c,re] of CAT_WORDS)if(re.test(text))return c;return '';}

/* recently compared (this browser only) */
const RKEY='ppfRecent';
function recentList(){try{const a=JSON.parse(localStorage.getItem(RKEY)||'[]');return Array.isArray(a)?a:[];}catch(_){return [];}}
function saveRecent(item){try{const a=recentList().filter(x=>x.url!==item.url);a.unshift({...item,t:Date.now()});localStorage.setItem(RKEY,JSON.stringify(a.slice(0,8)));}catch(_){}}

/* ---------- catalog helpers ---------- */
function catalogRows(p){
  const info=K.productData(p.id);
  const offers=typeof window.ppCatalogOffersForProduct==='function'?window.ppCatalogOffersForProduct(p.id,info?.data||{}):(K.bestPrice(p).state.offers||[]);
  return offers.map(o=>({store:o.name,url:o.url,price:Number.isFinite(o.price)?o.price:null,inStock:!(o.availability==='out_of_stock'||(o.availability!=='in_stock'&&o.listingStatus==='out_of_stock')),/* 4 Dec 2026: Admin out-of-stock listing too */checkedAt:o.checkedAt||o.updatedAt||'',kind:Number.isFinite(o.price)?'verified':'link',raw:o}));
}
function sortRows(rows){
  return rows.sort((a,b)=>{
    const ah=Number.isFinite(a.price)&&a.inStock!==false?0:1,bh=Number.isFinite(b.price)&&b.inStock!==false?0:1;
    if(ah!==bh)return ah-bh;
    return (a.price??9e15)-(b.price??9e15);
  });
}
/* AI-PLAN Q4 (4 Dec 2026): risk note. cheap = a price not verified by us, under 60% of the other stores' middle price (2+ other stores);
   refurb = refurbished / renewed / open-box title (ppLinkKit.refurb); few = the pasted link's own page has under 10 ratings (rating not borrowed); seller = that page's seller rated under 3.5 / new (extension E.sellerRisk). A risky row is never LOWEST / Buy / "Best you can pay". */
function cheapRow(r,rows){
  if(!r||r.kind==='verified'||r.match==='similar'||!Number.isFinite(r.price)||r.inStock===false)return false;
  const o=(rows||[]).filter(x=>x&&x!==r&&x.match!=='similar'&&Number.isFinite(x.price)&&x.inStock!==false).map(x=>x.price).sort((a,b)=>a-b);
  return o.length>=2&&r.price<o[Math.floor(o.length/2)]*0.6;
}
function riskOf(r,rows){return cheapRow(r,rows)?'cheap':window.ppLinkKit?.refurb(r&&r.title)?'refurb':r&&r.few?'few':r&&r.seller?'seller':'';}
const RISK_TXT={cheap:'Much cheaper than other stores · check seller &amp; variant',refurb:'Refurbished item · other stores sell it new'};
function lowestOf(rows){const pr=rows.filter(r=>Number.isFinite(r.price)&&r.inStock!==false&&!riskOf(r,rows));if(!pr.length)return null;const low=Math.min(...pr.map(r=>r.price));const at=pr.filter(r=>r.price===low);return {price:low,row:at[0],unique:at.length===1,count:pr.length};}
function dealOf(p){
  const b=K.bestPrice(p);if(!Number.isFinite(b.price))return null;
  let a=null;try{const sav=b.state.uniqueLowest&&typeof window.ppOfferSavings==='function'?window.ppOfferSavings(b.state.uniqueLowest):null;a=K.dealAnalysis(p.id,b.price,sav,b.state.inStock?.length||0);}catch(_){}
  return {p,price:b.price,stores:b.stores,a};
}
function topDeals(cat,excludeId,n=4){
  const list=K.productIndex().filter(p=>p.id!==excludeId&&(!cat||p.category===cat)).map(dealOf).filter(Boolean);
  list.sort((x,y)=>(y.a?.score||0)-(x.a?.score||0)||y.stores-x.stores);
  return list.slice(0,n);
}
const CMP_ICON='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="7" height="16" rx="1.5"/><rect x="14" y="4" width="7" height="16" rx="1.5"/></svg>';
function dealCardsHTML(list){
  return `<div class="ppf-deals">${list.map(d=>{const img=K.photoOf(d.p);
    const on=typeof window.ppCmpHas==='function'&&window.ppCmpHas(d.p.id);
    return `<div class="ppf-deal-w"><a class="ppf-deal" href="#/product/${encodeURIComponent(d.p.id)}">
    <span class="ppf-deal-img">${img?`<img src="${H(img)}" alt="" loading="lazy">`:ICON_BOX}</span>
    <span class="ppf-deal-name">${H(d.p.name)}</span>
    <span class="ppf-deal-price"><b>${M(d.price)}</b><small>${d.stores} stores</small></span>
    ${d.a?`<span class="ppf-deal-score is-${H(d.a.tone)}">Deal Score ${d.a.score} · ${H(d.a.label)}</span>`:''}</a>
    <button type="button" class="ppx-btn ppx-btn-soft ppx-pp-cmp ppf-deal-cmp${on?' is-on':''}" data-pc-cmp="${H(d.p.id)}" data-cmp-style="pp" aria-pressed="${on}">${typeof window.ppCmpIcon==='string'?window.ppCmpIcon:CMP_ICON}<span>${on?'Added':'Compare'}</span></button></div>`;}).join('')}</div>`;
}
function recentHTML(exceptUrl){
  const list=recentList().filter(x=>x.url!==exceptUrl).slice(0,4);
  if(!list.length)return '';
  return `<section class="ppf-sec"><div class="ppf-sec-h"><h2>Recently compared</h2><small>On this device</small></div><div class="ppf-recent">${list.map(r=>`<button type="button" class="ppf-rc" data-ppf-open="${H(r.url)}">
    <span class="ppf-rc-img">${r.img?`<img src="${H(r.img)}" alt="" loading="lazy">`:ICON_BOX}</span>
    <span class="ppf-rc-copy"><b>${H(r.name||'Product')}</b><small>${r.store?H(r.store)+' link':''}${r.price?` · Best ${M(r.price)}`:''} · ${H(ago(r.t))}</small></span></button>`).join('')}</div></section>`;
}
function historyHTML(p,current){
  let s=[];try{s=K.lowestSeries(p.id)||[];}catch(_){}
  const now=Date.now(),DAY=86400000;
  const a=s.filter(x=>now-x.time<=60*DAY).map(x=>({t:x.time,p:x.price})).filter(x=>x.t&&x.p>0);
  if(a.length<2)return '';
  if(Number.isFinite(current)&&current>0){const last=a[a.length-1];if(now-last.t>DAY*0.5||last.p!==current)a.push({t:now,p:current});}
  const days=Math.max(1,Math.round((a[a.length-1].t-a[0].t)/DAY));
  return ppHistDraw(a,'<span class="ppf-hist-tag is-ok">Verified retailer checks only</span>',`<p class="ppf-muted ppf-hist-note">Lowest verified price · last ${days} day${days>1?'s':''}. <a class="ppf-link" href="#/product/${encodeURIComponent(p.id)}">Full price history and details →</a></p>`,'section','ppf-card');
}

/* ---------- store rows ---------- */
/* ---------- offers: saving per offer + net effective price (page offers + offers added in Admin) ---------- */
/* V273: a new-user coupon, or a Cuelinks % offer with no max saving stated, is shown but never counted in Net */
const NEWU=/\b(first|1st)\s*(purchase|order|app\s*order|transaction|buy)|\bnew\s*(users?|customers?|members?)\b/i;
function offFlag(o){
  if(!o||!['bank','coupon','giftcard'].includes(o.kind))return null;
  if(o.newu||NEWU.test(o.text||''))return 'new';
  if(o.src==='cuelinks'&&o.pct&&!o.cap&&!o.amount)return 'nocap';
  return null;
}
function offerSave(o,price){
  if(!o||offFlag(o)||!['bank','coupon','giftcard'].includes(o.kind)||!Number.isFinite(price)||price<=0)return null;
  if(o.min&&price<o.min)return null;
  let v=null;
  if(o.pct)v=price*o.pct/100,v=o.cap?Math.min(v,o.cap):v;
  else v=o.amount||o.cap||null;
  if(!v||v>=price*0.5)return null;
  return Math.round(v);
}
function bestOfKind(offers,price,kind){
  let best=null;
  (offers||[]).forEach(o=>{if(o.kind!==kind)return;const v=offerSave(o,price);if(v&&(!best||v>best.save))best={save:v,offer:o};});
  return best;
}
/* net = price - best bank offer - best coupon. A gift card is a separate, extra saving (you buy the card first). */
function netCalc(offers,price){
  const bank=bestOfKind(offers,price,'bank'),coupon=bestOfKind(offers,price,'coupon'),gift=bestOfKind(offers,price,'giftcard');
  return {bank,coupon,gift,save:(bank?bank.save:0)+(coupon?coupon.save:0)};
}
const OFFER_KIND={bank:'Bank offer',emi:'EMI',cashback:'Cashback',exchange:'Exchange',coupon:'Coupon',giftcard:'Gift card',other:'Offer'};
const OFF_SEC=[['giftcard','Gift card offers'],['bank','Bank offers'],['emi','EMI offers'],['coupon','Coupons'],['exchange','Exchange'],['cashback','Cashback'],['other','Other offers']];
function scroller(inner){return `<div class="ppf-sc"><button type="button" class="ppf-sc-b is-prev" data-ppf-sc="-1" aria-label="Previous offers">‹</button><div class="ppf-ocs">${inner}</div><button type="button" class="ppf-sc-b is-next" data-ppf-sc="1" aria-label="More offers">›</button></div>`;}
/* shows the ‹ › buttons only when a row of offers is wider than the box */
function markScrollers(root){(root||document).querySelectorAll('.ppf-sc').forEach(w=>{const s=w.querySelector('.ppf-ocs');if(!s||!s.clientWidth)return;const more=s.scrollWidth>s.clientWidth+4;w.classList.toggle('can-scroll',more);w.classList.toggle('at-start',s.scrollLeft<4);w.classList.toggle('at-end',s.scrollLeft+s.clientWidth>=s.scrollWidth-4);if(!s.dataset.ppfScw){s.dataset.ppfScw=1;s.addEventListener('scroll',()=>{w.classList.toggle('at-start',s.scrollLeft<4);w.classList.toggle('at-end',s.scrollLeft+s.clientWidth>=s.scrollWidth-4);},{passive:true});}});}
if(!window.__ppfScr){window.__ppfScr=1;let rt;window.addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(()=>markScrollers(),150);});}
function offersPanelHTML(offers,price,calc,storeName,fromPage,key,open,cards,pl){
  /* the store's gift card counts for the product price, by the partner's own rule for that brand (giftFor) */
  const gf=!(calc&&calc.gift)&&storeName?giftFor(storeName,price):null,gk=gf?gf.b:null,gkAmt=gf?gf.amt:0,gkSave=gf?gf.save:0;
  /* saving = card/bank + coupon + gift card + PricePulse cashback; card + coupon + bank = plan() (same as the Saving stack) */
  const pc=pl&&pl.calc,cbk=window.ppCashback,cbH=document.querySelector('.ppf-card.ppf-main h1');/* same cashback as the row's "Earn up to ₹X" chip (product name decides the brand rate) */
  const cb=pl&&Number.isFinite(price)&&cbk?cbk.upTo(Number(cbk.amount(storeName||key,price,stackCats[0]||'',{name:cbH?cbH.textContent.trim():'',brand:''}))||0):0;
  const its=pl&&Number.isFinite(price)?[
    pl.card?[H(pl.card.card.replace(/ credit card$/i,'')),pl.card.save]:null,
    pc&&pc.bank&&!pl.dropBank?[`${H(pc.bank.offer.bank||'Bank')} card offer`,pc.bank.save]:null,
    pc&&pc.coupon&&pl.offers?[`Coupon${pc.coupon.offer&&pc.coupon.offer.code?' '+H(pc.coupon.offer.code):''}`,pc.coupon.save]:null,
    pc&&pc.gift?['Gift card offer',pc.gift.save]:gkSave>0?[`Gift card ${M(gkAmt)}`,gkSave]:null,
    cb>0?['PricePulse cashback',cb]:null].filter(x=>x&&x[1]>0):[];
  const tot=its.reduce((t,x)=>t+x[1],0);
  /* v392: no popup - one green line with arrow; click opens Saving stack on this store */
  const kk=[];if((pl&&pl.card&&pl.card.save>0)||(pc&&pc.bank&&pl&&!pl.dropBank&&pc.bank.save>0))kk.push('card');if(pc&&pc.coupon&&pl&&pl.offers)kk.push('coupon');if((pc&&pc.gift&&pc.gift.save>0)||gkSave>0)kk.push('gift card');if(cb>0&&its.some(x=>/cashback/i.test(x[0])))kk.push('cashback');
  const kl=kk.length>1?kk.slice(0,-1).join(', ')+' &amp; '+kk[kk.length-1]:(kk[0]||'card');
  const amt=tot>0?tot:cards&&cards.length?cards[0].save:0;
  if(!(amt>0))return '';
  return `<div class="ppf-off" data-ppf-offkey="${H(key)}"><button type="button" class="ppf-off-go" data-ppf-gostk="${H(key)}"><span class="ppf-off-tx">Save up to <b>${M(amt)}</b> extra with ${tot>0?kl:'card'} offers</span><i aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16"/><path d="M14 6l6 6-6 6"/></svg></i></button></div>`;
}
if(!window.__ppfOffToggle){window.__ppfOffToggle=1;document.addEventListener('click',e=>{
  const gs=e.target.closest&&e.target.closest('[data-ppf-gostk]');if(gs){e.preventDefault();stackPick=gs.dataset.ppfGostk;stkPg=null;gcOpen=null;if(stackRepaint)stackRepaint();if(!openSheet()){const st=document.querySelector('.ppf-stack');if(st){const r=st.getBoundingClientRect();if(r.top<0||r.top>window.innerHeight*.6)st.scrollIntoView({behavior:'smooth',block:'start'});}}return;}/* row line -> Saving stack on this store */
  const cp=e.target.closest&&e.target.closest('[data-ppf-copy]');
  if(cp){e.preventDefault();const c=cp.dataset.ppfCopy;try{navigator.clipboard.writeText(c);}catch(_){}const old=cp.innerHTML;cp.textContent='Copied';setTimeout(()=>{cp.innerHTML=old;},1200);return;}
  const sb=e.target.closest&&e.target.closest('[data-ppf-sc]');
  if(sb){e.preventDefault();const s=sb.parentElement.querySelector('.ppf-ocs');s.scrollBy({left:Number(sb.dataset.ppfSc)*Math.max(220,s.clientWidth*.8),behavior:'smooth'});return;}
});}
/* offers added in Admin (pp_store_offers) */
let adminOffers=null,adminOffersP=null;
function loadAdminOffers(){
  if(adminOffersP)return adminOffersP;
  adminOffersP=(async()=>{try{
    if(typeof supabaseClient==='undefined'||!supabaseClient)return [];
    const r=await supabaseClient.rpc('pp_store_offers_public');
    return r.error||!Array.isArray(r.data)?[]:r.data;
  }catch(_){return [];}})().then(l=>{adminOffers=l;return l;});
  return adminOffersP;
}
/* an offer saved for one category (fashion, beauty, electronics, home, mobiles ...) shows only on products of that kind */
const CAT_RX={electronics:/mobile|phone|laptop|electronic|appliance|\btv|television|audio|headphone|earbud|speaker|camera|computer|tablet|gaming|wearable|smart ?watch/,mobiles:/mobile|phone/,laptops:/laptop|notebook|computer/,appliances:/appliance|refrigerator|fridge|washing|\bac\b|air condition|microwave|kitchen/,fashion:/fashion|cloth|apparel|wear|footwear|shoe|watch|bag|jewel|accessor|\bmen|women|kid|saree|kurta/,beauty:/beauty|skin|hair|makeup|make-up|fragrance|perfume|personal care|grooming|bath|serum|cosmetic|nail|lip/,home:/home|kitchen|furniture|decor|bed|dining|bath/};
function catOk(oc,cats){if(!oc)return true;if(!cats.length)return false;/* kind of product unknown: a category-only coupon is not shown */oc=String(oc).toLowerCase();return cats.some(c=>c.includes(oc)||(CAT_RX[oc]&&CAT_RX[oc].test(c)));}
/* V300: Cuelinks no-code deals (kind 'other') show only on the Coupons pages, never in product-page offers or net price */
function adminOffersFor(store,cats){return normOffers((adminOffers||[]).filter(o=>sameStore(o.store,store)&&catOk(o.category,cats)&&!(o.kind==='other'&&o.source==='cuelinks')));}
function normOffers(list){
  return list
    .map(o=>{const viaCard=o.kind==='coupon'&&/\b(credit|debit)\s*cards?\b/i.test(o.title||'');/* "Rs 500 off using Tata Neu credit cards" needs that card: it is a bank offer */
      return {store:o.store,kind:viaCard?'bank':o.kind,bank:o.bank||(viaCard?(((o.title||'').match(/(?:using|with|on|via)\s+([A-Za-z][A-Za-z ]{1,24}?)\s+(?:bank\s+)?(?:credit|debit)/i)||[])[1]||null):null),pct:o.pct!=null?Number(o.pct):null,amount:o.flat!=null?Number(o.flat):null,cap:o.cap!=null?Number(o.cap):null,min:o.min_order!=null?Number(o.min_order):null,code:o.code||null,text:o.title,src:o.source||'admin',category:o.category||null,till:o.valid_till||null,url:o.url||null};})
    .map((o,i,l)=>o.code&&l.some(x=>x.code&&x.store===o.store&&String(x.code).toUpperCase()===String(o.code).toUpperCase()&&NEWU.test(x.text||''))?{...o,newu:true}:o) /* one title says "first purchase": the code is for new users */
    .filter((o,i,l)=>{if(!o.code)return true;const k=String(o.code).toUpperCase(),sc=x=>(x.src!=='cuelinks'?1e9:0)+(x.pct||0)*1e4+(x.amount||0)+(x.cap||0)/1e3;
      return !l.some((x,j)=>j!==i&&x.code&&x.store===o.store&&String(x.code).toUpperCase()===k&&(sc(x)>sc(o)||(sc(x)===sc(o)&&j<i)));}); // same code twice (Cuelinks sends some codes under 2 titles): keep one
}

/* ---------- V270: card rewards (pp_card_rewards) + "My cards" + Saving stack ---------- */
let cardRewards=null,cardRewardsP=null;
function loadCardRewards(){
  if(cardRewardsP)return cardRewardsP;
  cardRewardsP=(async()=>{try{
    if(typeof supabaseClient==='undefined'||!supabaseClient)return [];
    const r=await supabaseClient.rpc('pp_card_rewards_public');
    return r.error||!Array.isArray(r.data)?[]:r.data;
  }catch(_){return [];}})().then(l=>{cardRewards=l;return l;});
  return cardRewardsP;
}
const MYC='ppMyCards';
function myCards(){try{const a=JSON.parse(localStorage.getItem(MYC)||'[]');return Array.isArray(a)?a:[];}catch(_){return [];}}
function setMyCards(a){try{localStorage.setItem(MYC,JSON.stringify(a));}catch(_){}}
/* V280 (L46): bank = round badge in the bank's colour (same look/size as the store icons). If logos/bank-icons/<slug>.png exists it covers the badge. */
const BANK_C={hdfc:'#004C8F',sbi:'#1C6FB7',axis:'#97144D',icici:'#C2410C',kotak:'#D91A2A',indusind:'#8B1D41',yes:'#1F5FA8',idfc:'#9C1D26',au:'#6B2C91',rbl:'#21409A',hsbc:'#DB0011',amex:'#2671B9',bob:'#E5530F',onecard:'#111827',tata:'#5B2A86',federal:'#1E4E8C',pnb:'#A6192E',standard:'#0473EA',scb:'#0473EA',deutsche:'#0018A8',citi:'#056DAE',idbi:'#00836C',canara:'#0E7BBF',union:'#C8102E',slice:'#5C4BFF',jupiter:'#F26B21',bandhan:'#C8102E',dbs:'#E21836',bank:'#616D66'};
const BANK_T={kotak:'KMB',indusind:'IIB',standard:'SC',scb:'SC',deutsche:'DB',federal:'FED',bob:'BOB',onecard:'ONE',tata:'NEU',canara:'CAN',union:'UBI',bandhan:'BND',jupiter:'JUP',slice:'SLC'};
/* V313: more banks / card issuers / networks (logo file = logos/bank-icons/<slug>.png) */
Object.assign(BANK_C,{boi:'#F37021',bom:'#1B3F8B',central:'#C4161C',iob:'#1C4E9C',indianbank:'#0B3D91',uco:'#1E3A8A',psb:'#0A6B3A',jk:'#00703C',karnataka:'#B5121B',kvb:'#0F4C81',cityunion:'#B4202A',southindian:'#C8102E',tmb:'#0B4EA2',dcb:'#1D3C78',csb:'#00796B',dhanlaxmi:'#7A1F2B',ujjivan:'#0E7C3A',equitas:'#F58220',jana:'#1F7A3E',esaf:'#E31E24',suryoday:'#F7941D',utkarsh:'#6A2C91',saraswat:'#B71C1C',bobcard:'#E5530F',scapia:'#2E1A47',unicard:'#111111',kiwi:'#1E8E3E',paytm:'#002E6E',airtel:'#E40000',niyo:'#2B2D7C',diners:'#004A97',visa:'#1A1F71',mastercard:'#EB001B',rupay:'#097A44',hsbcin:'#DB0011'});
Object.assign(BANK_T,{indianbank:'IB',southindian:'SIB',cityunion:'CUB',karnataka:'KBL',dhanlaxmi:'DLB',ujjivan:'UJV',equitas:'EQT',suryoday:'SSFB',utkarsh:'USFB',saraswat:'SRW',bobcard:'BOB',scapia:'SCP',unicard:'UNI',mastercard:'MC',diners:'DC',airtel:'ATL'});
const BANK_AL={stateofindia:'sbi',state:'sbi',statebank:'sbi',sbicard:'sbi',ofbaroda:'bob',ofindia:'boi',ofmaharashtra:'bom',centralofindia:'central',indianoverseas:'iob',indian:'indianbank',punjabnational:'pnb',punjabandsind:'psb',punjabsind:'psb',jammuandkashmir:'jk',karurvysya:'kvb',tamilnadmercantile:'tmb',americanexpress:'amex',standardchartered:'standard',citibank:'citi',hdfcbank:'hdfc',kotakmahindra:'kotak',aubank:'au',ausmall:'au',idfcfirst:'idfc',yesbank:'yes',dinersclub:'diners',mastercard:'mastercard',master:'mastercard'};
const BANK_S={scb:'standard-chartered',standard:'standard-chartered',bob:'bank-of-baroda',idfc:'idfc-first',tata:'tata-neu',boi:'bank-of-india',bom:'bank-of-maharashtra',central:'central-bank-of-india',iob:'indian-overseas-bank',indianbank:'indian-bank',psb:'punjab-sind',jk:'jk-bank',kvb:'karur-vysya',cityunion:'city-union',southindian:'south-indian',tmb:'tamilnad-mercantile',bobcard:'bob-card',unicard:'uni',diners:'diners-club'};
function bankCode(k){if(!k)return '';const al=Object.keys(BANK_AL).sort((x,y)=>y.length-x.length).find(x=>k.startsWith(x));
  if(al&&BANK_AL[al]&&!(k.startsWith('bobcard')))return BANK_AL[al];
  return Object.keys(BANK_C).filter(x=>x!=='bank').sort((x,y)=>y.length-x.length).find(x=>k.startsWith(x))||'';}
function bankBadge(b){
  const raw=String(b||'').replace(/bank/ig,'').trim();const k=raw.toLowerCase().replace(/[^a-z]/g,'');
  const c=bankCode(k);
  const slug=c?(BANK_S[c]||c):(k||'bank');
  const t=(BANK_T[c]||(raw.slice(0,4)||'₹')).toUpperCase();
  return `<i class="ppf-bk ppf-bkc${t.length>3?' is-l':''}" style="--bk:${c?BANK_C[c]:'#5B655F'}" aria-hidden="true"><em>${H(t)}</em><img src="logos/bank-icons/${H(slug)}.png" alt="" loading="lazy" onerror="this.remove()" onload="this.parentNode.classList.add('has-img')"></i>`;
}
/* V308: bank info for the credit-card style bank offer (colour, logo file slug, short name) */
function bankKey(b){
  const raw=String(b||'').replace(/bank/ig,'').trim();const k=raw.toLowerCase().replace(/[^a-z]/g,'');
  const c=bankCode(k);
  const slug=c?(BANK_S[c]||c):(k||'');
  return {c,slug,col:c?BANK_C[c]:'',name:raw?raw.replace(/\s+/g,' '):''};
}
/* every card's best reward on this store (store row beats the "*" any-online row); sorted by ₹ back */
function cardsFor(store,pay,skipBank){
  if(!Array.isArray(cardRewards)||!Number.isFinite(pay)||pay<=0)return [];
  const by=new Map();
  cardRewards.forEach(c=>{if(c.store!=='*'&&!sameStore(c.store,store))return;if(skipBank&&normStore(c.bank)===normStore(skipBank))return;const cur=by.get(c.card);if(!cur||(cur.store==='*'&&c.store!=='*'))by.set(c.card,c);});
  return [...by.values()].map(c=>{let v=pay*Number(c.pct)/100;if(c.cap)v=Math.min(v,Number(c.cap));return {...c,save:Math.round(v),own:c.store!=='*'};})
    .filter(c=>c.save>0).sort((a,b)=>b.save-a.save||(b.own-a.own));
}
/* best card for the shopper: one of "My cards" if any are picked, else the best card overall */
function bestCard(store,pay,skipBank){const l=cardsFor(store,pay,skipBank);const mine=myCards();if(mine.length){return l.find(c=>mine.includes(c.card))||null;}return l[0]||null;}
const CAP_P={month:'a month',quarter:'a quarter',statement:'a statement',year:'a year',order:'an order'};
function cardRowHTML(c){
  const mine=myCards().includes(c.card);
  return `<div class="ppf-cr${mine?' is-mine':''}">${bankBadge(c.bank)}<span class="ppf-cr-n"><b>${H(c.card)}</b><small title="${H(c.note||'')}">${H(c.note||'')}${c.cap&&!/up to/i.test(c.note||'')?` · max ${M(c.cap)} ${CAP_P[c.cap_period]||''}`:''}</small></span><span class="ppf-cr-v"><b>-${M(c.save)}</b><em>${Number(c.pct)}% ${c.reward==='points'?'points':'back'}</em></span></div>`;
}
/* V273: one card pays the bill. A bank offer needs that bank's card, so a card reward can only add to it from the same bank.
   Two ways are tried: (A) bank offer + coupon + same-bank card reward, (B) coupon + best card reward, no bank offer. The bigger one wins. */
function sameBank(a,b){const x=normStore(a).replace(/bank$/,''),y=normStore(b).replace(/bank$/,'');return !!x&&!!y&&(x.startsWith(y)||y.startsWith(x));}
function plan(store,price,all){
  const calc=netCalc(all,price),cpn=calc.coupon?calc.coupon.save:0,mine=myCards(),gift=calc.gift?calc.gift.save:0;
  let A=null;
  if(calc.bank){
    const ob=calc.bank.offer,pay=price-calc.save;
    const l=/cashback/i.test(ob.text||'')||!['admin','cuelinks'].includes(ob.src)?[]:cardsFor(store,pay,null).filter(c=>sameBank(c.bank,ob.bank)); /* a bank offer read from the store page often already is the card's cashback */
    const c=(mine.length?l.find(x=>mine.includes(x.card)):l[0])||null;
    A={offers:calc.save,card:c,pay,dropBank:false};
  }
  const payB=price-cpn,cB=bestCard(store,payB,null);
  const B={offers:cpn,card:cB,pay:payB,dropBank:!!calc.bank};
  const tot=x=>x.offers+(x.card?x.card.save:0);
  const best=!A||tot(B)>tot(A)?B:A;
  return {calc,gift,...best,total:tot(best),final:price-tot(best)-gift,listPay:payB};
}
/* adds offer panel, net price and the "Save ₹X more" line to each row */
function decorateRows(rows,ownOffers,srcRow,cats,snOf){
  let srcHasPanel=false;
  const out=rows.map(r=>{
    const own=srcRow&&r===srcRow?ownOffers:[];
    const all=own.concat(adminOffersFor(r.store,cats));
    const priced=Number.isFinite(r.price)&&r.inStock!==false;
    const pl=priced?plan(r.store,r.price,all):null;
    const calc=pl&&all.length?pl.calc:null;
    const card=pl?pl.card:null,gift=pl?pl.gift:0;
    const extra=pl?gift+pl.total-(calc?calc.save:0):0;
    if(!all.length&&!card)return r;
    if(r===srcRow&&all.length)srcHasPanel=true;
    const sn=snOf(r);
    return {...r,all,net:calc&&calc.save?{save:calc.save}:null,more:extra>0?{save:extra,gift:!!gift,card:!!card}:null,plan:pl,
      offHTML:offersPanelHTML(all,priced?r.price:NaN,calc,sn,r===srcRow&&own.length>0,r.store,r===srcRow,pl?cardsFor(r.store,pl.listPay,null).slice(0,6):[],pl)};
  });
  return {rows:out,srcHasPanel};
}
/* Saving stack: side panel for one store (the lowest priced row) */
let stackPick=null,stackCats=[],stkPg=null;
function stkTicketHTML(o,price){
  const v=offerSave(o,price);
  const title=(o.kind==='coupon'?'Coupon':o.bank?o.bank+(o.kind==='bank'?' card offer':''):OFFER_KIND[o.kind]||'Offer').toUpperCase();
  let amt='',un='OFF';
  if(v)amt=M(v);else if(o.pct&&['bank','coupon'].includes(o.kind))amt=o.pct+'%';else if(o.cap||o.amount){amt=M(o.cap||o.amount);un=o.amount&&!o.cap?'OFF':'UP TO';}
  const fl=offFlag(o),flag=fl==='new'?'New users only':fl==='nocap'?'Max saving not stated':'';
  const code=o.code?`<div class="ppf-tk2-c"><b>${H(o.code)}</b><button type="button" data-ppf-copy="${H(o.code)}">Copy code</button></div>`:'';
  return `<div class="ppf-tk2"><div class="ppf-tk2-l"><span class="ppf-tk2-t">${H(title)}</span><p>${H(o.text||'')}</p>${code}${flag?`<em class="ppf-tk2-f">${flag}</em>`:''}</div>${amt?`<div class="ppf-tk2-r"><b>${amt}</b><em>${un}</em></div>`:''}</div>`;
}
/* 4 Dec 2026: "EMI real cost" button (deal-tools-v1.js opens the calculator) goes in with "Open store" in one go, so it does not pop in late */
const EMI_BTN='<div class="ppdt"><button type="button" data-dt="emi" aria-expanded="false">EMI real cost</button></div>';
function stackHTML(rows){
  const pr=rows.filter(r=>Number.isFinite(r.price)&&r.inStock!==false);
  if(!pr.length||!Array.isArray(cardRewards))return '';
  const P=x=>x.plan||plan(x.store,x.price,adminOffersFor(x.store,stackCats));
  const safe=pr.filter(x=>!riskOf(x,rows)),lo=(safe.length?safe:pr).slice().sort((a,b)=>P(a).final-P(b).final)[0];
  const r=(stackPick&&pr.find(x=>sameStore(x.store,stackPick)))||lo;
  const pl=P(r),calc=pl.calc,bc=pl.card,final0=pl.final;
  /* 30 Nov 2026: "Best you can pay" also counts the store gift card (bought for the product price, by the partner's own rule = giftFor) */
  const sLab=storeLabel(r.store),xgf=!(calc&&calc.gift)?giftFor(sLab,r.price):null,xgSave=xgf?xgf.save:0;
  const final=Math.max(0,final0-xgSave);
  /* 4 Dec 2026 (Q3 EMI): what each saving does on EMI, for deal-tools-v1.js "EMI real cost" (coupon + gift card stay; bank offer goes unless its text says EMI; card reward goes) */
  const emiTx=(r.all||[]).filter(o=>o.kind==='emi'||/no[\s-]?cost\s*emi/i.test(o.text||'')).map(o=>o.text||'').join(' | ');
  const ncM=(emiTx.match(/\d{1,2}(?=\s*(?:months?|mo)\b)/gi)||[]).map(Number).filter(n=>n>=3&&n<=36);
  const bkOn=calc.bank&&!pl.dropBank,bkTx=bkOn?(calc.bank.offer.text||''):'';
  const emiD={best:Math.round(final),cpn:calc.coupon&&pl.offers?Math.round(calc.coupon.save):0,
    bank:bkOn?{save:Math.round(calc.bank.save),name:calc.bank.offer.bank||'bank',emi:/\bemi\b/i.test(bkTx)&&!/(not|excluding|except)[^.|]{0,30}\bemi\b|non[\s-]?emi/i.test(bkTx)}:null,
    card:bc?{save:Math.round(bc.save),name:bc.card.replace(/ credit card$/i,'')}:null,
    gs:Math.round((calc.gift?calc.gift.save:0)+xgSave),ga:xgf&&xgSave>0?Math.round(xgf.amt):0,
    nc:/no[\s-]?cost/i.test(emiTx),ncMax:ncM.length?Math.max(...ncM):0};
  const cards=cardsFor(r.store,pl.listPay,null);const mine=myCards();
  const shown=mine.length?cards.filter(c=>mine.includes(c.card)).concat(cards.filter(c=>!mine.includes(c.card))):cards;
  const tabSorted=pr.slice().sort((a,b)=>P(a).final-P(b).final).slice(0,9);
  const tabShort=storeShort;
  const tabBtn=x=>`<button type="button" role="tab" data-ppf-stk="${H(x.store)}" title="${H(storeLabel(x.store))}" aria-selected="${x===r}"${x===r?' class="is-on"':''}>${H(tabShort(storeLabel(x.store)))}</button>`;
  let tabs='';
  if(pr.length>1&&tabSorted.length<=3)tabs=`<div class="ppf-stk-tabs" role="tablist">${tabSorted.map(tabBtn).join('')}</div>`;
  else if(pr.length>1){const np=Math.ceil(tabSorted.length/3);let pg=stkPg!=null?stkPg:Math.floor(Math.max(0,tabSorted.indexOf(r))/3);pg=Math.max(0,Math.min(np-1,pg));
    const pages=[];for(let i=0;i<np;i++)pages.push(`<div class="ppf-stk-pg">${tabSorted.slice(i*3,i*3+3).map(tabBtn).join('')}</div>`);
    tabs=`<div class="ppf-stk-tabs has-pg" role="tablist" data-pgs="${np}" data-pg="${pg}"><div class="ppf-stk-view"><div class="ppf-stk-track" style="transform:translateX(-${pg*100}%)">${pages.join('')}</div></div><button type="button" class="ppf-stk-pgbtn${pg>=np-1?' is-back':''}" data-ppf-pg aria-label="${pg>=np-1?'Back to first stores':'More stores'}" title="${pg>=np-1?'Back':'More stores'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></div>`;}
  const offs=(r.all||[]).filter(o=>o.kind!=='giftcard').sort((a,b)=>(offerSave(b,r.price)||0)-(offerSave(a,r.price)||0));
  const topOff=(calc.coupon&&pl.offers&&offs.find(o=>o===calc.coupon.offer))||offs[0];
  const offsec=offs.length?`<div class="ppf-stk-s ppf-stk-offs"><div class="ppf-stk-sh"><h3>Coupons and bank offers</h3>${offs.length>1?`<button type="button" class="ppf-addc" data-ppf-vall="offers" data-store="${H(r.store)}">View all (${offs.length})</button>`:''}</div>${stkTicketHTML(topOff,r.price)}</div>`:'';
  return `<aside class="ppf-stack" aria-label="Saving stack" data-store="${H(storeLabel(r.store))}" data-price="${r.price}" data-emi="${H(JSON.stringify(emiD))}">
    <div class="ppf-stk-h"><b>Saving stack</b></div>${tabs}
    <div class="ppf-stk-best"><span>Best you can pay${final<r.price?' <i class="ppf-stk-aft">after savings</i>':''}</span><div class="ppf-stk-pr"><b>${M(final)}</b>${window.ppCashback?window.ppCashback.span(r.store,r.price,stackCats[0]||'','stack'):''}</div>${final<r.price?`<small class="ppf-stk-lp">Store price ${M(r.price)}</small>`:''}<small>${[calc.coupon&&pl.offers?`coupon -${M(calc.coupon.save)}`:'',calc.bank&&!pl.dropBank?`${H(calc.bank.offer.bank||'bank')} card offer -${M(calc.bank.save)}`:'',calc.gift?`gift card -${M(calc.gift.save)}`:'',bc?`${H(bc.card.replace(/ credit card$/i,''))} -${M(bc.save)}`:'',xgSave>0?`gift card -${M(xgSave)}`:''].filter(Boolean).join(' · ')||'No extra savings found'}</small>${calc.bank&&!pl.dropBank&&!pl.card?`<small class="ppf-stk-why">This price needs a ${H(calc.bank.offer.bank||'bank')} card. The card rewards below are other ways to pay, not extra on top.</small>`:''}${pl.dropBank?`<small class="ppf-stk-why">Paying with this card saves more than the ${H(calc.bank.offer.bank||'bank')} offer, so that offer is left out.</small>`:''}</div>
    ${offsec}
    ${calc.gift?`<div class="ppf-stk-s ppf-stk-gc"><h3>Gift card</h3><div class="ppf-cr">${bankBadge('GC')}<span class="ppf-cr-n"><b>${H(storeLabel(r.store))} gift card</b><small>${H(calc.gift.offer.text||'')}</small></span><span class="ppf-cr-v"><b>-${M(calc.gift.save)}</b><em>${calc.gift.offer.pct?calc.gift.offer.pct+'% off':''}</em></span></div></div>`:stkGiftRow(r)}
    <div class="ppf-stk-s ppf-stk-cards"><div class="ppf-stk-sh"><h3>Card rewards</h3><span class="ppf-hb"><button type="button" class="ppf-addc" data-ppf-cards>${mine.length?`My cards (${mine.length})`:'+ Add card'}</button>${shown.length>3?`<button type="button" class="ppf-addc" data-ppf-vall="cards" data-total="${shown.length}" data-store="${H(r.store)}">View all (${shown.length})</button>`:''}</span></div>
      ${shown.length?shown.slice(0,10).map((c,i)=>i<3?cardRowHTML(c):cardRowHTML(c).replace('class="ppf-cr','class="ppf-cr is-fit-off')).join(''):'<p class="ppf-muted">No card rewards for this store yet.</p>'}</div>
    <p class="ppf-off-note">Card rewards come after you pay and follow each bank's limits. Rates are taken from the banks' pages and can change.</p>
  </aside>`;
}
/* Saving stack gift row: the store's gift card brand from the Gift cards page list (online brands only). No brand = no row. Extra saving, never counted in "Best you can pay". */
let gcOpen=null,gcPm='',gcCtx=null;const gcQres={};
/* 3 Dec 2026 (user): ONE gift card rule for the store-row line, "Best you can pay" and the gift box, on the Price check page and the product
   page: the card is bought for the product price by the partner's own rule for that brand (ppGiftKit.amt: min / max / fixed amounts, same
   as the Gift cards page) at the partner's own % (ppGiftKit.fresh, asked once per brand; a changed % repaints through "ppf-gifts").
   The saving counts only for the part of the card this product uses. */
const gcSynced=new Set(),gcPick={},gcPk=(b,price)=>b.id+'|'+Math.round(price);
/* the amount the user typed in the gift box for this product price (allowed ones only), else the product's own amount */
function giftAmt(b,price){const k=window.ppGiftKit,v=gcPick[gcPk(b,price)];return v&&k.ok(b,v)?v:k.amt(b,price);}
function gcSync(b){const k=window.ppGiftKit;if(!k||!k.fresh||gcSynced.has(b.id))return;gcSynced.add(b.id);
  Promise.resolve(k.fresh(b)).then(ch=>{if(ch)window.dispatchEvent(new Event('ppf-gifts'));}).catch(()=>{});}
function giftFor(store,price){
  const k=window.ppGiftKit;if(!k||!Number.isFinite(price)||!(price>0))return null;k.warm();
  const b=k.forStore(store);if(!b)return null;gcSync(b);
  const pct=Number(k.pct(b.user_disc))||0,amt=giftAmt(b,price),save=Math.round(Math.min(amt,Math.round(price))*pct/100);
  return {b,pct,amt,save};
}
const gcM2=n=>'₹'+Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const gcR2=n=>Math.round(n*100)/100;
/* 3 Dec 2026 (user): the same box and the same order as the Buy card on the gift card page: card amount on top (it starts as the product's
   amount and can be changed here, e.g. to what is left after a bank offer), wallet switch under it, then PRICE DETAILS with Net saving.
   "Buy" opens the brand page with that amount filled in, where the same order continues. How-to-use steps live on the brand page. */
function stkGiftPanel(b,r){
  const k=window.ppGiftKit,F0=giftAmt(b,r.price),key=b.id+'|'+F0;let res=gcQres[key];
  if(res===undefined){gcQres[key]='load';res='load';k.quote(b,r.price,F0).then(q=>{gcQres[key]=q||'fail';gcRedraw();});}
  let inner;
  const ok=res&&res.methods?res.methods.filter(m=>m.available):[];
  if(res==='load')inner='<p class="ppf-gcx-ld is-ld">Working out your price…</p>';
  else if(!ok.length)inner='<p class="ppf-gcx-ld">Prices for this amount will show here soon.</p>';
  else{
    const best=ok.reduce((a,m)=>Number(m.pay)<Number(a.pay)?m:a,ok[0]),sel=ok.find(m=>m.method===gcPm)||best;
    const F=Number(res.amount),bp=Number(best.pay),sp=Number(sel.pay),disc=gcR2(F-bp),fee=gcR2(sp-bp),save=gcR2(F-sp),pc=x=>(Math.round(x/F*1000)/10).toString();
    inner=`<div class="ppg-k">PRICE DETAILS</div>
    <div class="ppg-sum"><div><span>Gift card value</span><b>${M(F)}</b></div><div><span>Gift card discount${disc>0?` <em>${pc(disc)}% off</em>`:''}</span><b class="is-g">${disc>0?'− '+gcM2(disc):'₹0'}</b></div>${fee>0?`<div><span>Convenience fee</span><b>+ ${gcM2(fee)}</b></div>`:''}<div class="is-tot"><span>You pay</span><b>${gcM2(sp)}</b></div>
      <p class="${save>0?'is-g':''}">${save>0?`Net saving ${gcM2(save)} (${pc(save)}%).`:'You pay the card value.'}</p></div>
    ${res.sdk?'':`<div class="ppf-gcx-k">PAY WITH</div>
    <div class="ppf-gcx-pm">${res.methods.map(m=>{if(!m.available)return `<span class="off"><b>${H(m.label)}</b><small>Not available</small><i>—</i></span>`;const f=gcR2(Number(m.pay)-bp);
      return `<button type="button" class="no-lift${m.method===sel.method?' on':''}" data-ppf-gcpm="${H(m.method)}"><b>${H(m.label)}</b><small>${f>0?'+'+gcM2(f)+' fee':'No fee'}${m.method===best.method&&ok.length>1?' · Best':''}</small><i>${M(m.pay)}</i></button>`;}).join('')}</div>`}
    <a class="ppg-pay" data-ppf-gcbuy href="${H(k.buyHash(b,F))}">${res.sdk?`Buy for ${gcM2(sp)} <span aria-hidden="true">→</span>`:'Buy gift card <em>Opens soon</em>'}</a>`;
  }
  return `<div class="ppf-gcx-b" id="ppfGcx"><label class="ppf-gcx-amt"><span>Gift card amount</span><span class="ppf-gcx-in"><i>₹</i><input type="text" inputmode="numeric" autocomplete="off" aria-label="Gift card amount" aria-describedby="ppfGcxMsg" value="${F0.toLocaleString('en-IN')}" style="width:${F0.toLocaleString('en-IN').length+.6}ch" data-ppf-gcamt></span></label>
    <div class="ppf-gcx-mm" id="ppfGcxMsg">${H(k.hint(b))}</div>${k.walRow()}${inner}</div>`;
}
/* typing in the amount box: only allowed amounts count. The gift box redraws after a short pause (the cursor stays in the box); "Best you can
   pay" and the store rows follow when the box is left. "Buy" always goes by what the box shows at that moment. */
let gcAmtT=0,gcAmtV=0,gcDirty=false,gcBuyAt=0,gcY=null;
function gcAmtFlush(){clearTimeout(gcAmtT);gcAmtT=0;if(gcAmtV&&gcCtx){gcPick[gcPk(gcCtx.b,gcCtx.r.price)]=gcAmtV;gcDirty=true;}gcAmtV=0;}
function gcAmtMsg(inp){
  if(!gcCtx)return 0;const b=gcCtx.b,k=window.ppGiftKit,msg=document.getElementById('ppfGcxMsg'),buy=document.querySelector('.ppf-stack [data-ppf-gcbuy]');
  const raw=String(inp.value).replace(/[^\d]/g,''),v=Number(raw),er=raw?k.err(b,v):'';
  if(raw&&inp.value!==v.toLocaleString('en-IN'))inp.value=v.toLocaleString('en-IN');
  inp.style.width=(Math.max(1,inp.value.length)+.6)+'ch';/* the box is as wide as the number, so ₹ stays next to it */
  if(msg){msg.textContent=er||k.hint(b);msg.classList.toggle('is-err',!!er);}
  if(buy)buy.classList.toggle('is-off',!raw||!!er);
  return raw&&!er?v:0;
}
function gcAmtIn(inp){
  clearTimeout(gcAmtT);gcAmtT=0;gcAmtV=0;const v=gcAmtMsg(inp);
  if(!v||v===giftAmt(gcCtx.b,gcCtx.r.price))return;
  gcAmtV=v;gcAmtT=setTimeout(()=>{gcAmtFlush();gcRedraw();},350);
}
function gcAmtOut(){
  setTimeout(()=>{if(Date.now()-gcBuyAt<1500)return;/* "Buy" is being pressed: the page changes, nothing to repaint */
    const ae=document.activeElement;if(ae&&ae.matches&&ae.matches('[data-ppf-gcamt]'))return;/* the box was only redrawn (the old one "lost focus"): still typing */
    gcAmtFlush();if(gcDirty){gcDirty=false;window.dispatchEvent(new Event('ppf-gifts'));return;}
    const i=document.querySelector('.ppf-stack [data-ppf-gcamt]');/* an amount that is not allowed was left in the box: back to the one in use */
    if(i&&gcCtx&&document.activeElement!==i&&Number(String(i.value).replace(/[^\d]/g,''))!==giftAmt(gcCtx.b,gcCtx.r.price))gcRedraw();},200);
}
let gcSc=false;
/* open gift card: scroll the gift row to the top of whatever scrolls (the stack box on desktop, else the page under the sticky header), so the dark card moves up and the details are in view. Runs once the price has loaded (the panel grows then). */
function gcScroll(){
  const el=document.querySelector('.ppf-stack .ppf-stk-gc');if(!el)return;
  let s=el.parentElement;
  while(s&&s!==document.body&&s!==document.documentElement){const o=getComputedStyle(s).overflowY;if((o==='auto'||o==='scroll')&&s.scrollHeight>s.clientHeight+1)break;s=s.parentElement;}
  if(s&&s!==document.body&&s!==document.documentElement){s.scrollTo({top:Math.max(0,s.scrollTop+el.getBoundingClientRect().top-s.getBoundingClientRect().top-8),behavior:'smooth'});return;}
  const hd=document.querySelector('.site-header'),off=hd?Math.round(hd.getBoundingClientRect().height):64;
  window.scrollTo({top:Math.max(0,el.getBoundingClientRect().top+window.scrollY-off-12),behavior:'smooth'});
}
function gcRedraw(){
  const el=document.querySelector('.ppf-stack .ppf-stk-gc');if(!el||!gcCtx)return;
  const h=el.querySelector('[data-ppf-gc]');if(!h||h.dataset.ppfGc!==gcCtx.b.id)return;
  const ae=document.activeElement,typing=ae&&ae.matches&&ae.matches('[data-ppf-gcamt]')&&el.contains(ae)?ae.value:null;
  /* 3 Dec 2026: the box stays where the user has it. A new amount shows "Working out your price…" for a moment (a shorter box, so the
     scroll moved back and the box "came down" by itself): the place is kept until the price is in (gcY). */
  const st=el.closest('.ppf-stack'),sy=gcY?gcY[0]:(st?st.scrollTop:0),wy=gcY?gcY[1]:window.scrollY;
  el.outerHTML=stkGiftRow(gcCtx.r);
  gcY=gcOpen&&document.querySelector('.ppf-stack .ppf-gcx-ld.is-ld')?[sy,wy]:null;
  if(st&&st.scrollTop!==sy)st.scrollTop=sy;if(Math.abs(window.scrollY-wy)>1)window.scrollTo(0,wy);
  if(typing!==null){const i=document.querySelector('.ppf-stack [data-ppf-gcamt]');if(i){i.value=typing;i.focus({preventScroll:true});try{i.setSelectionRange(typing.length,typing.length);}catch(_){}gcAmtMsg(i);}}
  if(gcSc&&gcOpen&&!document.querySelector('.ppf-stack .ppf-gcx-ld.is-ld')){gcSc=false;requestAnimationFrame(gcScroll);}
}
window.addEventListener('hashchange',()=>{gcOpen=null;});
/* Saving stack gift row: the store's gift card brand from the Gift cards page list (online brands only). No brand = no row. Tap = details open right here (pp_gift_quote); "Buy gift card" goes to the brand page. Extra saving, never counted in "Best you can pay". */
function stkGiftRow(r){
  const k=window.ppGiftKit;if(!k)return '';k.warm();
  const b=k.forStore(storeLabel(r.store));if(!b)return '';
  gcCtx={r,b};const open=gcOpen===b.id;
  return `<div class="ppf-stk-s ppf-stk-gc"><div class="ppf-stk-sh"><h3>Gift cards</h3></div><div class="ppf-gcx${open?' is-open':''}"><button type="button" class="ppf-cr ppf-gcrow ppf-gcx-h no-lift" data-ppf-gc="${H(b.id)}" aria-expanded="${open}" aria-controls="ppfGcx" aria-label="${H(b.name)} gift card, up to ${k.pct(b.user_disc)}% off. Show details"><span class="ppf-gc-art"><img src="${H(b.thumb_url||'')}" alt="" loading="lazy" onerror="this.parentNode.hidden=true"></span><span class="ppf-cr-n"><b>${H(storeLabel(r.store))} gift card</b><small>Extra saving. Buy first, then pay.</small></span><span class="ppf-cr-v"><i>up to</i><b>${k.pct(b.user_disc)}%</b><em>off</em></span><span class="ppg-go ppf-gcx-chev" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></span></button>${open?stkGiftPanel(b,r):''}</div></div>`;
}
function cardsPickerHTML(){
  const names=[...new Map((cardRewards||[]).map(c=>[c.card,c])).values()].sort((a,b)=>a.bank.localeCompare(b.bank)||a.card.localeCompare(b.card));
  const mine=myCards();
  return `<div class="ppf-cp" role="dialog" aria-modal="true" aria-label="Your cards"><div class="ppf-cp-in">
    <div class="ppf-cp-h"><b>Which cards do you have?</b><button type="button" data-ppf-cpx aria-label="Close">×</button></div>
    <p class="ppf-muted">We show savings for your cards first. Saved only on this device.</p>
    <div class="ppf-cp-l">${names.map(c=>`<label class="ppf-cp-i">${bankBadge(c.bank)}<span>${H(c.card)}</span><input type="checkbox" value="${H(c.card)}"${mine.includes(c.card)?' checked':''}></label>`).join('')}</div>
    <div class="ppf-cp-f"><button type="button" class="ppf-act" data-ppf-cpclear>Clear</button><button type="button" class="ppx-btn ppx-btn-primary" data-ppf-cpok>Done</button></div>
  </div></div>`;
}
/* 30 Nov 2026: no blink - the store list is only rebuilt when its HTML really changed (live checks repaint many times a second) */
function setRowsHTML(box,html){if(!box)return;if(box._ppH===html)return;box._ppH=html;
  if(!box.firstChild){box.innerHTML=html;}else{const t=document.createElement('div');t.innerHTML=html;ppMorph(box,t);}
  if(box.hasAttribute('data-ppf-rows'))ppLimitRows(box);}
/* 30 Nov 2026: Price Check store list = 5 stores, "See all N stores" opens the rest inside the same box (scrolls), so the page height stays and the Saving stack lines up */
const PP_ROWS_MAX=5;
function ppLimitRows(rb){
  if(!rb||!rb.isConnected||!rb.closest('#ppfResult'))return;
  const rows=[...rb.querySelectorAll('li.ppf-row')];let btn=rb.nextElementSibling&&rb.nextElementSibling.classList.contains('ppf-rows-all')?rb.nextElementSibling:null;
  if(rows.length<=PP_ROWS_MAX){rb.classList.remove('ppf-lim','is-all');btn&&btn.remove();return;}
  if(!rb.classList.contains('is-all'))rb.classList.add('ppf-lim');
  if(!btn){btn=document.createElement('button');btn.type='button';btn.className='ppf-rows-all';btn.setAttribute('data-ppf-rowsall','');rb.after(btn);}
  const open=rb.classList.contains('is-all'),hid=rows.slice(PP_ROWS_MAX);
  const lg=hid.map(r=>{const im=r.querySelector('.ppf-logo img');return im&&im.getAttribute('src')?`<i><img src="${H(im.getAttribute('src'))}" alt=""></i>`:'';}).filter(Boolean).slice(0,4).join('');
  const chev=`<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${open?'M6 15l6-6 6 6':'M6 9l6 6 6-6'}"/></svg>`;
  const html=open?`<b>Show less</b>${chev}`:`${lg?`<span class="ppf-ra-lg">${lg}</span>`:''}<b>See ${hid.length} more store${hid.length>1?'s':''}</b>${chev}`;
  if(btn._ppH!==html){btn._ppH=html;btn.innerHTML=html;}
}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-ppf-rowsall]');if(!b)return;e.preventDefault();const rb=b.previousElementSibling;if(!rb)return;
  const ol=rb.querySelector('ol.ppf-rows');
  if(rb.classList.contains('is-all')){rb.classList.remove('is-all');if(ol)ol.scrollTop=0;}
  else{const ok=ol&&ol.offsetHeight>0;if(ok)rb.style.setProperty('--pp-lim-h',ol.offsetHeight+'px');rb.classList.add('is-all');
    const nx=ol&&ol.querySelectorAll('li.ppf-row')[PP_ROWS_MAX];if(nx)requestAnimationFrame(()=>ol.scrollTo({top:nx.getBoundingClientRect().top-ol.getBoundingClientRect().top+ol.scrollTop-8,behavior:'smooth'}));}/* box keeps the height of the 5 shown stores; it scrolls by itself to the newly shown stores */
  ppLimitRows(rb);});
/* no blink: rows that are the same stay in place; a changed row is updated inside (only the changed text / part); new stores are added - the list grows step by step */
function ppKey(n){if(n.nodeType!==1)return '#'+n.nodeType;const a=n.matches('li')&&n.querySelector('a[data-ppf-store]');return a?'S:'+String(a.dataset.ppfStore).toLowerCase().replace(/[^a-z0-9]/g,''):'E:'+n.tagName+'.'+n.getAttribute('class');}
function ppSame(o,n){if(o.isEqualNode(n))return true;
  if(o.classList&&o.classList.contains('pp-cb')&&n.classList.contains('pp-cb')&&o.dataset.cbS===n.dataset.cbS&&o.dataset.cbP===n.dataset.cbP&&o.dataset.cbC===n.dataset.cbC)return true;/* cashback chip filled later by its own script */
  return false;}
function ppMorph(oldP,newP){
  const olds=[...oldP.childNodes],news=[...newP.childNodes],used=new Set(),keep=[];
  const take=k=>{const i=olds.findIndex((o,j)=>!used.has(j)&&ppKey(o)===k);if(i<0)return null;used.add(i);return olds[i];};
  news.forEach(n=>{const o=take(ppKey(n));let node=n;
    if(o&&o.nodeType===3&&n.nodeType===3){if(o.data!==n.data)o.data=n.data;node=o;}
    else if(o&&o.nodeType===1&&n.nodeType===1&&o.tagName===n.tagName){
      if(!ppSame(o,n)){
        if(o.tagName==='IMG'||o.tagName==='svg'||o.tagName==='SVG'){if(o.outerHTML!==n.outerHTML)node=n;else node=o;}
        else{[...o.attributes].forEach(at=>{if(!n.hasAttribute(at.name)&&!(at.name==='data-done'||at.name==='data-cb-n'))o.removeAttribute(at.name);});[...n.attributes].forEach(at=>{if(o.getAttribute(at.name)!==at.value)o.setAttribute(at.name,at.value);});ppMorph(o,n);node=o;}
      }else node=o;}
    else if(o&&o.nodeType===n.nodeType&&o.nodeType!==1&&o.nodeType!==3)node=o;
    keep.push(node);});
  olds.forEach(o=>{if(!keep.includes(o))o.remove();});
  let ref=oldP.firstChild;
  keep.forEach(node=>{if(node===ref){ref=ref.nextSibling;}else oldP.insertBefore(node,ref);});
}
/* 30 Nov 2026: Price Check on desktop = product page layout: the Saving stack sits only next to the product + store list; price history and everything below it get the full width (own card under the list) */
function ppSplitFind(out){
  if(!out||out.id!=='ppfResult'||window.innerWidth<1100)return;
  const m=out.querySelector(':scope>.ppf-main'),rb=m&&m.querySelector(':scope>[data-ppf-rows]');if(!rb)return;
  let st=rb.nextElementSibling;while(st&&(st.classList.contains('ppf-catpick')||st.classList.contains('ppf-rows-all')))st=st.nextElementSibling;/* the list's own "See all" button and "Wrong stores?" stay with the list */
  let more=out.querySelector(':scope>.ppf-below');if(!more){more=document.createElement('div');more.className='ppf-card ppf-below';m.after(more);}
  while(st){const nx=st.nextElementSibling;if(!st.classList.contains('ppf-catpick')&&!st.classList.contains('ppf-rows-all')&&!st.hasAttribute('data-ppf-live'))more.appendChild(st);st=nx;}/* Similar products stay at the end of the store list */
  const rb2=m.querySelector(':scope>[data-ppf-rows]');if(rb2)ppLimitRows(rb2);
  if(window.ResizeObserver&&!m._ppRo){m._ppRo=new ResizeObserver(()=>{const sk=out.querySelector(':scope>.ppf-stack');if(sk)fitFind(sk);});m._ppRo.observe(m);}/* stack follows the left card height (list limit, See all, results opening) */
}
let stackRepaint=null;
function paintStack(out,rows,cats){
  const host=out;if(!host)return;if(cats)stackCats=cats;
  let a=host.querySelector(':scope>.ppf-stack');const html=stackHTML(rows);
  stackRepaint=()=>paintStack(out,rows);
  if(a&&html&&a._ppH===html&&host.classList.contains('has-stack'))return;/* same stack = keep it (no blink) */
  let bar=host.querySelector(':scope>.ppf-stkbar');
  if(!html){if(a&&!host.dataset.ppfDone)return;/* live check still running: keep the stack we already show (no blink); a new search builds a new page anyway */a&&a.remove();bar&&bar.remove();closeSheet();host.classList.remove('has-stack');return;}
  const sheet=!!(a&&a.classList.contains('is-sheet')),sy=a?a.scrollTop:0;/* 3 Dec 2026: a repaint keeps the stack where the user scrolled it (an open gift box jumped back down) */
  const t=document.createElement('div');t.innerHTML=html;const n=t.firstElementChild;
  if(sheet)n.classList.add('is-sheet');
  n.querySelector('.ppf-stk-h').insertAdjacentHTML('beforeend','<button type="button" class="ppf-stk-x" data-ppf-sheetx aria-label="Close">×</button>');
  n._ppH=html;
  if(a)a.replaceWith(n);else{const m=host.querySelector(':scope>.ppf-main');m?m.after(n):host.appendChild(n);}
  host.classList.add('has-stack');
  ppSplitFind(host);
  /* V326: Price Check stack = the product page stack: "Open store" button next to No-cost EMI, and card rewards fill the desktop column (at least 3, the rest behind "View all") */
  {const pr=rows.filter(x=>Number.isFinite(x.price)&&x.inStock!==false);const P=x=>x.plan||plan(x.store,x.price,adminOffersFor(x.store,stackCats));
   const lo=pr.slice().sort((a,b)=>P(a).final-P(b).final)[0],r=(stackPick&&pr.find(x=>sameStore(x.store,stackPick)))||lo,best=n.querySelector('.ppf-stk-best');
   if(best&&r&&r.url)best.insertAdjacentHTML('beforeend',`<a class="ppf-stk-go" href="${H(aiLinkUrl(r.url))}" target="_blank" rel="noopener sponsored" title="Open ${H(storeLabel(r.store))}"><span class="ppf-go-t">Open ${H(storeShort(storeLabel(r.store)))}</span><svg class="ppf-arr" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7"/><path d="M8 7h9v9"/></svg></a>`);
   if(best&&r&&r.price>0)best.insertAdjacentHTML('beforeend',EMI_BTN);}
  /* cashback needs the product name (brand rules); the stack sits outside the result card, so hand it the page title */
  {const cb=n.querySelector('.pp-cb'),h1=host.querySelector('.ppf-main h1')||host.querySelector('h1');if(cb&&h1&&!cb.dataset.cbN){cb.dataset.cbN=h1.textContent.trim();cb.removeAttribute('data-done');}}
  fitFind(n);[300,1200].forEach(ms=>setTimeout(()=>fitFind(host.querySelector(':scope>.ppf-stack')),ms));
  if(sy)n.scrollTop=sy;
  /* phones and tablets: a bar fixed at the bottom opens the Saving stack as a sheet */
  if(!bar){bar=document.createElement('button');bar.type='button';bar.className='ppf-stkbar';bar.setAttribute('data-ppf-sheet','');host.appendChild(bar);}
  const best=(n.querySelector('.ppf-stk-best b')||{}).textContent||'',sn=n.dataset.store||'';
  bar.innerHTML=`<span><small>Best you can pay${sn?' at '+H(sn):''}</small><b>${H(best)}</b></span><em>View savings <i aria-hidden="true">›</i></em>`;
}
function fitFind(st){
  if(!st||!st.isConnected)return;
  const sy=st.scrollTop;/* 3 Dec 2026: fitting hides card rows for a moment (the box gets shorter and its scroll moved back): keep the scroll */
  {const host=st.parentElement,m=host&&host.querySelector(':scope>.ppf-main');if(m&&host.querySelector(':scope>.ppf-below')&&window.innerWidth>=1100&&!st.classList.contains('is-sheet')){st.style.setProperty('--pp-stkmax',m.offsetHeight+'px');st.querySelectorAll('.ppf-stk-cards .ppf-cr.is-fit-off').forEach(r=>r.classList.remove('is-fit-off'));return;}else st.style.removeProperty('--pp-stkmax');}/* split layout: every card shows and the stack scrolls inside *//* 30 Nov 2026: stack as tall as the product + store list card */const rows=[...st.querySelectorAll('.ppf-stk-cards .ppf-cr')];if(!rows.length)return;
  rows.forEach((r,i)=>r.classList.toggle('is-fit-off',i>=3));
  if(window.innerWidth>=1100&&!st.classList.contains('is-sheet'))for(let i=3;i<rows.length;i++){rows[i].classList.remove('is-fit-off');if(st.scrollHeight>st.clientHeight+1){rows[i].classList.add('is-fit-off');break;}}
  const vb=st.querySelector('[data-ppf-vall="cards"]');if(vb)vb.hidden=rows.filter(r=>!r.classList.contains('is-fit-off')).length>=(Number(vb.dataset.total)||rows.length);
  if(st.scrollTop!==sy)st.scrollTop=sy;
}
window.addEventListener('resize',()=>{clearTimeout(fitFind._t);fitFind._t=setTimeout(()=>fitFind(document.querySelector('#ppfResult>.ppf-stack')),150);});
function openSheet(){const st=document.querySelector('.ppf-stack');if(!st||window.innerWidth>=1100)return false;st.classList.add('is-sheet');st.scrollTop=0;document.body.classList.add('ppf-sheet-on');if(!document.querySelector('.ppf-sheet-bd'))document.body.insertAdjacentHTML('beforeend','<div class="ppf-sheet-bd" data-ppf-sheetx></div>');return true;}
function closeSheet(){document.querySelectorAll('.ppf-stack.is-sheet').forEach(x=>x.classList.remove('is-sheet'));document.body.classList.remove('ppf-sheet-on');document.querySelectorAll('.ppf-sheet-bd').forEach(x=>x.remove());}
window.addEventListener('hashchange',closeSheet);
if(!window.__ppfStack){window.__ppfStack=1;
document.addEventListener('input',e=>{const t=e.target;if(t&&t.matches&&t.matches('[data-ppf-gcamt]'))gcAmtIn(t);});
document.addEventListener('focusout',e=>{const t=e.target;if(t&&t.matches&&t.matches('[data-ppf-gcamt]'))gcAmtOut();});
document.addEventListener('keydown',e=>{const t=e.target;if(e.key==='Enter'&&t&&t.matches&&t.matches('[data-ppf-gcamt]')){e.preventDefault();t.blur();}});
document.addEventListener('pointerdown',e=>{if(e.target.closest&&e.target.closest('[data-ppf-gcbuy]'))gcBuyAt=Date.now();},true);
document.addEventListener('click',e=>{
  const t=e.target.closest&&e.target.closest('[data-ppf-pg],[data-ppf-stk],[data-ppf-gc],[data-ppf-gcpm],[data-ppf-gcbuy],[data-ppf-cards],[data-ppf-cpx],[data-ppf-cpok],[data-ppf-cpclear],[data-ppf-sheet],[data-ppf-sheetx]');if(!t)return;
  if(t.hasAttribute('data-ppf-pg')){const w=t.closest('.ppf-stk-tabs');if(w){const n=+w.dataset.pgs||1;let p=+w.dataset.pg||0;p=p<n-1?p+1:0;stkPg=p;w.dataset.pg=p;const tr=w.querySelector('.ppf-stk-track');if(tr)tr.style.transform='translateX(-'+p*100+'%)';t.classList.toggle('is-back',p>=n-1);t.setAttribute('aria-label',p>=n-1?'Back to first stores':'More stores');t.title=p>=n-1?'Back':'More stores';}return;}
  if(t.hasAttribute('data-ppf-sheet')){openSheet();return;}
  if(t.hasAttribute('data-ppf-sheetx')){closeSheet();return;}
  if(t.dataset.ppfGc!==undefined){gcOpen=gcOpen===t.dataset.ppfGc?null:t.dataset.ppfGc;gcSc=!!gcOpen;gcY=null;gcRedraw();if(gcSc)gcY=null;/* just opened: gcScroll places it once the price is in */
    if(!gcOpen){const st=document.querySelector('.ppf-stack');if(st&&!st.classList.contains('is-sheet')&&st.scrollTop>0)st.scrollTop=0;/* closed: the stack goes back to its top, as it always did (the scroll is kept only while the box is open) */
      if(st&&st.closest('.ppf-pof')&&stackRepaint)stackRepaint();}/* product page: the card rows are fitted again for the closed box */
    return;}
  if(t.dataset.ppfGcpm){gcPm=t.dataset.ppfGcpm;gcRedraw();return;}
  if(t.dataset.ppfGcbuy!==undefined){/* "Buy" goes by the amount in the box right now (a just-typed one too); an amount the brand does not sell stays here */
    const i=document.querySelector('.ppf-stack [data-ppf-gcamt]'),k=window.ppGiftKit;if(!i||!gcCtx||!k||e.metaKey||e.ctrlKey||e.shiftKey)return;
    const v=Number(String(i.value).replace(/[^\d]/g,''));e.preventDefault();clearTimeout(gcAmtT);gcAmtT=0;gcAmtV=0;
    if(!v||k.err(gcCtx.b,v)){gcBuyAt=0;i.focus();return;}
    gcPick[gcPk(gcCtx.b,gcCtx.r.price)]=v;location.hash=k.buyHash(gcCtx.b,v);return;}
  if(t.dataset.ppfStk){stackPick=t.dataset.ppfStk;stkPg=null;stackRepaint&&stackRepaint();if(t.classList.contains('ppf-moreS'))openSheet();return;}
  if(t.hasAttribute('data-ppf-cards')){if(!document.querySelector('.ppf-cp'))document.body.insertAdjacentHTML('beforeend',cardsPickerHTML());return;}
  const cp=document.querySelector('.ppf-cp');if(!cp)return;
  if(t.hasAttribute('data-ppf-cpclear')){cp.querySelectorAll('input').forEach(i=>i.checked=false);return;}
  if(t.hasAttribute('data-ppf-cpok'))setMyCards([...cp.querySelectorAll('input:checked')].map(i=>i.value));
  cp.remove();
  if(t.hasAttribute('data-ppf-cpok'))window.dispatchEvent(new Event('ppf-cards'));
});}

function rowsHTML(rows,link,noLow){
  const lo=noLow?null:lowestOf(rows);
  const priced=rows.filter(r=>Number.isFinite(r.price)&&r.inStock!==false&&!riskOf(r,rows));
  const minP=priced.length?Math.min(...priced.map(r=>r.price)):null;
  const tie=!noLow&&priced.length>1&&priced.filter(r=>r.price===minP).length>1;
  return `<ol class="ppf-rows">${rows.map(r=>{
    const rk=riskOf(r,rows),risk=rk&&window.ppLinkKit?window.ppLinkKit.riskHTML(rk==='few'?`Very few ratings (${r.few}) · check seller &amp; reviews`:rk==='seller'?(r.seller.k==='low'?`Seller rated ${H(r.seller.r)}★ · check before you buy`:'New seller on this store · check before you buy'):RISK_TXT[rk]):'';
    const isLow=!!lo&&lo.unique&&lo.count>1&&r===lo.row;
    const isTie=tie&&Number.isFinite(r.price)&&r.inStock!==false&&r.price===minP;
    const yours=link&&sameStore(r.store,link.store);
    const tag=r.kind==='verified'?`Verified ${ago(r.checkedAt)||''}`.trim():r.kind==='live'?`Seen ${ago(r.seenAt)||'just now'}${r.match==='similar'?' · similar product':''}`:r.kind==='web'?(Number.isFinite(r.price)?`From the web · ${ago(r.seenAt)||'just now'}`:r.quick?'Price depends on your area':'Check price on store'):r.kind==='search'?'Search results':'Product page';
    const extra=[r.delivery?`Delivery ${H(r.delivery)}`:'',r.deliveryCharge?H(r.deliveryCharge):''].filter(Boolean).join(' · ');
    const more=!noLow&&priced.length>1&&minP!=null&&Number.isFinite(r.price)&&r.inStock!==false&&r.price>minP?`<small class="ppf-more">${M(r.price-minP)} more</small>`:'';
    const net='';/* 30 Nov 2026: old "Net ₹X with offer" removed - the green line under the row gives the full saving */
    const moreS=r.more&&r.inStock!==false&&!r.offHTML?`<button type="button" class="ppf-moreS" data-ppf-stk="${H(r.store)}">Save ${M(r.more.save)} more with ${r.more.gift&&r.more.card?'gift card &amp; card rewards':r.more.gift?'a gift card':'card rewards'} <i aria-hidden="true">›</i></button>`:'';
    const cbx=Number.isFinite(r.price)&&r.inStock!==false&&window.ppCashback?window.ppCashback.span(r.store,r.price,stackCats[0]||'','tag'):'';
    const price=r.inStock===false?'<span class="ppf-oos">Out of stock</span>':Number.isFinite(r.price)?`<b class="ppf-price">${M(r.price)}</b>${more}${net}${cbx}`:'';
    const btn=isLow?'Buy':r.kind==='search'?'Search':'Open';
    return `<li class="ppf-row${isLow?' is-low':''}${isTie?' is-tie':''}${Number.isFinite(r.price)?'':' is-noprice'}${r.wait?' is-wait':''}${r.fresh?' is-new':''}"><a href="${H(aiLinkUrl(r.url))}" target="_blank" rel="noopener" data-ppf-store="${H(r.store)}">
      <span class="ppf-logo">${logo(r.store)}</span>
      <span class="ppf-meta">${isLow?'<em class="ppf-badge">LOWEST</em>':''}${isTie?'<em class="ppf-badge is-same">SAME PRICE</em>':''}${yours?'<em class="ppf-badge is-you">YOUR LINK</em>':''}<small>${H(tag)}${r.fresh?'<em class="ppf-badge is-new">New</em>':''}${r.wait?'<i class="ppf-chk">Checking…</i>':''}${extra?' · '+extra:''}</small>${risk}</span>
      <span class="ppf-pr">${price}</span>
      <span class="ppf-go${isLow?' is-primary':''}">${btn} ↗</span></a>${moreS}${r.offHTML||''}</li>`;}).join('')}</ol>`;
}

/* ---------- page shell ---------- */
let renderToken=0;
window.ppOpenFind=url=>{
  const target='#/find/'+encodeURIComponent(url);
  if(location.hash===target)routeFind(url);else location.hash=target;
};
/* V280 (L38): the store list is filled by polish-v280.js (it needs the 40 store icons) */
function storesStrip(){return '<div class="ppf-stores" aria-label="Stores we compare" data-pp80-stores></div>';}
function pastePill(){return `<button type="button" class="ppf-pill" data-ppf-focus><b aria-hidden="true">↑</b>Paste any product link in the search bar<small>Amazon, Flipkart, Croma &amp; more</small></button>`;}
/* V276 (P8): one Price Check page. The head (title, the box, store logos) stays the same before and after a link is pasted;
   with a link the head gets compact and the result shows under it. Steps and deals show only while the box is empty. */
function headHTML(compact){
  return `<section class="ppf-hero${compact?' is-compact':''}">
      <span class="ppx-eyebrow">PASTE · COMPARE · SAVE</span>
      <h1>Find the best price for <span class="ppx-gold-text">any product</span></h1>
      ${compact?'':'<p>Paste a product link from any store. We match the exact product and show every store\'s price.</p>'}
      <div class="ppf-box-slot"></div>
      ${storesStrip()}
    </section>`;
}
function landingHTML(){
  const deals=topDeals('',null,4);
  return `${headHTML(false)}
    <section class="ppf-sec"><div class="ppf-how">
      <div class="ppf-step"><i>1</i><b>Copy the product link</b><span>From the store's app or website (Share → Copy link).</span></div>
      <div class="ppf-step"><i>2</i><b>Paste it in the box above</b><span>We read the link and find the same product on other stores.</span></div>
      <div class="ppf-step"><i>3</i><b>Buy at the lowest price</b><span>We show the same product on other stores, lowest first.</span></div>
    </div></section>
    ${deals.length?`<section class="ppf-sec"><div class="ppf-sec-h"><h2>Hot verified deals</h2><a class="ppf-link" href="#/deals">See all deals →</a></div>${dealCardsHTML(deals)}</section>`:''}
    ${recentHTML('')}
    <section class="ppf-sec"><div class="ppf-sec-h"><h2>Shop by category</h2></div><div class="ppf-cats">${CATS.map(([c,n])=>`<button type="button" data-ppf-cat="${c}">${H(n)}</button>`).join('')}</div></section>`;
}
function bindPage(root,link){
  root.addEventListener('click',e=>{
    if(e.target.closest('[data-ppf-focus]')){focusHeaderSearch();return;}
    const op=e.target.closest('[data-ppf-open]');if(op){window.ppOpenFind(op.dataset.ppfOpen);return;}
    const cat=e.target.closest('[data-ppf-cat]');if(cat){e.preventDefault();goCategory(cat.dataset.ppfCat);return;}
    const hm=e.target.closest('[data-ppf-home]');if(hm){e.preventDefault();window.ppGoHome?.(hm.dataset.ppfHome);return;}
  });
}
function goCategory(cat){
  window.ppGoHome?.('#deals');
  setTimeout(()=>{document.querySelector(`.category-nav [data-cat="${cat}"]`)?.click();document.getElementById('deals')?.scrollIntoView({behavior:'smooth',block:'start'});},80);
}
function routeFind(param){
  const raw=String(param||'');
  const link=raw?(K.parseStoreLink(raw)||(K.textLink&&raw.trim().length>=2&&!/^https?:\/\//i.test(raw.trim())?K.textLink(raw):null)):null; /* V407: a product name (typed or from a photo) also opens here */
  const body=!raw?landingHTML():`${headHTML(true)}<div class="ppf-result"><div id="ppfResult" aria-live="polite"></div></div>`;
  window.ppShowPage('find',`<div class="ppx-product ppx-list-page container ppf-page${raw?' has-link':''}">${K.crumbs('Price Check')}${body}</div>`);
  document.title='Price Check: find the best price | PricePulse';
  const page=document.querySelector('.ppf-page');
  placeBox();
  bindPage(page,link);
  const inp=headerInput();
  if(!raw){if(inp&&!/Mobi|Android|iPhone/i.test(navigator.userAgent))setTimeout(()=>inp.focus(),200);return;}
  if(inp&&inp.value!==raw){inp.value=raw;inp.ppfPlace?.();inp.closest('form')?.classList.toggle('is-link',!!link&&!link.isText);}
  const out=page.querySelector('#ppfResult');
  if(!link){out.innerHTML=noteHTML('This does not look like a product link','Copy the full address of the product page (it starts with https://) and paste it in the search bar.');return;}
  if(!link.known&&!link.isText){
    /* V2.1.76: the store list comes from Admin; a link opened before it has loaded waits for it once */
    const dbStores=Object.values(window.PRICEPULSE_CATALOG_STORES||{});
    if(!dbStores.length&&!routeFind.waited){routeFind.waited=1;out.innerHTML=noteHTML('Checking this link…','One moment.');let n=0;const t=setInterval(()=>{if(Object.keys(window.PRICEPULSE_CATALOG_STORES||{}).length||++n>20){clearInterval(t);if(location.hash.indexOf('#/find/')===0)routeFind(param);}},300);return;}
    const names=dbStores.map(x=>x&&x.name).filter(Boolean);
    out.innerHTML=noteHTML(`We don't compare ${H(link.host)} yet`,names.length?`We compare ${H(names.slice(0,-1).join(', '))} and ${H(names[names.length-1])}. Search the product name instead.`:'Search the product name instead.');return;
  }
  if(link.isList){out.innerHTML=noteHTML('This link opens a list of products','Open one product and paste the address of that product page.');return;}
  runFind(link,out);
}
function noteHTML(title,text){return `<div class="ppf-card ppf-note"><p class="ppf-title">${title}</p><p class="ppf-muted">${text}</p></div>`;}

const SHORT_RX=/^https?:\/\/(www\.)?(amzn\.in|amzn\.to|a\.co|dl\.flipkart\.com\/s\/|fkrt\.it|fkrt\.cc|fktr\.in|myntr\.it|ajio\.me|ajiio\.in|nyk\.aa|bit\.ly|tinyurl\.com|wsli\.nk|ekaro\.in)/i;
async function runFind(link,out){
  if(typeof window.ppMaybeStartTrial==='function')void window.ppMaybeStartTrial();   /* first compare (Find / Price check) starts the free month of Pro */
  const token=++renderToken;
  out.innerHTML=`<div class="ppf-card ppf-loading"><span class="ppf-spin" aria-hidden="true"></span>Finding this product on other stores…</div>`;
  /* AI-1: a short share link (dl.flipkart.com/s/…, amzn.in/d/…) is opened to its real product address by our server first */
  if(SHORT_RX.test(link.url||'')&&typeof supabaseClient!=='undefined'&&supabaseClient){
    let u='';try{const r=await Promise.race([supabaseClient.functions.invoke('ai-link-compare',{body:{url:link.url,mode:'expand'}}),new Promise(res=>setTimeout(()=>res(null),8000))]);u=r&&r.data&&r.data.ok?String(r.data.url||''):'';}catch(_){}
    if(token!==renderToken)return;
    if(u&&u!==link.url&&/^https?:\/\//i.test(u)){window.ppOpenFind(u);return;}
  }
  /* 30 Nov 2026: our product list comes after sign-in is known; wait for it (max 5 s, the loader stays) so a tracked product opens as tracked - no second page draw */
  if(!window.__ppAuthResolved&&typeof supabaseClient!=='undefined'&&supabaseClient)await new Promise(res=>{const t=setTimeout(res,5000);document.addEventListener('pp-auth-resolved',()=>{clearTimeout(t);setTimeout(res,150);},{once:true});});
  if(token!==renderToken)return;
  let m=null;try{m=await K.matchStoreLink(link);}catch(_){}
  if(token!==renderToken)return;
  if(!(m&&m.exact)&&!window.__ppAuthResolved){/* sign-in still slow: if the link turns out to be a tracked product once the list is in, open it as tracked (only then the page is drawn again) */
    const tk=token;document.addEventListener('pp-auth-resolved',async()=>{if(tk!==renderToken||!out.isConnected)return;let m2=null;try{m2=await K.matchStoreLink(link);}catch(_){}if(tk===renderToken&&m2&&m2.exact)renderMatched(out,m2.p,link);},{once:true});
  }
  /* V413: the exact-name decision now lives in matchStoreLink (whole words, model number, variant words) */
  if(m&&m.exact){renderMatched(out,m.p,link);return;}
  if(m&&!m.exact){
    out.innerHTML=`<div class="ppf-card ppf-ask"><p class="ppf-title">Is this the product?</p>${miniProductHTML(m.p)}<div class="ppf-ask-btns"><button type="button" class="ppx-btn ppx-btn-primary" data-yes>Yes, compare it</button><button type="button" class="ppx-btn ppx-btn-ghost" data-no>No, it's different</button></div></div>`;
    out.querySelector('[data-yes]').addEventListener('click',()=>renderMatched(out,m.p,link));
    out.querySelector('[data-no]').addEventListener('click',()=>renderUnknown(out,link));
    return;
  }
  renderUnknown(out,link);
}
function miniProductHTML(p){
  const b=K.bestPrice(p);const img=K.photoOf(p);
  return `<a class="ppf-mini" href="#/product/${encodeURIComponent(p.id)}"><span class="ppf-img">${img?`<img src="${H(img)}" alt="">`:ICON_BOX}</span><span><b>${H(p.name)}</b><small>${Number.isFinite(b.price)?`Best verified ${M(b.price)} · ${b.stores} stores`:`${b.stores} stores`}</small></span></a>`;
}

/* ---------- matched product (in our catalog) ---------- */
function wishBtn(p){
  const heart=document.querySelector(`.deal-card .heart[data-id="${CSS.escape(p.id)}"]`);
  if(!heart)return '';
  const on=heart.classList.contains('saved');
  return `<button type="button" class="ppf-act${on?' is-on':''}" data-ppf-wish aria-pressed="${on}"><span aria-hidden="true">${on?'♥':'♡'}</span>${on?'Saved':'Wishlist'}</button>`;
}
/* 2 Dec 2026 GLOBAL: ONE "best" on the page. The card's best line, "Your link is cheapest", the Buy button, the "All stores" count and the
   "Found on N stores" strip are all made from the SAME final rows (the card kept its first catalog-only numbers while the strip counted the
   stores found later: "Your link is cheapest" above "Best price on Poorvika"). syncHead runs every time the strip is painted. */
const pricedRows=rows=>(rows||[]).filter(r=>r&&r.store&&r.match!=='similar'&&Number.isFinite(r.price)&&r.inStock!==false);
function yourRowOf(rows,link){return link&&!link.isText?pricedRows(rows).find(r=>sameStore(r.store,link.store))||null:null;}
function buyRowOf(rows,link){const lo=lowestOf(pricedRows(rows)),y=yourRowOf(rows,link);return lo&&lo.unique&&lo.count>1&&!(y&&y===lo.row)?lo.row:null;}
function buyBtnHTML(buy){return buy?`<a class="ppx-btn ppx-btn-primary ppf-buy" href="${H(aiLinkUrl(buy.url))}" target="_blank" rel="noopener">Buy at ${H(storeLabel(buy.store))} ↗</a>`:'';}
function bestLineHTML(rows,link){
  const lo=lowestOf(pricedRows(rows));if(!lo)return '';
  const y=yourRowOf(rows,link),save=y&&y.price>lo.price?y.price-lo.price:0;
  return `Best price <b>${M(lo.price)}</b>${lo.unique?` <span class="ppf-at">at ${H(storeLabel(lo.row.store))}</span>`:''}${save?` <span class="ppf-save">You save ${M(save)} vs ${H(storeLabel(link.store))}</span>`:''}${y&&y.price===lo.price&&lo.count>1?` <span class="ppf-onbest"><span class="ppf-l">✓ Your link already has the best price</span><span class="ppf-s">✓ Cheapest</span></span>`:''}`;
}
/* 2 Dec 2026 GLOBAL: when 3+ stores show a price, a shopper-seen price under 40% of their middle price is a wrong read (a pre-order
   booking amount: ₹5,000 for a ₹1,64,999 phone, or an accessory), never a deal: that row keeps its link but shows no price.
   Verified (Admin-checked) prices are never touched. */
function dropOddPrices(rows){
  const pr=(rows||[]).filter(r=>r&&r.match!=='similar'&&Number.isFinite(r.price)&&r.inStock!==false);
  if(pr.length<3)return rows;
  const s=pr.map(r=>r.price).sort((a,b)=>a-b),med=s[Math.floor(s.length/2)];
  return rows.map(r=>pr.includes(r)&&r.kind!=='verified'&&r.price<med*0.4?{...r,price:null,odd:true}:r);
}
function syncHead(out,rows){
  const card=out.querySelector('.ppf-main');if(!card)return;
  const done=pricedRows(rows);if(!done.length)return;
  card.querySelector('.ppf-stock')?.remove();/* Q10: a store has it in stock now */
  const link=out._ppLink||null,line=bestLineHTML(rows,link);
  const cnt=card.querySelector('.ppf-list-h h2 small');if(cnt&&cnt.textContent!==String(done.length))cnt.textContent=String(done.length);
  const b=card.querySelector('[data-ppf-best]');
  if(b&&b._ppH!==line){b._ppH=line;b.className='ppf-best';b.hidden=false;b.innerHTML=line;}
  const acts=card.querySelector('.ppf-acts:not(.ppf-track)');
  if(acts){const html=buyBtnHTML(buyRowOf(rows,link)),old=acts.querySelector('.ppf-buy');if((old?old.outerHTML:'')!==html){if(old)old.remove();if(html)acts.insertAdjacentHTML('afterbegin',html);}}
}
function renderMatched(out,p,link){
  if(link)logFind(link,'site',catalogRows(p).filter(r=>Number.isFinite(r.price)).length);
  const rows=sortRows(catalogRows(p));
  const lo=lowestOf(rows);
  const b=K.bestPrice(p);
  const best=lo?lo.price:(Number.isFinite(b.price)?b.price:null);
  let insight='';
  try{const sav=lo&&typeof window.ppOfferSavings==='function'?window.ppOfferSavings(lo.row.raw||{}):null;const a=K.dealAnalysis(p.id,best,sav,lo?lo.count:0);insight=a?K.dealInsightHTML(a,{compact:true}):'';}catch(_){}
  const target=Number.isFinite(best)?Math.max(1,Math.round(best*.97/100)*100-1):null;
  const img=K.photoOf(p);
  const chips=[p.brand,p.category?catName(p.category):''].filter(Boolean);
  const buy=buyRowOf(rows,link);
  /* 4 Dec 2026 (Q10): no in-stock price and a store says out of stock = "Out of stock" line + "Tell me when it's back" (premium window.ppStock).
     A live store row found in stock later takes it away (syncHead). */
  const oosN=lo?0:rows.filter(r=>r.inStock===false).length;
  const oos=oosN>0&&!rows.some(r=>Number.isFinite(r.price)&&r.inStock!==false);
  out._ppLink=link;
  out.innerHTML=`<div class="ppf-card ppf-main" data-product-id="${H(p.id)}">
    <div class="ppf-prod">
      <span class="ppf-img">${img?`<img src="${H(img)}" alt="">`:ICON_BOX}</span>
      <div class="ppf-prod-copy">
        <span class="ppf-from">${link.isText?`From your search “${H(link.query)}”`:`From your ${H(link.store)} link · exact product`}</span>
        <h1>${H(p.name)}</h1>
        ${chips.length?`<div class="ppf-chips">${chips.map(c=>`<span>${H(c)}</span>`).join('')}</div>`:''}
        ${oos?`<p class="ppf-best is-oos" data-ppf-best><b>Out of stock</b> at ${oosN<rows.length?`${oosN} of ${rows.length} stores`:rows.length===1?H(rows[0].store):`all ${rows.length} stores`} right now</p>`:lo?`<p class="ppf-best" data-ppf-best>${bestLineHTML(rows,link)}</p>`:Number.isFinite(best)?`<p class="ppf-best" data-ppf-best>Best price <b>${M(best)}</b></p>`:'<p class="ppf-muted" data-ppf-best>Verified prices are being checked. Open a store below to see its price now.</p>'}
        ${(()=>{/* 30 Nov 2026: product page style - price range meter + Deal Score in one line under the price (was a box on the right that made the card tall) */
          let rg='';try{const now=Date.now(),ser=(K.lowestSeries(p.id)||[]).filter(x=>now-x.time<=30*864e5).map(x=>x.price);if(Number.isFinite(best))ser.push(best);
            const l=Math.min(...ser),h=Math.max(...ser);if(ser.length>=2&&h>l){const ps=Math.max(0,Math.min(100,(best-l)/(h-l)*100));rg=`<div class="ppx-range ppf-range" aria-label="Today's price within its 30-day range"><span>Low ${M(l)}</span><div class="ppx-range-track"><i style="left:${ps.toFixed(1)}%"></i></div><span>High ${M(h)}</span></div>`;}}catch(_){}
          return rg;})()}
        <div class="ppf-acts">
          ${buyBtnHTML(buy)}
          ${insight?`<div class="ppf-insight is-line is-act">${insight}</div>`:''}
          ${oos&&window.ppStock?window.ppStock.html(p.id,'ppf-act ppf-stock',p.name):''}
          ${wishBtn(p)}
          ${target?`<a class="ppf-act" href="#/product/${encodeURIComponent(p.id)}?alert=${target}"><span aria-hidden="true">${ei('bell')}</span><span class="ppf-l">Alert me at </span>${M(target)}</a>`:''}
          <button type="button" class="ppf-act" data-ppf-share><span aria-hidden="true">↗</span>Share</button>
        </div>
      </div>
    </div>
    <div class="ppf-list-h"><h2>All stores <small>${rows.length}</small></h2><span class="ppf-muted">Verified prices are checked by PricePulse.</span></div>
    <div data-ppf-rows>${rowsHTML(rows,link)}</div>
    <div data-ppf-live></div>

  </div>
  ${historyHTML(p,best)}
  ${moreDealsHTML(p.category,p.id)}
  ${recentHTML(recKey(link))}
  ${lo&&lo.count>1?stickyHTML(lo.row):''}`;
  saveRecent({url:recKey(link),name:p.name,store:link.store,price:best,img:img||'',pid:p.id});
  bindMatched(out,p,link);
  liveBlock(out,link,p);
}
/* 30 Nov 2026: product data can arrive after the page is drawn (sign-in finishes later) - then add only "More verified deals", without redrawing the page */
let ppDealsAsk=null;
function ppFillDeals(){
  const out=document.getElementById('ppfResult');if(!out||!ppDealsAsk||out.querySelector('.ppf-more-deals,.ppf-deals'))return;
  const html=moreDealsHTML(ppDealsAsk.cat,ppDealsAsk.exclude,true);if(!html)return;
  const rec=[...out.querySelectorAll(':scope>.ppf-sec')].find(x=>x.querySelector('.ppf-recent'));
  if(rec)rec.insertAdjacentHTML('beforebegin',html);else out.insertAdjacentHTML('beforeend',html);
  /* the page watcher adds the "With offers" line by itself */
}
document.addEventListener('pp-auth-resolved',()=>[200,1200].forEach(ms=>setTimeout(ppFillDeals,ms)));
/* 3 Dec 2026: the two late tries are set only when the page is drawn. Before, every late try set two more (a page with no deals for its
   category doubled its timers every few seconds until the page got slow and stopped answering). */
function moreDealsHTML(cat,exclude,again){
  if(!again){ppDealsAsk={cat,exclude};[1500,4000].forEach(ms=>setTimeout(ppFillDeals,ms));}
  if(!cat)return '';
  const list=topDeals(cat,exclude,4);if(!list.length)return '';
  if(typeof window.ppMiniCardHTML==='function'){/* 30 Nov 2026: same panel + small cards as the product page "You may also like" */
    let cards='';try{cards=list.map(d=>{let h=window.ppMiniCardHTML(d.p.id,NaN)||'';if(h&&d.a)h=h.replace('<span class="ppx-mini-cmpb"',`<span class="ppf-deal-score ppf-mini-score is-${H(d.a.tone)}">Deal Score ${d.a.score} · ${H(d.a.label)}</span><span class="ppx-mini-cmpb"`);return h;}).filter(Boolean).join('');}catch(_){cards='';}/* keep the Find page extras: Deal Score + the "With offers" line (added by badges()) */
    if(cards)return `<section class="ppx-panel ppx-similar ppf-sec ppf-more-deals"><div class="ppx-panel-head"><div><span class="ppx-eyebrow">KEEP COMPARING</span><h2>More verified deals in ${H(catName(cat))}</h2></div><a class="ppx-link" href="#deals" data-ppf-cat="${H(cat)}">See all →</a></div><div class="ppx-mini-row">${cards}</div></section>`;
  }
  return `<section class="ppf-sec"><div class="ppf-sec-h"><h2>More verified deals in ${H(catName(cat))}</h2><a class="ppf-link" href="#deals" data-ppf-cat="${H(cat)}">See all →</a></div>${dealCardsHTML(list)}</section>`;
}
function stickyHTML(row){return `<div class="ppf-sticky" role="region" aria-label="Lowest price"><span>Lowest <b>${M(row.price)}</b> at</span><span class="ppf-sticky-logo">${logo(row.store)}</span><a href="${H(aiLinkUrl(row.url))}" target="_blank" rel="noopener">Buy ↗</a></div>`;}
function placeSticky(){const s=document.querySelector('.ppf-sticky');if(!s)return;const bn=document.querySelector('.ppx-bottom-nav');const h=bn&&getComputedStyle(bn).display!=='none'?bn.getBoundingClientRect().height:0;s.style.bottom=(h+10)+'px';}
window.addEventListener('resize',placeSticky);
function bindMatched(out,p,link){
  out.querySelector('[data-ppf-share]')?.addEventListener('click',()=>share(`${p.name} | PricePulse`,findUrl(recKey(link))));
  const wb=out.querySelector('[data-ppf-wish]');
  wb?.addEventListener('click',()=>{
    const heart=document.querySelector(`.deal-card .heart[data-id="${CSS.escape(p.id)}"]`);heart?.click();
    setTimeout(()=>{const on=!!heart?.classList.contains('saved');wb.classList.toggle('is-on',on);wb.setAttribute('aria-pressed',String(on));wb.innerHTML=`<span aria-hidden="true">${on?'♥':'♡'}</span>${on?'Saved':'Wishlist'}`;},350);
  });
  placeSticky();
}

/* ---------- product not in our catalog ---------- */
const JUNKQ=/\b(processor|originos|funtouch|security|display|camera|battery|charging|fast|android|dimensity|snapdragon|bionic|amoled|mah|ram|rom|smartphone|mobile|phone)\b/gi;
function cleanQuery(t){
  const x=String(t||'').replace(/[(),|]/g,' ').replace(JUNKQ,m=>/^(smartphone|mobile|phone)$/i.test(m)?'':' ').replace(/\s+/g,' ').trim();
  return x.split(' ').filter(w=>w.length>1||/\d/.test(w)).slice(0,7).join(' ');
}
/* 6 Dec 2026 ONE SYSTEM: the store list + rules (kinds, brand stores) come from the PricePulse database (pp_ext_config), the same ones the
   extension uses; which stores get a "Search" row is engine.js E.searchRows (the panel calls the same). Kept in this browser for the next visit. */
let storesCfg=(()=>{try{const v=JSON.parse(localStorage.getItem('ppStoresCfg')||'null');return Array.isArray(v)&&v.length?v:null;}catch(_){return null;}})();
if(typeof supabaseClient!=='undefined'&&supabaseClient)supabaseClient.rpc('pp_ext_config').then(r=>{const v=r&&!r.error&&Array.isArray(r.data)?r.data:null;if(v&&v.length){storesCfg=v;try{localStorage.setItem('ppStoresCfg',JSON.stringify(v));}catch(_){}}},()=>{});
function unknownInfo(link,catOverride,pr,qOver){
  const d=K.detectProduct(link)||{};
  const prTitle=pr&&(pr.read==='page'||pr.enrichedTitle)?cleanHeading((pr.read!=='page'&&pr.enrichedTitle)?pr.enrichedTitle:pr.title,link.store):'';
  const title=prTitle||(link.isText?link.query:slugTitle(link));
  const text=title+' '+(link.words||[]).join(' ')+' '+(pr&&Array.isArray(pr.category)?pr.category.join(' '):'');
  let cat=catOverride||(d.category&&d.category!=='other'?d.category:'')||guessCat(text);
  const sure=!!catOverride||(!!cat&&!!(d.category&&d.category!=='other'))||(!!cat&&!!prTitle);
  let q=qOver||(title?cleanQuery(title)||searchQuery(title):(K.canSearchStores(d)?K.detQuery(d):''));
  if(!qOver&&q&&q.split(' ').length<2){const w={mobiles:'smartphone',laptops:'laptop'}[cat];if(w)q+=' '+w;}
  const rows=link.isText?[]:[{store:link.store,url:link.url,price:null,kind:'link'}];
  const E=window.__ppEngine;
  if(q&&E&&E.searchRows&&storesCfg)E.searchRows({sector:E.sectorOf([text],title),stores:storesCfg,here:'',title,q}).filter(r=>!sameStore(r.name,link.store)).forEach(r=>rows.push({store:r.name,url:r.url,price:null,kind:'search'}));
  return {d,title,q,cat,sure,rows,catOverride:catOverride||''};
}
function renderUnknown(out,link,catOverride){
  const info=unknownInfo(link,catOverride);
  const {title,q,cat,sure,rows}=info;
  const signed=signedIn();
  out._ppLink=link;
  out.innerHTML=`<div class="ppf-card ppf-main ppf-unknown">
    <div class="ppf-prod">
      <span class="ppf-img ppf-img-ph">${ICON_BOX}</span>
      <div class="ppf-prod-copy">
        <span class="ppf-from">${link.isText?'From your search':`From your ${H(link.store)} link`}</span>
        <h1>${title?H(title):`Product from your ${H(link.store)} link`}</h1>
        <div class="ppf-chips">${cat?`<span>${H(catName(cat))}</span>`:''}</div>
        <p class="ppf-best" data-ppf-best hidden></p>
        <div class="ppf-acts ppf-track">
          <button type="button" class="ppx-btn ppx-btn-primary" data-ppf-track>Track this product</button>
          ${signed?`<label class="ppf-target"><span aria-hidden="true">${ei('bell')}</span><span class="ppf-l">Alert me below</span><b>₹</b><input name="target" inputmode="numeric" placeholder="e.g. 799" autocomplete="off" aria-label="Alert me below this price"></label>`:`<button type="button" class="ppf-act" data-ppf-signin><span aria-hidden="true">${ei('bell')}</span><span class="ppf-l">Sign in for a price alert</span><span class="ppf-s">Price alert</span></button>`}
          <button type="button" class="ppf-act" data-ppf-share><span aria-hidden="true">↗</span>Share</button>
        </div>
        <p class="ppf-done" data-ppf-done hidden></p>
      </div>
    </div>
    <div class="ppf-list-h"><h2>${q?'Find it on other stores':'Open the product'}</h2><span class="ppf-muted">${q?'Prices open on each store.':''}</span></div>
    <div data-ppf-rows>${rowsHTML(rows,link)}</div>
    <div class="ppf-catpick${sure?'':' is-ask'}"><span>${sure?'Wrong stores?':'What is this product?'}</span>${CATS.map(([c,n])=>`<button type="button" data-ppf-pick="${c}"${c===cat?' class="is-on" aria-pressed="true"':''}>${H(n)}</button>`).join('')}</div>
    <div data-ppf-live></div>

  </div>
  ${moreDealsHTML(cat,null)}
  ${recentHTML(recKey(link))}`;
  saveRecent({url:recKey(link),name:title||`${link.store} product`,store:link.store,price:null,img:''});
  out.querySelectorAll('[data-ppf-pick]').forEach(btn=>btn.addEventListener('click',()=>renderUnknown(out,link,btn.dataset.ppfPick)));
  out.querySelector('[data-ppf-signin]')?.addEventListener('click',()=>document.getElementById('signInBtn')?.click());
  out.querySelector('[data-ppf-share]')?.addEventListener('click',()=>share(`${title||'Product'} | PricePulse`,findUrl(recKey(link))));
  const tb=out.querySelector('[data-ppf-track]');
  tb?.addEventListener('click',async()=>{
    const tIn=out.querySelector('.ppf-target input');
    const target=Number(String(tIn?.value||'').replace(/[^\d]/g,''))||null;
    tb.disabled=true;tb.textContent='Sending…';
    let r={ok:false};try{r=await K.requestTrack(link.url,link.key,link.store);}catch(_){}
    if(r.ok&&target){try{await K.trackFollowup(link.key,null,target);}catch(_){}}
    const done=out.querySelector('[data-ppf-done]');
    tb.textContent='✓ Tracking';
    if(done){done.hidden=false;done.textContent=r.ok?`Got it. We will add verified prices for this product soon.${target?` We'll alert you below ${M(target)}.`:''}${r.data?.count>1?` ${r.data.count} shoppers have asked for it.`:''}`:'Saved on this device. We will send it when you are back online.';}
  });
  paintSearchBits(out,info);
  liveBlock(out,link,null,info);
}

/* Product header for a product we do not track (V262): real title, brand, variant, rating, photos, product details.
   Everything comes from the extension; nothing is saved. Amazon pages are never read, so for an Amazon link the
   photos / details are borrowed from the same product on another store and the page says so. */
/* Store breadcrumbs start with the store name and end with the product name: neither is a category */
function cleanCrumbs(list,pr){
  const c=(Array.isArray(list)?list:[]).filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim());
  const stores=[pr.storeName,pr.enrichedFrom].filter(Boolean).map(x=>String(x).toLowerCase());
  if(c.length&&stores.includes(c[0].toLowerCase()))c.shift();
  const tok=t=>String(t||'').toLowerCase().split(/[^a-z0-9]+/).filter(w=>w.length>2);
  const titleWords=new Set([...tok(pr.title),...tok(pr.enrichedTitle)]);
  if(c.length){
    const last=c[c.length-1],lw=tok(last);
    const overlap=lw.length?lw.filter(w=>titleWords.has(w)).length/lw.length:0;
    if(overlap>=.6||/\d+\s?(gb|tb|ml|kg|mah|inch|w)\b/i.test(last)||last.length>45)c.pop();
  }
  return c;
}
const imgKey=u=>String(u||'').replace(/[?#].*$/,'');
function cleanHeading(t,store){
  let x=String(t||'').replace(/\s+/g,' ').trim();
  x=x.replace(/\s*[|–—]\s*[^|–—]*$/,m=>/\b(buy|online|price|best|offers?|india|store|shop|croma|flipkart|amazon|reliance|vijay|tata|jiomart|ajio|myntra|nykaa)\b/i.test(m)?'':m);
  x=x.replace(/\s+-\s+(buy|shop)?[^-]*\b(online|croma|flipkart|amazon|reliance digital|vijay sales|tata cliq|jiomart|ajio|myntra|nykaa)\b[^-]*$/i,'');
  x=x.replace(/^(buy|shop)\s+/i,'').replace(/\s+(online|at best price[^|]*|online at best price[^|]*|online in india)\s*$/i,'').replace(/\s+[-–]\s*$/,'');
  return x.trim()||String(t||'').trim();
}
const BADIMG=/(^|[\/_.-])(logo|favicon|sprite|placeholder|no-?image|default|brand|banner|icon)([\/_.-]|\d|$)/i;
/* 6 Dec 2026: a product saved from the extension with no photo (Wishlist / Deal alert) is opened here; the photo this page
   found on another store is saved to the shopper's own row (only an empty one; never an Amazon photo - Associates rule).
   supabase-ext-photo-fill-v1.sql (pp_fill_ext_photo). Once per link per visit. */
const photoSaved=new Set();
function savePhoto(link,img){
  if(!signedIn()||typeof supabaseClient==='undefined'||!supabaseClient)return;
  const u=typeof link==='string'?link:String((link&&link.url)||'');
  if(!/^https:\/\//.test(u)||!/^https:\/\//.test(img||'')||/(media-amazon|ssl-images-amazon|images-amazon)\./i.test(img))return;
  const k=u+'|'+img;if(photoSaved.has(k))return;photoSaved.add(k);
  supabaseClient.rpc('pp_fill_ext_photo',{p_url:u,p_image:img}).then(r=>{if(r&&!r.error&&Number(r.data)>0){try{if(typeof ppLoadExtWishlist==='function')ppLoadExtWishlist();if(typeof ppLoadDealAlertsForUser==='function')ppLoadDealAlertsForUser();}catch(_){}}},()=>{});
}
function fillProduct(out,link,pr,final){
  const card=out.querySelector('.ppf-unknown');if(!card||!pr)return;
  const read=pr.read==='page';
  const useEnr=!read&&!!pr.enrichedTitle;
  let t=cleanHeading(useEnr?pr.enrichedTitle:pr.title,link.store).split(/\s\|\s/)[0];/* V445: Amazon titles add " | feature | feature" */
  if(t&&t===t.toLowerCase())t=t.replace(/\b[a-z]/g,c=>c.toUpperCase()).replace(/\b(?=[a-z]*\d)[a-z0-9]{4,}\b/gi,w=>w.toUpperCase());/* 2 Dec 2026: a name made from the link's words ("casio vintage b640wgg9df") reads as a name */
  const h1=card.querySelector('h1');
  if(h1&&t&&(read||useEnr||/^Product from your /.test(h1.textContent))&&h1.textContent!==t.slice(0,200))h1.textContent=t.slice(0,200);
  /* chips: brand, variant, last category step, rating */
  const chips=card.querySelector('.ppf-chips');
  if(chips){
    chips.querySelectorAll('[data-ppf-x]').forEach(x=>x.remove());
    const crumbs=cleanCrumbs(pr.category,pr);
    const have=[...chips.querySelectorAll('span')].map(x=>x.textContent.trim().toLowerCase());
    const add=[];
    if(pr.brand){const b=String(pr.brand).trim();const bc=BRANDCASE[b.toLowerCase()];add.push(bc?(/^i(phone|pad|pod|mac)$/i.test(b)?'Apple':bc):(b===b.toLowerCase()?b.replace(/\b\w/g,c=>c.toUpperCase()):b));}
    if(pr.variant)add.push(String(pr.variant));
    if(crumbs.length&&!have.includes(crumbs[crumbs.length-1].toLowerCase()))add.push(crumbs[crumbs.length-1]);
    if(pr.rating)add.push({star:true,t:`${pr.rating}${pr.ratingCount?` (${pr.ratingCount})`:''}`});
    chips.insertAdjacentHTML('beforeend',add.slice(0,5).map(x=>x&&x.star?`<span data-ppf-x class="ppf-rate"><i class="ppf-star" aria-hidden="true">★</i> ${H(x.t)}</span>`:`<span data-ppf-x>${H(x)}</span>`).join(''));
  }
  /* photos */
  const seen=new Set();
  const imgs=[pr.image,...(Array.isArray(pr.images)?pr.images:[])].filter(u=>{if(typeof u!=='string'||!/^https:\/\//.test(u)||BADIMG.test(u.split('?')[0]))return false;const k=imgKey(u);if(seen.has(k))return false;seen.add(k);return true;}).slice(0,1);
  const box=card.querySelector('.ppf-prod>.ppf-img');
  const copy=card.querySelector('.ppf-prod-copy');
  const key=imgs.map(imgKey).join('|');
  if(box&&imgs.length&&box.dataset.ppfKey!==key){
    box.dataset.ppfKey=key;
    box.classList.remove('ppf-img-ph');
    box.innerHTML='';
    const main=document.createElement('img');main.alt='';main.referrerPolicy='no-referrer';main.src=imgs[0];
    main.onerror=()=>{box.classList.add('ppf-img-ph');box.innerHTML=ICON_BOX;};
    box.appendChild(main);
    savePhoto(link,imgs[0]);
    copy?.querySelectorAll(':scope>.ppf-src').forEach(x=>x.remove());
    const after=chips||copy?.querySelector('h1');/* 3 Dec 2026: no thumbnail strip - the main photo only (the card was too tall) */
    if(pr.enrichedFrom&&after)after.insertAdjacentHTML('afterend',`<p class="ppf-muted ppf-src">Matched on ${H(pr.enrichedFrom)}${pr.enrichedTitle?`: <b>${H(pr.enrichedTitle)}</b>`:''}. Photos and details are from there.</p>`);
  }
  /* product details (same block as the product page) */
  if(typeof window.ppDetailsBlockHTML==='function'&&pr.details){
    const fields={},specs={};
    Object.entries(pr.details.fields||{}).forEach(([k,v])=>{if(v==null||String(v).trim()==='')return;const sv=String(v).trim();if((k==='model'||k==='mpn')&&(/^\d{5,}$/.test(sv)||(pr.key&&sv.toLowerCase()===String(pr.key).toLowerCase())))return;fields[k]={v};});
    Object.entries(pr.details.specs||{}).forEach(([k,v])=>{if(v!=null&&String(v).trim()!=='')specs[k]={v};});
    const src=pr.enrichedFrom||pr.storeName||'';
    let html='';
    const ddId='find-'+String(link&&link.url||'').replace(/[^a-z0-9]/gi,'').slice(-40);
    try{const dd={fields,specs,category:cleanCrumbs(pr.category,pr),stores:src?[src]:[],note:`Only what ${src||'the store'} states on its page${pr.enrichedFrom?' for this product':''}. Not checked by PricePulse.`};html=(window.ppDetailsFullHTML?window.ppDetailsFullHTML(dd,ddId):window.ppDetailsBlockHTML(dd))||'';}catch(_){}/* same full block as the product page */
    let sec=out.querySelector('[data-ppf-ddet]');
    if(html){
      if(!sec){sec=document.createElement('section');sec.className='ppd ppd-m';sec.setAttribute('data-ppf-ddet','');card.insertAdjacentElement('afterend',sec);}sec.dataset.for=ddId;
      if(sec._html!==html){sec._html=html;sec.innerHTML=html;}
    }
  }
  /* recently compared: real name and photo instead of the link words */
  if(final&&(read||imgs.length)){saveRecent({url:link.url,name:(h1&&h1.textContent)||t||`${link.store} product`,store:link.store,price:null,img:imgs[0]||''});}
}

/* ---------- live prices from the extension (or an install note) ---------- */

/* ---------- V263: price history seen by shoppers (cheapest store, untracked products) ---------- */
const histCache=new Map();
function seenHistory(store,key){
  const id=store+'|'+key;
  if(histCache.has(id))return histCache.get(id);
  const pr=(async()=>{try{
    if(typeof supabaseClient==='undefined'||!supabaseClient)return [];
    const r=await supabaseClient.rpc('pp_ext_seen_history',{p_store:store,p_key:key});
    return r.error||!Array.isArray(r.data)?[]:r.data;
  }catch(_){return [];}})();
  histCache.set(id,pr);return pr;
}
function histChartHTML(pts,storeName,nowPrice){
  const fmt=n=>'₹'+Math.round(n).toLocaleString('en-IN');
  const dayMs=864e5;
  let a=pts.map(x=>({t:Date.parse(x.d+'T12:00:00+05:30'),p:Number(x.p)})).filter(x=>x.t&&x.p>0).sort((x,y)=>x.t-y.t);
  if(a.length>=3){const s=a.map(x=>x.p).sort((x,y)=>x-y),med=s[Math.floor(s.length/2)];a=a.filter(x=>x.p>=med*0.4&&x.p<=med*2.5);}
  if(Number.isFinite(nowPrice)&&nowPrice>0){const today=Date.now();const last=a[a.length-1];if(!last||today-last.t>dayMs*0.5||last.p!==nowPrice)a.push({t:today,p:nowPrice});}
  const label=`<span class="ppf-hist-tag">Seen by shoppers · not verified by PricePulse</span>`;
  if(a.length<3){
    return `<div class="ppf-hist"><div class="ppf-list-h"><h2>Price history</h2>${label}</div><p class="ppf-muted">Price tracking started on ${H(storeName)}. The graph appears after a few more visits.</p></div>`;
  }
  const days=Math.max(1,Math.round((a[a.length-1].t-a[0].t)/dayMs));
  return ppHistDraw(a,label,`<p class="ppf-muted ppf-hist-note">${H(storeName)} · last ${days} day${days>1?'s':''}. Prices seen by PricePulse extension users, not verified.</p>`);
}
/* 30 Nov 2026: one history card look for Price Check (link products and catalog products) = product page style */
function ppHistDraw(a,chip,note,tag='div',cls=''){
  const fmt=n=>'₹'+Math.round(n).toLocaleString('en-IN');const dayMs=864e5;
  const W=1000,Ht=180,lo=Math.min(...a.map(x=>x.p)),hi=Math.max(...a.map(x=>x.p)),t0=a[0].t,t1=a[a.length-1].t||t0+1;
  const span=hi-lo||hi*0.02||1,top=hi+span*0.12,bot=lo-span*0.12;
  const X=t=>(t1===t0?0.5:(t-t0)/(t1-t0))*W,Y=v=>(1-(v-bot)/(top-bot))*Ht;
  let d='';a.forEach((x,i)=>{d+=(i?`L${X(x.t).toFixed(1)} ${Y(a[i-1].p).toFixed(1)}L${X(x.t).toFixed(1)} ${Y(x.p).toFixed(1)}`:`M${X(x.t).toFixed(1)} ${Y(x.p).toFixed(1)}`);});
  const area=`${d}L${W} ${Ht}L0 ${Ht}Z`;
  const avg=a.reduce((s,x)=>s+x.p,0)/a.length,cur=a[a.length-1].p;
  const days=Math.max(1,Math.round((t1-t0)/dayMs));
  const k=n=>n<1e4?fmt(n):'₹'+(n>=1e5?(n/1e5).toFixed(2).replace(/\.?0+$/,'')+'L':(n/1e3).toFixed(1).replace(/\.0$/,'')+'k');/* small prices in full (₹2,039 not ₹2k) */
  const dd=t=>new Date(t).toLocaleDateString('en-IN',{day:'numeric',month:'short'});
  const loAt=a.find(x=>x.p===lo),hiAt=a.find(x=>x.p===hi),pct=lo>0?Math.round((cur-lo)/lo*1000)/10:0;
  const status=cur<=lo?'<span class="ppf-hx-st is-low">Now at its lowest seen</span>':`<span class="ppf-hx-st">${pct}% above the lowest</span>`;
  const gid='pphx'+Math.random().toString(36).slice(2,7);
  return `<${tag} class="${cls} ppf-hist ppf-hx"><div class="ppf-hx-top"><div class="ppf-hx-ttl"><h2>Price history</h2>${chip}</div>${status}</div>
    <div class="ppf-hx-plot"><div class="ppf-hx-y"><span>${k(top)}</span><span>${k((top+bot)/2)}</span><span>${k(bot)}</span></div>
      <div class="ppf-hx-c"><svg viewBox="0 0 ${W} ${Ht}" preserveAspectRatio="none" role="img" aria-label="Price history">
        <defs><linearGradient id="${gid}l" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#E5484D"/><stop offset=".55" stop-color="#E8B954"/><stop offset="1" stop-color="#148362"/></linearGradient>
        <linearGradient id="${gid}a" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#E5484D" stop-opacity=".12"/><stop offset=".55" stop-color="#E8B954" stop-opacity=".08"/><stop offset="1" stop-color="#148362" stop-opacity=".02"/></linearGradient></defs>
        <line class="gl" x1="0" x2="${W}" y1="1" y2="1"/><line class="gl" x1="0" x2="${W}" y1="${Ht/2}" y2="${Ht/2}"/><line class="gl" x1="0" x2="${W}" y1="${Ht-1}" y2="${Ht-1}"/>
        <path d="${area}" fill="url(#${gid}a)"/>
        <line class="avg" x1="0" x2="${W}" y1="${Y(avg).toFixed(1)}" y2="${Y(avg).toFixed(1)}"/>
        <path d="${d}" fill="none" stroke="url(#${gid}l)" stroke-width="2.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>
        <span class="ppf-hx-avg" style="top:${(Y(avg)/Ht*100).toFixed(1)}%">Avg ${fmt(avg)}</span></div></div>
    <div class="ppf-hx-x"><span>${dd(t0)}</span><span>Today</span></div>
    <div class="ppf-hx-tiles"><div class="is-low"><small>↓ Lowest</small><b>${fmt(lo)}</b><em>on ${dd(loAt.t)}</em></div><div><small>Average</small><b>${fmt(avg)}</b><em>${a.length} prices</em></div><div class="is-high"><small>↑ Highest</small><b>${fmt(hi)}</b><em>on ${dd(hiAt.t)}</em></div></div>
    ${note}</${tag}>`;
}
const ownSeen=new Map();
/* category picker state, refreshed whenever the extension tells us more about the product */
function paintSearchBits(out,inf){
  const pick=out.querySelector('.ppf-catpick');
  if(pick&&inf.sure){
    pick.classList.remove('is-ask');
    const lab=pick.querySelector(':scope>span');if(lab)lab.textContent='Wrong stores?';
    pick.querySelectorAll('[data-ppf-pick]').forEach(b=>{const on=b.dataset.ppfPick===inf.cat;b.classList.toggle('is-on',on);if(on)b.setAttribute('aria-pressed','true');else b.removeAttribute('aria-pressed');});
  }
}
async function liveHistory(out,d,live,rerender){
  if(!out||!out.isConnected)return;
  const cands=[];
  const pr=d&&d.product;
  /* the linked page gave no price (pages built by script): use the latest price a shopper's extension saw, if it is recent */
  if(pr&&pr.store&&pr.key&&!(Number(pr.price)>0)&&!ownSeen.has(pr.store+'|'+pr.key)){
    const ph=await seenHistory(pr.store,pr.key);const last=ph[ph.length-1];
    const at=last?Date.parse(last.d+'T12:00:00+05:30'):0;
    if(last&&Number(last.p)>0&&Date.now()-at<2.5*864e5){
      ownSeen.set(pr.store+'|'+pr.key,{price:Number(last.p),seenAt:new Date(Math.min(at,Date.now())).toISOString()});
      try{rerender&&rerender();}catch(_){}
      return;
    }
    ownSeen.set(pr.store+'|'+pr.key,null);
  }
  if(pr&&pr.store&&pr.key&&Number(pr.price)>0)cands.push({store:pr.store,name:pr.storeName||pr.store,key:pr.key,price:Number(pr.price)});
  (d.rows||[]).forEach(r=>{if(r&&r.store&&r.key&&r.match!=='similar'&&r.match!=='no'&&Number(r.price)>0&&!cands.some(c=>c.store===r.store))cands.push({store:r.store,name:r.store,key:r.key,price:Number(r.price)});});
  if(!cands.length)return;
  cands.sort((x,y)=>x.price-y.price);
  const best=cands[0],sig=best.store+'|'+best.key+'|'+best.price;
  let box=out.querySelector('[data-ppf-hist]');
  if(!box){box=document.createElement('div');box.setAttribute('data-ppf-hist','');const bl=out.querySelector(':scope>.ppf-below'),lv=out.querySelector('[data-ppf-live]');if(bl)bl.prepend(box);else if(lv)lv.insertAdjacentElement('beforebegin',box);else out.appendChild(box);}
  if(box.dataset.sig===sig)return;
  box.dataset.sig=sig;
  const pts=await seenHistory(best.store,best.key);
  if(!out.isConnected||box.dataset.sig!==sig)return;
  const norm=x=>String(x||'').toLowerCase().replace(/[^a-z0-9]/g,'');const hit=ROTATE.find(([n])=>norm(n)===norm(best.store));const nm=hit?hit[0]:(best.name.charAt(0).toUpperCase()+best.name.slice(1)).replace(/-/g,' ');
  box.innerHTML=histChartHTML(pts,nm,best.price);
}

let lastApply=null;
window.addEventListener('ppf-cards',()=>{lastApply&&lastApply();});
/* without the extension: Admin offers + card rewards on the rows we already have */
async function plainOffers(out,link,p,info,extra){
  await Promise.all([loadAdminOffers(),loadCardRewards()]);
  const run=()=>{
    const rowsBox=out.querySelector('[data-ppf-rows]');if(!rowsBox||!out.isConnected)return;
    let base=p?catalogRows(p):unknownInfo(link,(info&&info.catOverride)||'',null,out.dataset.ppfQ||'').rows;
    if(extra&&extra.length)base=[...extra,...base.filter(r=>!extra.some(x=>sameStore(x.store,r.store)))];/* V433: a seen price replaces that store's search row */
    base=dropOddPrices(base);
    const cats=p&&p.category?[String(p.category).toLowerCase()]:info&&info.cat?[info.cat]:[];
    const dec=decorateRows(base,[],null,cats,r=>storeLabel(r.store));
    setRowsHTML(rowsBox,rowsHTML(sortRows(dec.rows),link));
    paintStack(out,dec.rows,cats);markScrollers(out);
  };
  lastApply=run;run();
}
/* ---------- AI-1 (Plan A): link compare on the server (works on phones, no extension needed) ----------
   Edge Function ai-link-compare: AI finds the same product on other stores (only links seen in real search results),
   the server reads each store page for the price (the AI's own price is never used). Rows come back like extension rows
   with src:'web' and show "From the web · Xm ago" (never "Verified"). Kill switch: window.PP_AI_LINK=false */
/* V442: ONE status bar above the store list. Light while stores are checked (logos tick as each store answers, rows still waiting shimmer),
   dark "Found on N stores" when done, plain note when nothing was found. Replaces the old "Checking other stores live…" line under the list. */
function liveBar(out){
  let b=out.querySelector('.ppf-pdb');if(b)return b;
  const rb=out.querySelector('[data-ppf-rows]');if(!rb)return null;
  let h=rb.previousElementSibling;while(h&&!h.classList.contains('ppf-list-h'))h=h.previousElementSibling;
  b=document.createElement('div');b.className='ppf-pdb';b.setAttribute('role','status');b.setAttribute('aria-live','polite');
  (h||rb).before(b);return b;
}
/* 3 Dec 2026 (user): when the check is done ("Found on N stores"), the page moves up ONCE so the result sits right under the header
   (the heading, search box and store chips no longer cover it). Not if the user has moved the page since this search began, not on a
   phone while the keyboard is open, and never twice for the same search. */
let upKey='',upT=0,upDone=true,upMove=0,barT=0,barSlowT=0;
if(!window.__ppfUp){window.__ppfUp=1;
  ['wheel','touchmove'].forEach(ev=>window.addEventListener(ev,()=>{upMove=Date.now();},{passive:true}));
  window.addEventListener('keydown',e=>{if(/^(Arrow(Up|Down)|Page(Up|Down)|Home|End| )$/.test(e.key))upMove=Date.now();},true);
}
function resultUp(out){
  if(upDone||!/^#\/find\//.test(location.hash||''))return;upDone=true;
  setTimeout(()=>{
    if(upMove>upT||!out.isConnected||!/^#\/find\//.test(location.hash||''))return;
    const ae=document.activeElement;if(ae&&/^(INPUT|TEXTAREA)$/.test(ae.tagName)&&window.matchMedia('(pointer:coarse)').matches)return;
    const hd=document.querySelector('.site-header'),off=hd&&/sticky|fixed/.test(getComputedStyle(hd).position)?Math.round(hd.getBoundingClientRect().bottom):0;
    const top=Math.round(out.getBoundingClientRect().top+window.scrollY-Math.max(0,off)-12);
    if(top-window.scrollY<60)return;/* already there (or the user is further down) */
    window.scrollTo({top,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  },450);
}
/* 4 Dec 2026 (Q10-B): a product NOT in the catalog, sold out on its store and in stock nowhere we checked = "Tell me when it's back"
   (premium window.ppStock, link alert "u:<link>": mail when PricePulse sees it in stock at any store, button -> this Find page) */
const storeSlugOf=x=>{const k=storeKey(x),all=window.PRICEPULSE_CATALOG_STORES||{};return Object.keys(all).find(sl=>normStore((all[sl]||{}).slug||sl)===k)||'';};
function stockLink(out){
  const card=out.querySelector('.ppf-main:not([data-product-id])'),acts=card&&card.querySelector('.ppf-acts.ppf-track'),link=out._ppLink;
  if(!acts||!window.ppStock||!link||link.isText||!/^https:\/\//.test(link.url||'')||acts.querySelector('.ppf-stock'))return;
  const slug=storeSlugOf(link.store);if(!slug)return;
  const name=(card.querySelector('h1')||{}).textContent||'',img=(card.querySelector('.ppf-img img')||{}).src||'';
  acts.insertAdjacentHTML('beforeend',window.ppStock.html('u:'+link.url,'ppf-act ppf-stock',name.trim(),{store:slug,url:link.url,image:/^https:\/\//.test(img)?img:''}));
}
function paintBar(out,rows,state,mode){
  const b=liveBar(out);if(!b)return;
  if(upKey!==location.hash){upKey=location.hash;upT=Date.now();upDone=false;}
  const list=(rows||[]).filter(r=>r&&r.store&&r.match!=='similar');
  const ok=r=>Number.isFinite(r.price)&&r.inStock!==false;
  /* store link page: a same-product photo from another store fills the shopper's saved row (savePhoto) */
  {const fl=/^#\/find\/(https[^?#]*)/.exec(location.hash);if(fl){const ph=list.map(r=>r.img||r.image||'').find(u=>/^https:\/\//.test(u)&&!/(media-amazon|ssl-images-amazon|images-amazon)\./i.test(u));if(ph)savePhoto(decodeURIComponent(fl[1]),ph);}}
  const done=list.filter(ok);
  const lg=(r,y)=>`<span class="ppf-pdb-lg${y?' is-ok':''}">${logo(r.store)}${y?'<i aria-hidden="true">✓</i>':''}</span>`;
  clearTimeout(barSlowT);
  if(state==='wait'){
    const n=list.length;
    /* 3 Dec 2026: a first check of a product nobody looked up before can take up to 45 seconds (many stores, some answer slowly):
       after 20 seconds the line says so instead of "usually 10 to 20 seconds" */
    if(!b.classList.contains('is-wait'))barT=Date.now();
    const slow=Date.now()-barT>20000,tm=slow?'taking a little longer, some stores answer slowly':'usually 10 to 20 seconds';
    if(!slow)barSlowT=setTimeout(()=>{if(out.isConnected&&b.isConnected&&b.classList.contains('is-wait'))paintBar(out,rows,state,mode);},20500-(Date.now()-barT));
    const t=mode==='ai'?['Finding this product on other stores…','This can take up to 30 seconds']:mode==='cache'?['Looking up prices…','Just a few seconds']:done.length<n?[`Checking ${n} stores live…`,`${done.length} of ${n} done · ${tm}`]:['Checking more stores live…',`${done.length} found so far · ${tm}`];
    const w=mode==='live'&&n?Math.min(90,Math.max(8,Math.round(done.length/n*100))):35;
    b.className='ppf-pdb is-wait'+(mode==='live'?'':' is-run');
    b.innerHTML=`<span class="ppf-pdb-ic" aria-hidden="true"></span><div class="ppf-pdb-tx"><b>${t[0]}</b><span>${t[1]}</span></div><div class="ppf-pdb-logos">${list.slice(0,8).map(r=>lg(r,ok(r))).join('')}</div><span class="ppf-pdb-bar" style="width:${w}%"></span>`;
    return;
  }
  if(!done.length){b.className='ppf-pdb is-none';b.innerHTML=`<span class="ppf-pdb-ic" aria-hidden="true">i</span><div class="ppf-pdb-tx"><b>No prices found right now</b><span>Open a store below, or track this product and we will add it.</span></div>`;if(list.some(r=>r.inStock===false))stockLink(out);return;}
  const safe=done.filter(r=>!riskOf(r,done)),srt=(safe.length?safe:done).slice().sort((a,c)=>a.price-c.price),lo=srt[0],gap=srt[srt.length-1].price-lo.price;
  syncHead(out,list);
  resultUp(out);
  const was=b.classList.contains('is-ok');
  b.className='ppf-pdb is-ok'+(was?'':' is-pop');
  b.innerHTML=`<span class="ppf-pdb-ic" aria-hidden="true">✓</span><div class="ppf-pdb-tx"><b>Found on ${done.length} store${done.length>1?'s':''}</b><span>Best price <em>${M(lo.price)} on ${H(storeLabel(lo.store))}</em>${gap>0?` · up to ${M(gap)} less than other stores`:''}</span></div><div class="ppf-pdb-logos">${srt.slice(0,6).map(r=>lg(r,true)).join('')}</div>`;
}
const aiCache=new Map();
function aiWanted(link,p){
  if(window.PP_AI_LINK===false||!link||link.isText||!/^https?:\/\//i.test(link.url||''))return false;
  if(p&&catalogRows(p).filter(r=>Number.isFinite(r.price)).length>=3)return false;
  return typeof supabaseClient!=='undefined'&&!!supabaseClient;
}
function aiLinkUrl(u){try{const a=window.ppAffiliateUrl?window.ppAffiliateUrl(u):null;return (a&&a.url)||u;}catch(_){return u;}}
function aiPricedCount(d){return ((d&&d.rows)||[]).filter(r=>r&&r.match!=='similar'&&r.match!=='no'&&Number(r.price)>0).length;}
function aiMerge(e,a){
  if(!a||!a.ok)return e||{};
  e=e||{};
  const rows=[...(e.rows||[])];
  (a.rows||[]).forEach(r=>{if(!rows.some(x=>x&&sameStore(x.store,r.store)&&x.match!=='similar'&&x.match!=='no'))rows.push(r);});
  const ep=e.product&&(e.product.title||e.product.name)?e.product:null;
  return {...e,product:ep||a.product,rows,error:rows.length?undefined:e.error};
}
function aiFind(link,info,p){
  const key=link.url;
  if(aiCache.has(key))return aiCache.get(key);
  const cat=String((p&&p.category)||(info&&info.cat)||'').toLowerCase();
  const pr=Promise.race([
    supabaseClient.functions.invoke('ai-link-compare',{body:{url:link.url,cat}}).then(r=>r.error?{ok:false,error:String(r.error.message||r.error)}:(r.data||{ok:false})),
    new Promise(res=>setTimeout(()=>res({ok:false,error:'timeout'}),70000))
  ]).catch(()=>({ok:false,error:'failed'}));
  aiCache.set(key,pr);
  pr.then(r=>{if(!r||!r.ok)aiCache.delete(key);});
  return pr;
}
/* V433 STEP 5: shared cache for a typed / photo NAME. Prices any shopper's PricePulse extension saw in the last 7 days (V446, was 48 h)
   (RPC pp_ext_price_by_name). Never "Verified": rows show "Seen Xh ago". Same whole-word rule as the catalog (K.nameFits).
   Different storage variants: the one most stores have wins; NEWEST row per store (V446: an old cheaper price must not beat a fresh one); prices far from the rest are dropped. */
/* V434 STEP 6 naap-tol: where each Find answer came from (site / cache / extension / ai / none), one log per search. No user data. */
const findLogged=new Set();
function logFind(link,src,stores){
  if(!link||typeof supabaseClient==='undefined'||!supabaseClient)return;
  const k=(link.key||link.url)+'|'+renderToken;if(findLogged.has(k))return;findLogged.add(k);
  try{supabaseClient.rpc('pp_log_find',{p_kind:link.isText?'name':'link',p_source:src,p_q:String(link.isText?link.query:(link.store||'')).slice(0,120),p_stores:stores|0}).then(()=>{},()=>{});}catch(_){}
}
const nameSeenCache=new Map();
function seenByName(q){
  q=String(q||'').replace(/\s+/g,' ').trim().slice(0,80);
  if(!q||!K.nameFits||typeof supabaseClient==='undefined'||!supabaseClient)return Promise.resolve([]);
  const key=q.toLowerCase();if(nameSeenCache.has(key))return nameSeenCache.get(key);
  const pr=Promise.race([supabaseClient.rpc('pp_ext_price_by_name',{p_q:q}),new Promise(r=>setTimeout(()=>r(null),6000))]).then(r=>{
    const list=(r&&!r.error&&Array.isArray(r.data)?r.data:[]).filter(x=>x&&x.store&&/^https:\/\//.test(x.url||'')&&Number(x.price)>0&&K.nameFits(q,x.title));
    if(!list.length)return [];
    const sig=x=>String(x.title||'').toLowerCase().replace(/(\d+)\s*(gb|tb)\b/g,'$1$2').split(/[^a-z0-9]+/).filter(w=>/^\d+(gb|tb)$/.test(w)).sort().join(' ');
    const groups=new Map();list.forEach(x=>{const g=sig(x);if(!groups.has(g))groups.set(g,[]);groups.get(g).push(x);});
    const nStores=a=>new Set(a.map(x=>storeKey(x.store))).size,minP=a=>Math.min(...a.map(x=>Number(x.price)));
    const pick=[...groups.values()].sort((a,b)=>nStores(b)-nStores(a)||minP(a)-minP(b))[0];
    const best=new Map();pick.forEach(x=>{const k=storeKey(x.store),o=best.get(k);if(!o||Date.parse(x.seen_at||0)>Date.parse(o.seen_at||0))best.set(k,x);});
    let rows=[...best.values()];
    const ps=rows.map(x=>Number(x.price)).sort((a,b)=>a-b),med=ps[Math.floor(ps.length/2)];
    if(rows.length>=3)rows=rows.filter(x=>x.price>=med*.6&&x.price<=med*1.6);
    return rows.map(x=>({store:x.store,url:aiLinkUrl(x.url),raw:x.url,img:/^https:\/\//.test(x.image||'')?x.image:'',price:Number(x.price),mrp:Number(x.mrp)||null,inStock:true,seenAt:x.seen_at,match:'exact',kind:'live',seen:true,title:x.title}));
  }).catch(()=>[]);
  nameSeenCache.set(key,pr);pr.then(r=>{if(!r.length)nameSeenCache.delete(key);});
  return pr;
}
/* V447 P2c FINGERPRINT CACHE: every store page extension users saw in the last 7 days with the same model key as this title
   (RPC pp_ext_price_by_fp, SQL pp_fp_key = model codes + model words), then K.same (brand + model + variant) on each:
   newest fitting page per store, an exact one before a 'similar' (variant not named) one.  */
const fpSeenCache=new Map();
const colorClash=(a,b)=>!!(K.colorClash&&a&&b&&K.colorClash(a,b));
function seenByFp(title){
  const t=String(title||'').trim().slice(0,400);
  if(!t||typeof supabaseClient==='undefined'||!supabaseClient)return Promise.resolve([]);
  if(fpSeenCache.has(t))return fpSeenCache.get(t);
  const pr=Promise.race([supabaseClient.rpc('pp_ext_price_by_fp',{p_title:t}),new Promise(r=>setTimeout(()=>r(null),6000))]).then(r=>{
    /* 6 Dec 2026 ONE SYSTEM: the pick rule (same model, colour, newest per store) is engine.js E.pickSeen - the same one the extension panel uses */
    const E=window.__ppEngine;if(!E||!E.pickSeen)return [];
    return E.pickSeen(t,r&&!r.error&&Array.isArray(r.data)?r.data:[],x=>storeKey(x.store)).map(({x,match})=>({store:x.store,url:aiLinkUrl(x.url),raw:x.url,img:/^https:\/\//.test(x.image||'')?x.image:'',price:Number(x.price),mrp:Number(x.mrp)||null,inStock:true,seenAt:x.seen_at,match,kind:'live',seen:true,title:x.title}));
  }).catch(()=>[]);
  fpSeenCache.set(t,pr);pr.then(v=>{if(!v.length)fpSeenCache.delete(t);});
  return pr;
}
/* V443: a link without the extension (phones): what extension users saw for this exact store page in the last 7 days
   (RPC pp_ext_price_by_link: page title, photo, its own price, other stores found live) + the shared name cache for its model */
const linkSeenCache=new Map();
function seenByLink(link){
  if(!link||link.isText||!/^https:\/\//i.test(link.url||'')||typeof supabaseClient==='undefined'||!supabaseClient)return Promise.resolve(null);
  if(linkSeenCache.has(link.url))return linkSeenCache.get(link.url);
  const pr=Promise.race([supabaseClient.rpc('pp_ext_price_by_link',{p_url:link.url}),new Promise(r=>setTimeout(()=>r(null),6000))]).then(async r=>{
    const d=r&&!r.error&&r.data&&r.data.ok?r.data:null;if(!d||!d.title)return null;
    const t=String(d.title),own=link.store||d.store;
    const fit=x=>!!(x&&x.title)&&K.same(t,x.title)!==null;
    const rows=[];
    if(Number(d.price)>0)rows.push({store:own,url:aiLinkUrl(link.url),raw:link.url,price:Number(d.price),mrp:Number(d.mrp)||null,inStock:true,seenAt:d.seen_at,match:'exact',kind:'live',seen:true,title:t});
    (d.rows||[]).filter(x=>x&&x.store&&/^https:\/\//.test(x.url||'')&&Number(x.price)>0&&fit(x)&&(!window.__ppEngine||window.__ppEngine.inBand(x.price,d.price))).forEach(x=>{if(!rows.some(y=>sameStore(y.store,x.store)))rows.push({store:x.store,url:aiLinkUrl(x.url),raw:x.url,price:Number(x.price),mrp:Number(x.mrp)||null,inStock:true,seenAt:x.seen_at,match:colorClash(t,x.title)?'similar':'exact',kind:'live',seen:true,title:x.title});});
    (await seenByFp(t)).forEach(x=>{if(sameStore(x.store,own)||(window.__ppEngine&&!window.__ppEngine.inBand(x.price,d.price)))return;const i=rows.findIndex(y=>sameStore(y.store,x.store));if(i<0)rows.push(x);else if(rows[i].match==='similar'&&x.match==='exact')rows[i]=x;});/* an exact page of that store beats a similar one */
    return {title:t,image:/^https:\/\//.test(d.image||'')?d.image:'',rows};
  }).catch(()=>null);
  linkSeenCache.set(link.url,pr);pr.then(v=>{if(!v)linkSeenCache.delete(link.url);});
  return pr;
}
async function liveBlock(out,link,p,info){
  const box=out.querySelector('[data-ppf-live]');if(!box)return;
  /* V440 STEP 5: a NAME search uses the shared cache first; on desktop the newest cached store page is handed to the extension, which checks the other stores live */
  const nameQ=link.isText&&!p;
  const nameRows=()=>unknownInfo(link,(info&&info.catOverride)||'',null,out.dataset.ppfQ||'').rows;
  if(nameQ)paintBar(out,nameRows(),'wait','cache');
  const seen=nameQ?await seenByName(out.dataset.ppfQ||link.query):[];
  const simSeen=[];/* 2 Dec 2026: cache rows that are only "similar" (another colour / unsure variant) */
  const simHTML=list=>list.length?`<div class="ppf-list-h"><h2>Similar products</h2><span class="ppf-muted">Not the exact same product. Check before you buy.</span></div>${rowsHTML(sortRows(list),null,true)}`:'';
  /* P4a (30 Nov 2026): a CATALOG product without the extension (phones) also gets the stores extension users saw in the last 7 days
     (same model key + K.same), only for stores the catalog has no price for, and not far from the catalog price (0.4x-3x) */
  if(p){
    const cr=catalogRows(p),lo=(lowestOf(cr)||{}).price||0;
    (await seenByFp(`${p.name||''} ${p.variant||''}`)).forEach(x=>{
      if(cr.some(r=>sameStore(r.store,x.store)&&Number.isFinite(r.price)))return;
      if(lo&&(x.price<lo*0.4||x.price>lo*3))return;
      if(x.match==='similar'){simSeen.push(x);return;}
      if(!seen.some(y=>sameStore(y.store,x.store)))seen.push(x);
    });
  }
  if(!box.isConnected)return;
  const seed=seen.filter(r=>r.raw).sort((a,b)=>Date.parse(b.seenAt||0)-Date.parse(a.seenAt||0))[0]||null;
  if(nameQ){const ph=seen.filter(r=>r.img).sort((a,b)=>Date.parse(b.seenAt||0)-Date.parse(a.seenAt||0))[0];if(ph)fillProduct(out,link,{image:ph.img},false);}
  const ok=link.isText?(seed?await waitExtension():false):await waitExtension();
  if(!box.isConnected)return;
  /* V443/V444: a link first uses what extension users saw (phones AND desktop); with the extension those rows show at once and the live check then
     refreshes them ("Seen just now") and adds stores. AI only after that, and only if fewer than 2 prices were found. */
  let linkC=null;
  const mergeSeen=base=>{if(!seen.length)return base;const pr=r=>Number.isFinite(r.price);return [...seen.filter(x=>!base.some(r=>pr(r)&&sameStore(r.store,x.store))),...base.filter(r=>pr(r)||!seen.some(x=>sameStore(x.store,r.store)))];};
  if(!link.isText&&!p){
    paintBar(out,unknownInfo(link,(info&&info.catOverride)||'',null,out.dataset.ppfQ||'').rows,'wait','cache');
    linkC=await seenByLink(link);
    if(!box.isConnected)return;
    if(linkC){
      seen.push(...linkC.rows.filter(r=>r.match!=='similar'));simSeen.push(...linkC.rows.filter(r=>r.match==='similar'));
      if(!out.dataset.ppfQ)out.dataset.ppfQ=cleanQuery(cleanHeading(linkC.title,link.store))||'';
      fillProduct(out,link,{title:linkC.title,read:'page',image:linkC.image},false);
      if(ok){const rb=out.querySelector('[data-ppf-rows]');if(rb)setRowsHTML(rb,rowsHTML(sortRows(mergeSeen(unknownInfo(link,(info&&info.catOverride)||'',null,out.dataset.ppfQ||'').rows).map(r=>r.kind==='search'?{...r,wait:true}:r)),link));}
    }
  }
  const useAi=aiWanted(link,p)&&!(linkC&&linkC.rows.length>=2);
  if(!ok&&!useAi){
    if(!p)logFind(link,seen.length?'cache':'none',seen.length);
    plainOffers(out,link,p,info,seen);
    paintBar(out,dropOddPrices(p?[...seen,...catalogRows(p).filter(r=>!seen.some(x=>sameStore(x.store,r.store)))]:[...seen,...nameRows()]),'done');/* V446: catalog products without the extension also get the "Found on N stores" strip; P4a + seen stores */
    if(seen.length||simSeen.length){box.innerHTML=`${seen.length?`<p class="ppf-muted ppf-live-none">Prices seen by PricePulse extension users in the last 7 days. Not verified. Check the store page before you buy.</p>`:''}${simHTML(simSeen.filter(x=>!seen.some(y=>sameStore(y.store,x.store))))}`;return;}
    if(canOfferInstall())box.innerHTML=`<div class="ppf-ext-note"><b>Live prices from every store</b><span>Add the free PricePulse extension and this page also checks other stores live for this exact product.</span><a class="ppx-btn ppx-btn-ghost" href="${H(EXT_STORE_URL)}" target="_blank" rel="noopener">Add to Chrome</a></div>`;
    return;
  }
  let barMode=ok?'live':'ai';
  box.innerHTML='';
  paintBar(out,p?catalogRows(p):[...seen,...unknownInfo(link,(info&&info.catOverride)||'',null,out.dataset.ppfQ||'').rows.filter(r=>!seen.some(x=>sameStore(x.store,r.store)))],'wait',barMode);
  /* called for every progress message (final=false) and once for the result (final=true) */
  const apply=(d,final)=>{
    if(!d||!box.isConnected)return;
    /* V441: on a NAME search a live row must also fit the typed name (same whole-word rule as the cache), else it is only "Similar" (airpods 4 != AirPods 5) */
    const srcP=Number(d.product&&d.product.price)||0;
    /* V446: a row far below / above the product's own price is an accessory or a bundle (₹200 strap for a ₹1,399 watch): not shown at all, not even as Similar */
    const refP=srcP||(p&&(lowestOf(catalogRows(p))||{}).price)||0,oddP=r=>!!refP&&Number.isFinite(r.price)&&(r.price<refP*0.4||r.price>refP*3);/* V273: an "exact" price far from the pasted product's price is most likely another size / variant */
    const srcT=!nameQ&&!p?String((linkC&&linkC.title)||(d.product&&(d.product.title||d.product.name))||''):'';/* V444: the saved page title (full, with RAM/storage) beats the early progress title */
    const live=(d.rows||[]).filter(r=>r&&r.store&&r.url&&r.match!=='no').map(r=>({store:r.store,url:aiLinkUrl(r.url),price:Number(r.price)||null,inStock:r.inStock!==false,seenAt:r.seenAt||new Date().toISOString(),match:r.match==='similar'||(srcP&&Number(r.price)&&(r.price<srcP*0.6||r.price>srcP*1.6))||(nameQ&&!(r.title&&K.nameFits&&K.nameFits(out.dataset.ppfQ||link.query,r.title)))||(!!srcT&&!!r.title&&(K.same(srcT,r.title)===null||colorClash(srcT,r.title)))?'similar':'exact',kind:r.src==='web'?'web':'live',quick:!!r.quick,delivery:r.delivery||'',deliveryCharge:r.deliveryCharge||''})).filter(r=>!oddP(r));
    const rowsBox=out.querySelector('[data-ppf-rows]');
    /* 2 Dec 2026: the price seen on this exact page (with its real time) first; the day-by-day history only as a fallback (its time is "noon of that day": a price seen 15 min ago read "Seen 10h ago") */
    if(!p&&d.product&&!Number(d.product.price)){const own=linkC&&linkC.rows.find(r=>r.match!=='similar'&&Number(r.price)>0&&sameStore(r.store,d.product.store)),o=own?{price:own.price,seenAt:own.seenAt}:ownSeen.get(d.product.store+'|'+d.product.key);if(o&&o.price){d.product.price=o.price;d.product.seenAt=o.seenAt;}}
    if(nameQ&&d.product&&Number(d.product.price)>0&&d.product.store&&!live.some(r=>r.match==='exact'&&sameStore(r.store,d.product.store)))live.push({store:d.product.store,url:aiLinkUrl(seed.raw),price:Number(d.product.price),inStock:d.product.inStock!==false,seenAt:d.product.seenAt||new Date().toISOString(),match:'exact',kind:'live'});
    const inf=p?null:unknownInfo(link,(info&&info.catOverride)||'',nameQ?null:d.product,out.dataset.ppfQ||'');
    let base=p?catalogRows(p):inf.rows.map(r=>r.kind==='link'&&Number(d.product?.price)?{...r,price:Number(d.product.price),kind:d.product.src==='web'?'web':'live',seenAt:d.product.seenAt||new Date().toISOString()}:r);
    base=mergeSeen(base);
    let merged=[...base];
    /* V446: an extension row only replaces a cached row of the same store when it is not older (its own 12 h old cache must not beat a price seen 30 min ago) */
    live.filter(r=>r.match==='exact').forEach(r=>{const i=merged.findIndex(x=>sameStore(x.store,r.store));if(i<0)merged.push(r);else if(!Number.isFinite(merged[i].price)||(merged[i].seen&&Date.parse(r.seenAt||0)>=Date.parse(merged[i].seenAt||0)))merged[i]=r;});
    /* a store that already has a priced row does not also need its "Search results" row */
    merged=merged.filter(r=>r.kind!=='search'||!merged.some(x=>x!==r&&x.kind!=='search'&&sameStore(x.store,r.store)));
    merged=dropOddPrices(merged);
    {const pd=d.product,n=pd&&!pd.ratingFrom&&pd.rating?Number(String(pd.ratingCount||'').replace(/[^\d]/g,'')):0;const sr=pd&&pd.sellerRisk&&/^(low|new)$/.test(pd.sellerRisk.k)?pd.sellerRisk:null;if((n>0&&n<10)||sr)merged=merged.map(r=>sameStore(r.store,pd.store)&&r.match!=='similar'?{...r,few:n>0&&n<10?n:0,seller:sr}:r);}/* Q4 rules 3 + 4: the pasted link's own page */
    merged=merged.map(r=>!final&&r.kind==='search'?{...r,wait:true}:final&&r.kind==='live'&&!r.seen&&live.includes(r)&&Date.now()-Date.parse(r.seenAt||0)<6e5?{...r,fresh:true}:r);
    /* V445: the extension sometimes reads OTHER products' discount badges as bank offers ("-₹11,745 44% off G (Arctic White, 128 GB) 6 GB RAM") - drop text that names
       a product (GB / RAM / "% OFF₹") and any single offer worth more than a quarter of the price */
    const offPrice=srcP||Math.min(...(d.rows||[]).map(r=>Number(r&&r.price)).filter(x=>x>0),Infinity);
    /* ...and a coupon for another kind of product ("Unlock Air fryer coupon" on a phone page): both kinds known (CAT_WORDS) and different */
    const ownCat=guessCat(String(srcT||(d.product&&(d.product.title||d.product.name))||out.dataset.ppfQ||''))||(inf&&inf.cat)||'';
    const otherKind=t=>{const c=guessCat(String(t||''));return !!c&&!!ownCat&&c!==ownCat;};
    const offersAll=(d.offers||[]).filter(o=>o&&o.text&&!/\d\s*GB\b|\bRAM\b|OFF\s*₹/i.test(o.text)&&!(Number(o.value)>0&&Number.isFinite(offPrice)&&Number(o.value)>offPrice*0.25)&&!otherKind(o.text)).slice(0,8);
    if(adminOffers===null)loadAdminOffers().then(()=>{if(box.isConnected)apply(d,final);});
    const cats=((d.product&&d.product.category)||[]).map(c=>String(c).toLowerCase());
    const srcRow=d.product?merged.find(r=>Number.isFinite(r.price)&&r.inStock!==false&&sameStore(r.store,d.product.store)):null;
    if(cardRewards===null)loadCardRewards().then(()=>{if(box.isConnected)apply(d,final);});
    const dec=decorateRows(merged,offersAll,srcRow,cats,r=>(d.product&&sameStore(r.store,d.product.store)&&d.product.storeName)||storeLabel(r.store));
    merged=dec.rows;const srcHasPanel=dec.srcHasPanel;
    lastApply=()=>apply(d,final);
    if(rowsBox)setRowsHTML(rowsBox,rowsHTML(sortRows(merged),link));
    if(final)out.dataset.ppfDone='1';
    paintStack(out,merged,cats);markScrollers(out);
    paintBar(out,merged,final?'done':'wait',barMode);
    if(inf)paintSearchBits(out,inf);
    if(!p&&d.product)fillProduct(out,link,nameQ?{image:d.product.image,images:d.product.images}:d.product,final);
    if(!p)liveHistory(out,d,live,()=>apply(d,final)).catch(()=>{});
    const similar=live.filter(r=>r.match==='similar');
    simSeen.forEach(x=>{if(!similar.some(y=>sameStore(y.store,x.store)))similar.push(x);});
    /* 6 Dec 2026 ONE SYSTEM: a 'similar' price far from this product's price is another product (a ₹538 cover for a ₹27,990 phone): engine.js E.inBand, the panel uses the same */
    {const own=linkC&&linkC.rows.find(r=>r.match!=='similar'&&Number(r.price)>0&&sameStore(r.store,link.store)),ref=refP||Number(d.product&&d.product.price)||(own&&own.price)||0;/* the pasted link's own price */
     if(ref&&window.__ppEngine)for(let i=similar.length-1;i>=0;i--)if(Number.isFinite(similar[i].price)&&!window.__ppEngine.inBand(similar[i].price,ref))similar.splice(i,1);}
    for(let i=similar.length-1;i>=0;i--)if(merged.some(r=>Number.isFinite(r.price)&&sameStore(r.store,similar[i].store)))similar.splice(i,1);/* that store has the exact product in the list */
    const offers=offersAll;
    const seenNote=merged.some(r=>r.seen)?`<p class="ppf-muted ppf-live-none">Prices seen by PricePulse extension users in the last 7 days. Not verified. Check the store page before you buy.</p>`:'';
    if(final&&!live.length&&!offers.length&&!similar.length){setRowsHTML(box,seenNote||(d.error?'':`<p class="ppf-muted ppf-live-none">No other store has this exact product right now.</p>`));return;}
    setRowsHTML(box,`${seenNote}${offers.length&&!srcHasPanel?offersPanelHTML(offers,NaN,null,'',true,'_page',true):''}${simHTML(similar)}`);
  };
  let d;
  if(ok){
    d=await askExtension(nameQ?seed.raw:link.url,pd=>apply(pd,false));
    /* AI-1: the extension found fewer than 2 priced stores -> the AI search adds more (web rows never replace extension rows) */
    if(useAi&&aiPricedCount(d)<2){barMode='ai';apply(d,false);d=aiMerge(d,await aiFind(link,info,p));}
  }else{
    d=await aiFind(link,info,p);
    if(!d||!d.ok){if(!p)logFind(link,'none',0);if(box.isConnected){box.innerHTML='';plainOffers(out,link,p,info,seen);paintBar(out,p?catalogRows(p):[...seen,...unknownInfo(link,(info&&info.catOverride)||'',null,out.dataset.ppfQ||'').rows],'done');}return;}
  }
  apply(d,true);
  if(!p){const rs=((d&&d.rows)||[]).filter(r=>r&&r.match==='exact'&&Number(r.price)>0&&(!nameQ||(r.title&&K.nameFits&&K.nameFits(out.dataset.ppfQ||link.query,r.title)))),web=rs.filter(r=>r.src==='web').length;logFind(link,rs.length>web?'extension':web?'ai':seen.length?'cache':'none',rs.length||seen.length);}
}

/* ---------- welcome page (opened by the extension after install) ---------- */
function renderWelcome(){
  if(!/^#\/welcome/.test(location.hash))return;
  const on=hasExtension();
  const test=[['Amazon','https://www.amazon.in/'],['Flipkart','https://www.flipkart.com/'],['Croma','https://www.croma.com/'],['Vijay Sales','https://www.vijaysales.com/'],['Reliance Digital','https://www.reliancedigital.in/']];
  const feats=[
    [ei('chart'),'Price history on every product page','See the real price over time and a clear Deal Score: buy now or wait.'],
    ['✅','Verified prices at other stores','The same product on other stores, checked by PricePulse. The lowest one is marked.'],
    ['🔗','Paste any link','Paste a product link in the search box to compare every store.'],
    [ei('bell'),'Price alerts','Set your target price and we tell you when it drops.']];
  window.ppShowPage('welcome',`<div class="ppx-product ppx-list-page container ppf-page ppf-welcome">${K.crumbs('Welcome')}
    <section class="ppf-hero">
      ${on?'<span class="ppf-installed">✓ PricePulse extension is installed</span>':''}
      <h1>Welcome to <span class="ppx-gold-text">PricePulse</span></h1>
      <p>${on?'PricePulse now works on your favourite shopping sites. Open any product to see it in action.':'Install the free PricePulse extension to see price history and verified prices right on store pages.'}</p>
      ${!on&&EXT_STORE_URL?`<a class="ppx-btn ppx-btn-primary" href="${H(EXT_STORE_URL)}" target="_blank" rel="noopener">Add to Chrome, it's free</a>`:''}
      <div class="ppf-test"><span>Test it live on</span>${test.map(([n,u])=>`<a href="${u}" target="_blank" rel="noopener">${logo(n)}<i>↗</i></a>`).join('')}</div>
      ${on?'<p class="ppf-tip">Tip: click the puzzle icon in Chrome and pin PricePulse so it is always one click away.</p>':''}
    </section>
    <section class="ppf-feats">${feats.map(([i,t,s])=>`<div class="ppf-card ppf-feat"><span class="ppf-feat-ic" aria-hidden="true">${i}</span><b>${t}</b><p>${s}</p></div>`).join('')}</section>
    <section class="ppf-welcome-paste">${pastePill()}</section>
  </div>`);
  document.title='Welcome | PricePulse';
  bindPage(document.querySelector('.ppf-welcome'),null);
}

window.ppRegisterRoute('find',routeFind);
window.ppRegisterRoute('welcome',renderWelcome);

/* ---------- V276 (P14): product page = the same Saving stack as the Price Check page ----------
   Desktop: in the left column under the photo, next to "All stores" (sticky). Phones/tablets: under "All stores".
   Coupons and bank offers of the picked store show inside the stack (light cards, no dark blocks). */
(function(){
  let t=0;
  function build(p){
    const cats=p.category?[String(p.category).toLowerCase()]:[];
    stackCats=cats;
    const rows=catalogRows(p).filter(r=>Number.isFinite(r.price)&&r.inStock!==false).map(r=>{const all=adminOffersFor(r.store,cats);return {...r,all,plan:plan(r.store,r.price,all)};});
    if(!rows.length)return null;/* no store price at all = "No prices yet" card (NOPRICE) */
    const html=stackHTML(rows);if(!html)return null;
    const lo=rows.slice().sort((a,b)=>a.plan.final-b.plan.final)[0];
    const r=(stackPick&&rows.find(x=>sameStore(x.store,stackPick)))||lo;
    return {html,r};
  }
  /* V284: on wide screens (>=1200px) the Saving stack is the 3rd column of the top row; below that it stays a full-width block under the top row */
  function placePof(host){
    const top=host&&host.querySelector('.ppx-top'),el=host&&host.querySelector('.ppf-pof');if(!top||!el)return;
    const wide=window.innerWidth>=1200;
    if(wide){if(el.parentElement!==top)top.appendChild(el);top.classList.add('ppf-top3');}
    else{top.classList.remove('ppf-top3');if(el.parentElement!==host||el.previousElementSibling!==top)top.after(el);}
  }
  window.addEventListener('resize',()=>{const h=document.querySelector('.ppx-product[data-product-id]');if(h){placePof(h);fitStack(h.querySelector('.ppf-pof'));}});
  /* V286: on wide screens the stack fills its whole column, so show as many card rewards as fit (at least 3, the rest behind "View all") - no blank space under the cards */
  function fitStack(el){
    const st=el&&el.querySelector('.ppf-stack');if(!st)return;
    const rows=[...st.querySelectorAll('.ppf-stk-cards .ppf-cr')];if(!rows.length)return;
    const sy=st.scrollTop;/* 3 Dec 2026: same as fitFind, the scroll stays */
    rows.forEach((r,i)=>r.classList.toggle('is-fit-off',i>=3));
    if(st.closest('.ppf-top3')&&!st.classList.contains('is-sheet'))for(let i=3;i<rows.length;i++){rows[i].classList.remove('is-fit-off');if(st.scrollHeight>st.clientHeight+1){rows[i].classList.add('is-fit-off');break;}}
    const vb=st.querySelector('[data-ppf-vall="cards"]');
    if(vb)vb.hidden=rows.filter(r=>!r.classList.contains('is-fit-off')).length>=(Number(vb.dataset.total)||rows.length);
    if(st.scrollTop!==sy)st.scrollTop=sy;
  }
  async function ensure(force){
    t=0;
    const host=document.querySelector('.ppx-product[data-product-id]');if(!host)return;
    const id=host.dataset.productId,top=host.querySelector('.ppx-top');if(!top||!host.querySelector('.ppx-stores'))return;
    /* V277 (P19): the stack is a full-width block right under the photo + stores (was: left column, sticky) */
    let el=host.querySelector('.ppf-pof');
    if(el&&el.dataset.for===id&&!force){placePof(host);return;}
    await Promise.all([loadAdminOffers(),loadCardRewards()]);
    const p=(K.productIndex(true)||[]).find(x=>String(x.id)===String(id));if(!p||!host.isConnected)return;/* any product, live or not */
    const b=build(p);el=host.querySelector('.ppf-pof');
    if(!el){el=document.createElement('div');el.className='ppf-pof';}
    if(!b){if(!el.parentElement)top.after(el);placePof(host);el.dataset.for=id;el.innerHTML=NOPRICE(id,catalogRows(p).some(r=>r.inStock===false));stackRepaint=()=>ensure(true);return;}
    if(!el.parentElement)top.after(el);
    placePof(host);
    const os=el.querySelector('.ppf-stack'),sy=os?os.scrollTop:0,wy=window.scrollY;/* 3 Dec 2026: a repaint keeps the scroll (stack box and page) */
    el.dataset.for=id;el.innerHTML=b.html;
    fitStack(el);
    if(window.ResizeObserver){if(!el._ppfRo){el._ppfRo=new ResizeObserver(()=>fitStack(el));el._ppfRo.observe(el);}const bx=el.querySelector('.ppf-stk-best');if(bx)new ResizeObserver(()=>fitStack(el)).observe(bx);}
    [300,1200].forEach(ms=>setTimeout(()=>fitStack(el),ms));
    const r=b.r,best=el.querySelector('.ppf-stk-best');
    if(best&&r.url)best.insertAdjacentHTML('beforeend',`<a class="ppf-stk-go" href="${H(aiLinkUrl(r.url))}" target="_blank" rel="noopener sponsored" title="Open ${H(storeLabel(r.store))}"><span class="ppf-go-t">Open ${H(storeShort(storeLabel(r.store)))}</span><svg class="ppf-arr" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7"/><path d="M8 7h9v9"/></svg></a>`);
    if(best&&r.price>0)best.insertAdjacentHTML('beforeend',EMI_BTN);
    {const ns=el.querySelector('.ppf-stack');if(ns&&sy)ns.scrollTop=sy;if(force&&Math.abs(window.scrollY-wy)>1)window.scrollTo(0,wy);}/* last, after everything above the gift box is in place */
    stackRepaint=()=>ensure(true);
  }
  ['ppf-cards','ppf-gifts'].forEach(ev=>window.addEventListener(ev,()=>{if(document.querySelector('.ppx-product[data-product-id]'))ensure(true);}));
  window.addEventListener('hashchange',()=>{if(/^#\/(product|find)\//.test(location.hash)){stackPick=null;stkPg=null;}});/* 2 Dec 2026: a new Price check too (the bottom bar kept the store picked on the previous product) */
  /* 4 Dec 2026 (S3, refresh blink): the stack's place is there from the first paint. A MutationObserver runs before the browser paints, so the
     product page never shows without its 3rd column: a skeleton stands in until offers + card rewards arrive, then ensure() fills the same box. */
  const SKEL='<aside class="ppf-stack ppf-skel" aria-label="Saving stack" aria-busy="true"><div class="ppf-stk-h"><b>Saving stack</b></div><div class="ppf-sk-b">'
    +'<div class="ppf-sk-r"><i class="ppf-sk"></i><i class="ppf-sk"></i><i class="ppf-sk"></i></div>'
    +'<div class="ppf-sk-d"><i class="ppf-sk" style="width:45%"></i><i class="ppf-sk" style="width:60%;height:28px"></i><i class="ppf-sk" style="width:70%"></i><div class="ppf-sk-r"><i class="ppf-sk" style="height:38px"></i><i class="ppf-sk" style="height:38px"></i></div></div>'
    +'<i class="ppf-sk" style="width:50%"></i><i class="ppf-sk" style="height:70px"></i><i class="ppf-sk" style="width:40%;margin-top:8px"></i>'
    +'<div class="ppf-sk-c"><i class="ppf-sk"></i><span><i class="ppf-sk" style="width:70%"></i><i class="ppf-sk" style="width:50%"></i></span></div>'
    +'<div class="ppf-sk-c"><i class="ppf-sk"></i><span><i class="ppf-sk" style="width:60%"></i><i class="ppf-sk" style="width:45%"></i></span></div></div></aside>';
  /* Q10: oos = no store has it in stock (the product page hero has the back-in-stock button) */
  const NOPRICE=(id,oos)=>oos?`<aside class="ppf-stack ppf-noprice" aria-label="Saving stack"><div class="ppf-stk-h"><b>Saving stack</b></div><div class="ppf-stk-best"><span>Best you can pay</span><div class="ppf-stk-pr"><b>Out of stock</b></div><small>No store has it in stock right now.</small><small class="ppf-np-n">Bank offers, coupons and card rewards will show here once it is back in stock.</small></div></aside>`:`<aside class="ppf-stack ppf-noprice" aria-label="Saving stack"><div class="ppf-stk-h"><b>Saving stack</b></div><div class="ppf-stk-best"><span>Best you can pay</span><div class="ppf-stk-pr"><b>No prices yet</b></div><small>We haven't found a verified price for this product today. Track it and we'll alert you when a store lists it.</small><button type="button" class="ppf-stk-go" data-ppx-action="alert" data-product-id="${H(id)}">Track this product</button><small class="ppf-np-n">Bank offers, coupons and card rewards will show here once a price is found.</small></div></aside>`;
  function skel(){const host=document.querySelector('.ppx-product[data-product-id]');if(!host)return;const top=host.querySelector('.ppx-top');if(!top||!host.querySelector('.ppx-stores'))return;
    let el=host.querySelector('.ppf-pof');if(el&&(el.dataset.for===host.dataset.productId||el.querySelector('.ppf-skel')))return;
    if(!el){el=document.createElement('div');el.className='ppf-pof';}
    el.removeAttribute('data-for');el.innerHTML=SKEL;if(!el.parentElement)top.after(el);placePof(host);return true;}
  const mo=new MutationObserver(()=>{if(skel())ensure(false);/* data already here = the real stack replaces the skeleton before the next paint */if(!t)t=setTimeout(()=>ensure(false),300);});
  const start=()=>{mo.observe(document.body,{childList:true,subtree:true});ensure(false);};
  if(document.body)start();else document.addEventListener('DOMContentLoaded',start);
})();

/* ---------- V275: Coupons & offers system (premium) ----------
   Top menu (Deals · Coupons & Offers · Price History · Price Tracker), mobile bottom-nav "Offers",
   ticket-style coupon cards (Copy code + Shop now through the partner link), dark home strip,
   full Coupons page (#/offers) with sections, deal-card badges. Pro / gift cards plug in later. */
(function(){
  const NAME={coupon:'Coupon',bank:'Bank offer',giftcard:'Gift card',emi:'EMI',cashback:'Cashback',other:'Offer'};
  const dayLeft=t=>{if(!t)return null;const d=Math.round((new Date(t+'T23:59:59')-Date.now())/864e5);return d<0?null:d;};
  const ends=t=>{const d=dayLeft(t);return d==null?'':d===0?'Ends today':d===1?'Ends tomorrow':d<=7?`Ends in ${d} days`:`Valid till ${new Date(t).toLocaleDateString('en-IN',{day:'numeric',month:'short'})}`;};
  const big=o=>o.pct?`${o.pct}%<small>OFF</small>`:o.amount?`${M(o.amount)}<small>OFF</small>`:o.cap?`<small>UP TO</small>${M(o.cap)}`:H(NAME[o.kind]||'Offer');
  const line=o=>[o.pct&&o.cap?`Up to ${M(o.cap)}`:'',o.min?`Min order ${M(o.min)}`:'',o.kind==='bank'&&o.bank?`With ${o.bank} cards`:''].filter(Boolean).join(' · ');
  function ticket(o){
    const fl=offFlag(o),d=dayLeft(o.till),hot=d!=null&&d<=2;
    const tags=[fl==='new'?'<em class="t-new">New users</em>':'',fl==='nocap'?'<em class="t-nocap">Max saving not stated</em>':'',o.till?`<em class="t-time${hot?' is-hot':''}">${H(ends(o.till))}</em>`:'',window.ppCashback?window.ppCashback.span(o.store,NaN,o.category||'','chip'):''].join('');
    const go=o.url?`<a class="ppf-tk-go" href="${H(aiLinkUrl(o.url))}" target="_blank" rel="sponsored noopener" data-ppf-tkgo="${H(o.store)}">${o.code||o.kind==='coupon'?'Shop now':'View offer'} <svg class="ppf-arr" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7"/><path d="M8 7h9v9"/></svg></a>`:'';
    return `<article class="ppf-tk is-${H(o.kind)}">
      <div class="ppf-tk-top"><span class="ppf-tk-logo">${logo(o.store)}</span><span class="ppf-tk-k">${o.kind==='bank'?ei('bank')+H((o.bank||'Bank')+' card'):o.kind==='giftcard'?ei('gift')+' Gift card':ei('tag')+H(NAME[o.kind]||'Offer')}</span></div>
      <div class="ppf-tk-v">${big(o)}</div>${line(o)?`<div class="ppf-tk-l">${H(line(o))}</div>`:''}
      <p class="ppf-tk-x" title="${H(o.text||'')}">${H(o.text||'')}</p>${tags?`<div class="ppf-tk-tags">${tags}</div>`:''}
      <div class="ppf-tk-cut" aria-hidden="true"></div>
      <div class="ppf-tk-act">${o.code?`<button type="button" class="ppf-tk-code" data-ppf-copy="${H(o.code)}" title="Copy code"><b>${H(o.code)}</b><span>Copy</span></button>`:'<span class="ppf-tk-auto">✓ No code needed</span>'}${go}</div>
    </article>`;
  }
  function allOffers(){
    const l=normOffers((adminOffers||[]).slice()).filter(o=>['coupon','bank','giftcard','cashback','other'].includes(o.kind));
    const w=o=>(offFlag(o)?0:1e6)+(o.amount||0)+(o.pct||0)*40+(o.cap||0)/10+(o.url?50:0);
    return l.sort((a,b)=>w(b)-w(a));
  }
  const storesOf=l=>[...new Set(l.map(o=>o.store))];
  /* deal-card badges: what you pay with the best offer + card */
  function bestWithOffers(p){
    const cats=p.category?[String(p.category).toLowerCase()]:[];
    const rows=catalogRows(p).filter(r=>Number.isFinite(r.price)&&r.inStock!==false);if(!rows.length)return null;
    const minP=Math.min(...rows.map(r=>r.price));
    let best=null;for(const r of rows){const pl=plan(r.store,r.price,adminOffersFor(r.store,cats));if(!best||pl.final<best.final)best={final:pl.final,store:r.store};}
    return best&&minP-best.final>=Math.max(50,minP*0.01)?{...best,save:minP-best.final}:null;
  }
  function badges(){
    if(!Array.isArray(adminOffers)||!Array.isArray(cardRewards))return;
    const idx=K.productIndex()||[];
    document.querySelectorAll('.ppx-pc[data-pc-id]:not([data-ppf-b]),.ppx-dc-card[data-product-id]:not([data-ppf-b]),.ppf-deal-w:not([data-ppf-b]),.ppf-more-deals .ppx-mini:not([data-ppf-b])').forEach(c=>{
      c.dataset.ppfB='1';
      if(c.classList.contains('ppx-dc-card')&&c.querySelector('.ppx-pc'))return; /* the inner card gets it */
      const isMini=c.classList.contains('ppx-mini');
      const id=c.dataset.pcId||c.dataset.productId||decodeURIComponent(((isMini?c:c.querySelector('a[href^="#/product/"]'))||{}).getAttribute?.('href')?.replace('#/product/','')||'');
      const p=idx.find(x=>String(x.id)===String(id));if(!p)return;
      const b=bestWithOffers(p);if(!b)return;
      const el=document.createElement(isMini?'span':'a');el.className='ppf-obdg';if(!isMini)el.href=`#/product/${encodeURIComponent(p.id)}`;/* the small card is a link already: no link inside a link */
      el.innerHTML=`<span aria-hidden="true">${ei('tag')}</span><span>With offers <b>${M(b.final)}</b> at ${H(storeLabel(b.store))}</span><em>save ${M(b.save)}</em>`;
      /* V276 (P9): one short line under the store bars, not a separate box */
      el.classList.add('is-line');
      if(isMini){const sc=c.querySelector('.ppf-mini-score')||c.querySelector('.ppx-mini-price');if(sc){sc.after(el);return;}}
      const lad=c.querySelector('.ppx-pc-ladder'),pr=c.querySelector('.ppx-pc-price,.ppx-pc-pending');
      if(lad)lad.after(el);else if(pr)pr.after(el);else{const at=c.querySelector('.ppx-pc-pro,.ppx-dc-lock');at?at.before(el):c.appendChild(el);}
    });
  }

  /* home: dark "Coupons & offers" strip */
  let stripStore='';
  /* V276 (P10): one dark box, two rows: Coupons, then Bank and card offers (shown once there are 6 or more).
     The bank row ends with a "Credit card rewards" card that opens that section of the Coupons page. */
  /* V378/V381: one compact box, gift cards row on top, coupons row below (card rewards row removed, they stay on the Coupons page). Store chips removed (filter is on the Coupons page). */
  function stripHTML(){
    const all=allOffers().filter(o=>o.kind!=='other'),stores=storesOf(all);
    const cps=all.filter(o=>o.kind==='coupon').slice(0,12);
    const k=window.ppGiftKit;if(k)k.warm();
    const gl=k?k.list():[],gcs=k?k.top(12):[],nG=gl.filter(b=>b.product_type==='Gift cards').length;
    const head=(t,sm,href,all,goto)=>`<div class="ppf-os-rh"><p class="ppf-os-row">${t} <span class="ppf-os-rs">${sm}</span></p><a class="ppf-os-ra" href="${href}"${goto?` data-ppf-goto="${goto}"`:''}>${all} <i aria-hidden="true">→</i></a></div>`;
    const sub=[nG?`<b>${nG}</b> gift cards`:'',`<b>${cps.length?all.filter(o=>o.kind==='coupon').length:0}</b> coupons`,`<b>${stores.length}</b> stores`].filter(Boolean).join(' · ');
    return `<div class="container discovery-container"><div class="ppf-os-box ppf-os-v2 ppc-page">
      <div class="ppf-os-h"><div><p class="ppf-os-eb"><i aria-hidden="true"></i>SAVE MORE · UPDATED EVERY MORNING</p><h2>Save more with <span class="ppx-gold-text">gift cards &amp; coupons</span></h2>
        <p class="ppf-os-sub">${sub}</p></div>
        <a class="ppf-os-all" href="#/offers">See all offers <i aria-hidden="true">→</i></a></div>
      ${gcs.length?head(`${ei('gift')} Gift cards for less`,'Buy below value, pay with it at checkout','#/gift-cards','All gift cards')+scroller(gcs.map(x=>k.tile(x,false)).join('')):''}
      ${cps.length?head(`${ei('tag')} Coupons`,'Copy a code, paste at checkout','#/offers','All coupons')+scroller(cps.map(ctile).join('')):''}
      ${!cps.length&&!gcs.length?'<p class="ppf-os-sub">No offers right now.</p>':''}
    </div></div>`;
  }
  function strip(force){
    const after=document.getElementById('stores');if(!after)return;
    let sec=document.getElementById('ppfOffersStrip');
    if(sec&&!force)return;
    if(!allOffers().length){sec&&sec.remove();return;}
    if(!sec){sec=document.createElement('section');sec.id='ppfOffersStrip';sec.className='section ppf-os';after.insertAdjacentElement('afterend',sec);}
    sec.innerHTML=stripHTML();markScrollers(sec);
  }

  /* Coupons & Offers page */
  const st={store:'',kind:'',q:'',page:'',cat:'',tab:'all',soon:false,cats:false,open:new Set()};let gotoSec='';
  /* product page Saving stack: "View all" opens this page with the product's store picked (cards: scrolled to Card rewards) */
  function openOffersFor(store,sec){const key=storesOf(allOffers()).find(x=>sameStore(x,store))||skeyOf(store);st.q='';st.open=new Set();gotoSec=sec==='cp-cards'?'cs-cards':(sec||'');const h='#/offers/'+encodeURIComponent(key);if(location.hash===h)renderOffers();else location.hash=h;}
  const skeyOf=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  /* V276 (P11, P12): compact hero joined to the filter panel; each section shows 2 rows first, "View all (N)" opens it in place.
     Picking a type chip (Coupons / Bank offers / Gift cards) or a store opens the matching sections in full. */
  /* Gift cards for less: top online brands (or the picked store's brand), same tiles as the Gift cards page. */
  function giftSec(){
    const k=window.ppGiftKit;if(!k)return '';k.warm();
    if(st.kind&&st.kind!=='giftcard')return '';
    const a=k.top(st.kind==='giftcard'&&!st.store?12:6,st.store?storeLabel(st.store):'');
    if(!a.length)return '';
    return `<section class="ppg-sec ppf-cp-gcs" id="cp-gift2"><div class="ppg-h2"><div><h2>Gift cards for less</h2><small>Buy a store gift card below its value, then pay with it at checkout.</small></div><a class="ppg-va" href="#/gift-cards">See all gift cards</a></div><div class="ppg-row ppg-swipe">${a.map(x=>k.tile(x,true)).join('')}</div></section>`;
  }
  /* V297 (21 Nov 2026): Coupons main page (#/offers) + store coupon page (#/offers/<store>), brand-coloured cards.
     Main page = highlights only (stores, best coupons, bank offers, card rewards, gift cards). Store page = everything for one store.
     Auto-apply through the extension is "Coming soon" (not built yet). */
  const STC={'vijay-sales':'#E30613','nykaa':'#E80071','nykaa-fashion':'#10211B','tata-cliq':'#DA1C5C','myntra':'#FF3F6C','amazon':'#E88A00','flipkart':'#2874F0','croma':'#148362','ajio':'#2C4152','reliance-digital':'#E42529','jiomart':'#0078AD','purplle':'#7B2FBE','meesho':'#9B2B8A','shopsy':'#2D61E8'};
  const ARW='<span class="ppc-go-i" aria-hidden="true">→</span>';
  const skey=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const SPAL=['#10211B','#148362','#E5484D','#148362','#148362','#8A6514','#2B3431','#E5484D'];
  const scol=s=>STC[skey(s)]||'#148362';
  const tcol=s=>{const k=skey(s);return STC[k]||SPAL[[...k].reduce((a,c)=>a+c.charCodeAt(0),0)%SPAL.length];};
  /* filter on the main page: coupon's own category, else the store's usual one */
  const STCAT={'vijay-sales':'electronics','croma':'electronics','reliance-digital':'electronics','nykaa':'beauty','purplle':'beauty','nykaa-fashion':'fashion','myntra':'fashion','ajio':'fashion'};
  /* V301: more categories. The coupon's own category (saved at sync) first, then the store's usual one, then keywords in the store name + offer title (first match in this order wins). Empty categories are hidden in the side list. */
  const FCATS=[['fashion','Fashion','\uD83D\uDC57'],['beauty','Beauty','\uD83D\uDC84'],['electronics','Electronics','\uD83D\uDCF1'],['home','Home','\uD83C\uDFE0'],['travel','Travel','\u2708'+'\uFE0F'],['food','Food','\uD83C\uDF54'],['grocery','Grocery','\uD83D\uDED2'],['health','Health','\uD83D\uDC8A'],['kids','Kids & baby','\uD83E\uDDF8'],['auto','Auto','\uD83D\uDE97'],['books','Books & learning','\uD83D\uDCDA']];
  const FRX=[
    ['travel',/\b(flights?|airlines?|air ?india|hotels?|holidays?|travel|trains?|bus tickets?|buses|resorts?|vacations?|tours?|visa|cabs?|makemytrip|goibibo|cleartrip|yatra|ixigo|redbus)\b/i],
    ['auto',/\b(tyres?|tires?|cars?|bikes?|automobiles?|vehicles?|helmets?|motorcycles?|spare parts|car care)\b/i],
    ['food',/\b(food|pizza|burgers?|restaurants?|dining|swiggy|zomato|caf[eé]|coffee|meals?|biryani|dominos|kfc|sweets|chocolates?|bakery|cakes?|snacks|beverages?|tea)\b/i],
    ['grocery',/\b(grocery|groceries|supermarket|vegetables?|fruits?|dairy|staples|bigbasket|blinkit|zepto|dry fruits?|organic)\b/i],
    ['health',/\b(pharmacy|medicines?|health|wellness|vitamins?|supplements?|nutrition|fitness|protein|ayurved\w*|diagnostics?|lab tests?|medical|dental)\b/i],
    ['kids',/\b(baby|babies|toys?|infant|newborn|diapers?|maternity|firstcry)\b/i],
    ['books',/\b(books?|courses?|learning|education|stationery|exams?)\b/i],
    ['electronics',/\b(electronics?|mobiles?|phones?|laptops?|tvs?|appliances?|gadgets?|headphones?|earbuds?|cameras?|smart ?watch\w*|speakers?|printers?|refrigerators?|oppo|havells|samsung|lenovo|realme|oneplus|xiaomi)\b/i],
    ['beauty',/\b(beauty|make-?up|skin ?care|hair ?care|hair|fragrances?|perfumes?|cosmetics?|grooming|salon|spa|serums?|lipsticks?|trimmers?)\b/i],
    ['fashion',/\b(fashion|cloth\w*|apparel|wear|shoes?|footwear|sneakers?|bags?|backpacks?|jewell?ery|sarees?|kurta\w*|dress\w*|jeans|shirts?|innerwear|lingerie|sunglasses|eyewear|accessories)\b/i],
    ['home',/\b(home|furniture|kitchen\w*|bedding|furnishing\w*|d[eé]cor|mattress\w*|curtains?|sofas?|cookware|storage)\b/i]];
  const CATK=new Set(FCATS.map(c=>c[0]));
  const effCat=o=>{let c=o.category?String(o.category).toLowerCase():'';if(!CATK.has(c))c=STCAT[skey(o.store)]||'';if(!c){const t=storeLabel(o.store)+' '+(o.text||''),m=FRX.find(r=>r[1].test(t));c=m?m[0]:'';}return c;};
  const n0=v=>Number(v).toLocaleString('en-IN');
  /* square store icon (logos/store-icons/<store>.png); if it is missing, the store's usual logo */
  const sqLogo=s=>`<img src="logos/store-icons/${H(skey(s))}.png" alt="${H(storeLabel(s))}" loading="lazy" data-pp79="1" onerror="this.parentNode.innerHTML=this.nextElementSibling.innerHTML"><template>${logo(s)}</template>`;
  const cval=o=>o.kind==='other'?(o.pct?`<em class="ppc-upto">UP TO</em><b>${n0(o.pct)}%</b><em>OFF</em>`:o.amount?`<b><i>₹</i>${n0(o.amount)}</b><em>OFF</em>`:'<b class="ppc-word">Deal</b>'):o.pct?`<b>${n0(o.pct)}%</b><em>OFF</em>`:o.amount?`<b><i>₹</i>${n0(o.amount)}</b><em>OFF</em>`:o.cap?`<em class="ppc-upto">UP TO</em><b><i>₹</i>${n0(o.cap)}</b>`:`<b class="ppc-word">${H(NAME[o.kind]||'Offer')}</b>`;
  const ceb=o=>o.kind==='other'?'DEAL · NO CODE':o.kind==='bank'?H((o.bank||'Bank')+' card').toUpperCase():o.kind==='cashback'?'CASHBACK':o.kind==='giftcard'?'GIFT CARD':'COUPON';
  const csub=o=>[line(o),offFlag(o)==='nocap'?'Max saving not stated':''].filter(Boolean).join(' · ');
  const bestTxt=l=>{const a=Math.max(0,...l.map(o=>o.amount||(o.pct&&o.cap)||0)),p=Math.max(0,...l.map(o=>o.pct||0));return a?M(a):p?p+'%':'';};
  function cface(o,cls){
    const d=dayLeft(o.till),hot=d!=null&&d<=2,sub=csub(o);
    return `<span class="ppg-cd ppc-cd${cls?' '+cls:''}" style="--c1:${scol(o.store)}"><i class="ppc-pat" aria-hidden="true"></i>
      <span class="ppc-top"><span class="ppc-lg">${sqLogo(o.store)}</span><span class="ppc-sn">${H(storeLabel(o.store))}</span></span>
      <span class="ppc-val">${cval(o)}</span>${sub?`<span class="ppc-sub">${H(sub)}</span>`:''}
      <span class="ppc-perf" aria-hidden="true"></span>
      <span class="ppc-foot"><span class="ppc-eb">${ceb(o)}</span><span class="ppc-fr">${offFlag(o)==='new'?'<span class="ppc-new">New users</span>':''}${o.till?`<span class="ppc-end${hot?' is-hot':''}">${H(ends(o.till))}</span>`:''}</span></span>
      <i class="ppg-shine" aria-hidden="true"></i></span>`;
  }
  const codeBtn=o=>o.code?`<button type="button" class="ppc-code" data-ppf-copy="${H(o.code)}" data-ppc-store="${H(o.store)}" title="Copy code"><b>${H(o.code)}</b><span>Copy</span></button>`:'<span class="ppc-auto">✓ No code needed</span>';
  const goBtn=(o,cls,label)=>o.url?`<a class="${cls}" href="${H(aiLinkUrl(o.url))}" target="_blank" rel="sponsored noopener" data-ppf-tkgo="${H(o.store)}" aria-label="Shop on ${H(storeLabel(o.store))}">${label||''}${ARW}</a>`:'';
  /* V308: big offer cards. Coupons / deals / gift offers = split coupon (brand colour + stamp, code inside).
     Bank / cashback offers = credit-card style in the bank's colour; logo from logos/bank-icons/<slug>.png, else the bank name. */
  const spV=o=>{const v=o.pct?`${n0(o.pct)}%`:o.amount?`₹${n0(o.amount)}`:o.cap?`₹${n0(o.cap)}`:'';
    const up=(o.kind==='other'&&o.pct)||(!o.pct&&!o.amount&&o.cap);return {v,up};};
  const spSub=o=>o.pct&&o.cap?`Up to ${M(o.cap)}`:o.min?`Min order ${M(o.min)}`:'';
  const miniStamp=st=>{const nm=storeLabel(st);return `<span class="ppc-stamp ppc-stamp-m" style="--c1:${pcol(st)}" aria-hidden="true"><span class="ppc-stamp-i"><b>${H((String(nm).match(/[A-Za-z0-9]/)||['?'])[0].toUpperCase())}</b></span></span>`;};
  /* V310: small store logo for bank / reward cards: logos/store-icons/<store>.png, else the store's usual logo image, else the first letter */
  const storeIco=st=>{const nm=storeLabel(st),fb=logo(st),fi=/<img/.test(fb||'')?fb.replace('<img','<img class="ppc-sico-fb" loading="lazy" onerror="this.remove()"'):'';
    return `<span class="ppc-sico" style="--c1:${pcol(st)}" title="${H(nm)}"><b aria-hidden="true">${H((String(nm).match(/[A-Za-z0-9]/)||['?'])[0].toUpperCase())}</b>${fi}<img class="ppc-sico-i" src="logos/store-icons/${H(skey(st))}.png" alt="${H(nm)}" loading="lazy" onerror="this.remove()"></span>`;};
  function spTile(o){
    const {v,up}=spV(o),sub=spSub(o),a=artFor(o.store),d=dayLeft(o.till),hot=d!=null&&d<=2,nm=storeLabel(o.store);
    const eb=o.kind==='other'?'Deal · No code':o.kind==='giftcard'?'Gift card':'Coupon';
    return `<article class="ppg-tile ppc-tile ppc-sp2"><div class="ppc-spc" style="--c1:${pcol(o.store)}">
      <div class="ppc-sp-l${a?' has-art':''}">${a?`<img class="ppc-sp-bg" src="${H(a)}" alt="" aria-hidden="true" loading="lazy" onerror="this.remove()">`:''}
        ${up?'<small class="ppc-sp-up">UP TO</small>':''}${v?`<b class="ppc-sp-v${v.length>7?' is-xl':v.length>5?' is-long':''}">${H(v)}</b><span class="ppc-sp-o">OFF</span>`:`<b class="ppc-sp-v is-w">${H(o.kind==='other'?'Deal':NAME[o.kind]||'Offer')}</b>`}
        ${sub?`<span class="ppc-sp-s">${H(sub)}</span>`:''}${o.till?`<em class="ppc-sp-t${hot?' is-hot':''}">${H(ends(o.till))}</em>`:''}</div>
      <div class="ppc-sp-r"><div class="ppc-sp-h">${miniStamp(o.store)}<div><small>${eb}</small><strong>${H(nm)}</strong></div>${offFlag(o)==='new'?'<span class="ppc-sp-new">New users</span>':''}</div>
        <p title="${H(o.text||'')}">${H(o.text||'')}</p>
        <div class="ppc-sp-a">${codeBtn(o)}${goBtn(o,'ppc-go')}</div></div></div></article>`;
  }
  function bkTile(o){
    const bk=bankKey(o.bank),{v,up}=spV(o),txt=String(o.text||'').toLowerCase();
    const pay=[/credit/.test(txt)?'Credit':'',/debit/.test(txt)?'Debit':'',/\bemi\b/.test(txt)?'EMI':''].filter(Boolean);
    const net=pay.length?pay.join(' · ')+(pay.length===1&&pay[0]!=='EMI'?' cards':''):o.kind==='cashback'?'Cashback':'Cards';
    const bn=bk.name?(bk.name.length<=5?bk.name.toUpperCase():bk.name.replace(/\b\w/g,c=>c.toUpperCase())):'';
    const lg=bn?`<span class="ppc-bk-lg"><em>${H(bk.c?(BANK_T[bk.c]||bk.c).toUpperCase():bn)}</em>${bk.slug?`<img src="logos/bank-icons/${H(bk.slug)}.png" alt="${H(bn)} Bank" loading="lazy" onerror="this.remove()" onload="this.parentNode.classList.add('has-img')">`:''}</span>`:'<span class="ppc-bk-lg is-any"><em>💳</em></span>';
    const sub=spSub(o);
    return `<article class="ppg-tile ppc-tile ppc-bk2"><div class="ppc-bkc" style="--b1:${bk.col||'#10211B'}" title="${H(o.text||'')}">
      <div class="ppc-bk-t">${lg}${storeIco(o.store)}</div>
      <div class="ppc-bk-m"><i class="ppc-bk-chip" aria-hidden="true"></i><div>${up?'<small class="ppc-sp-up">UP TO</small>':''}${v?`<b class="ppc-sp-v">${H(v)}</b><span class="ppc-sp-o">${o.pct?'INSTANT OFF':o.kind==='cashback'?'CASHBACK':'OFF'}</span>`:`<b class="ppc-sp-v is-w">${H(NAME[o.kind]||'Offer')}</b>`}${sub&&!(o.min&&!o.pct)?`<span class="ppc-sp-s">${H(sub)}</span>`:''}</div></div>
      <div class="ppc-bk-b"><div class="ppc-bk-bl"><span>${H(bn?bn+' Bank':'Any bank')}</span><em>${H(net)}</em></div>${o.code?codeBtn(o):''}</div><i class="ppg-shine" aria-hidden="true"></i></div>
      <div class="ppc-bk-f"><span>${o.min?`Min order ${M(o.min)}`:'No minimum order'} · ${H(storeLabel(o.store))}</span>${goBtn(o,'ppc-go')}</div></article>`;
  }
  function ctile(o){
    if(o.kind==='bank'||o.kind==='emi'||(o.kind==='cashback'&&o.bank))return bkTile(o);
    if(o.kind!=='cashback')return spTile(o);
    const cb=window.ppCashback?window.ppCashback.span(o.store,NaN,o.category||'','chip'):'';
    return `<article class="ppg-tile ppc-tile">${cface(o)}
      <span class="ppc-tx" title="${H(o.text||'')}">${H(o.text||'')}</span>${cb?`<span class="ppc-cb">${cb}</span>`:''}
      <span class="ppc-act">${codeBtn(o)}${goBtn(o,'ppc-go')}</span></article>`;
  }
  /* V310: card reward = the card itself (bank colour, brushed metal, card name embossed, gold reward seal),
     under it: store logo, cap, "credited after payment" and Add to my cards / My card. */
  function cctile(c,mine){
    const bk=bankKey(c.bank),bn=bk.name?(bk.name.length<=5?bk.name.toUpperCase():bk.name.replace(/\b\w/g,x=>x.toUpperCase())):'';
    const lg=bn?`<span class="ppc-bk-lg"><em>${H(bk.c?(BANK_T[bk.c]||bk.c).toUpperCase():bn)}</em>${bk.slug?`<img src="logos/bank-icons/${H(bk.slug)}.png" alt="${H(bn)} Bank" loading="lazy" onerror="this.remove()" onload="this.parentNode.classList.add('has-img')">`:''}</span>`:'<span class="ppc-bk-lg is-any"><em>💳</em></span>';
    const any=c.store==='*',pts=c.reward==='points',nm=String(c.card||'').replace(/\s+credit card$/i,'');
    const net=/visa/i.test(c.card+' '+(c.note||''))?'VISA':/master/i.test(c.card+' '+(c.note||''))?'Mastercard':/rupay/i.test(c.card+' '+(c.note||''))?'RuPay':/amex|american express/i.test(c.card+' '+(c.bank||''))?'AMEX':'';
    const cap=c.cap?`Max ${M(c.cap)}`:(c.note||'');
    return `<article class="ppg-tile ppc-tile ppc-cr2${mine?' is-mine':''}"><div class="ppc-crd" style="--b1:${bk.col||'#3A4A44'}">
      <div class="ppc-cr-t">${lg}<span class="ppc-cr-seal"><b>${n0(c.pct)}${pts?'X':'%'}</b><i>${pts?'POINTS':'BACK'}</i></span></div>
      <i class="ppc-bk-chip" aria-hidden="true"></i><div class="ppc-cr-n">${H(nm||c.card||'Card')}</div>
      <div class="ppc-cr-b"><span aria-hidden="true">•••• •••• ••••</span>${net?`<em>${net}</em>`:''}</div><i class="ppg-shine" aria-hidden="true"></i></div>
      <div class="ppc-cr-i"><div class="ppc-cr-w">${any?'<span class="ppc-sico is-any" aria-hidden="true">🌐</span><span>On <b>any online store</b></span>':`${storeIco(c.store)}<span>On <b>${H(storeLabel(c.store))}</b></span>`}</div>
        <div class="ppc-cr-c">${cap?`<b title="${H(c.note||'')}">${H(cap)}</b> · `:''}<span>credited after payment</span></div>
        <button type="button" class="ppc-cr-add${mine?' is-on':''}" data-ppc-mycard="${H(c.card)}" aria-pressed="${mine}">${mine?'✓ My card':'+ Add to my cards'}</button></div></article>`;
  }
  /* V302: store tile = premium coupon ticket. Left = the brand's card artwork from the gift card list (exact name match, no Hubble name shown), else a gold monogram. */
  const artN=x=>String(x||'').toLowerCase().replace(/&/g,'and').replace(/[^a-z0-9]/g,'');
  const ART_A={amazon:'amazonshopping',amazonin:'amazonshopping',flipkartcom:'flipkart'};
  let artL=null,artM={};
  const artFor=s=>{const k=window.ppGiftKit,L=k&&k.list?k.list():null;if(!L||!L.length)return '';
    if(artL!==L){artL=L;artM={};L.forEach(b=>{if(!b||!b.thumb_url)return;const n=artN(b.name),c=artM[n];if(!c||(b.product_type==='Gift cards'&&c.product_type!=='Gift cards'))artM[n]=b;});}
    const n=artN(storeLabel(s)),b=artM[ART_A[n]||n];return b?b.thumb_url:'';};
  /* ticket left colour: store colour (the gift card CDN allows no CORS, so the artwork cannot be sampled) */
  const pcol=st=>artFor(st)?(STC[skey(st)]||'#2B3431'):tcol(st);
  const artSort=l=>l.map((s,i)=>[s,i,artFor(s)?0:1]).sort((a,b)=>a[2]-b[2]||a[1]-b[1]).map(x=>x[0]);
  function stTile(s,l){
    const b=bestTxt(l),art=artFor(s),nm=storeLabel(s),ini=(String(nm).match(/[A-Za-z0-9]/)||['?'])[0].toUpperCase(),n=l.length,nt=`${n} offer${n===1?'':'s'}`;
    return `<a class="ppc-st ppc-tk" href="#/offers/${encodeURIComponent(s)}" style="--c1:${art?(STC[skey(s)]||'#2B3431'):tcol(s)}" aria-label="${H(nm)} coupons${b?', up to '+H(b)+' off':''}, ${nt}"><span class="ppc-tk-in"><span class="ppc-tk-l${art?' has-art':' ppc-fb'}">${art?`<img class="ppc-tk-bg" src="${H(art)}" alt="" aria-hidden="true" loading="lazy" onerror="this.remove()">`:''}${art?`<span class="ppc-tk-im"><b aria-hidden="true">${H(ini)}</b><img src="${H(art)}" alt="" loading="lazy" onerror="this.remove()"></span>`:`<span class="ppc-stamp" aria-hidden="true"><span class="ppc-stamp-i"><small>Coupons</small><b>${H(ini)}</b><em>${H(String(nm).split(/\s+/)[0])}</em></span></span>`}</span><i class="ppc-tk-pf" aria-hidden="true"></i>
      <span class="ppc-tk-r"><span class="ppc-tk-h"><small>Coupons</small><span class="ppc-st-n">${H(nm)}</span></span><span class="ppc-tk-a${b&&String(b).length>8?' is-xl':b&&String(b).length>6?' is-long':''}">${b?`<em>Up to</em> ${H(b)} off`:'See offers'}</span><span class="ppc-tk-f"><span class="ppc-st-c">${nt}</span><span class="ppc-tk-btn">View<span class="ppc-tk-bx"> coupons</span> <i aria-hidden="true">→</i></span></span></span><i class="ppg-shine" aria-hidden="true"></i></span></a>`;
  }
  const extBox=(cls)=>`<section class="${cls}"><div class="ppc-ext-i" aria-hidden="true">⚡</div><div class="ppc-ext-t"><h3>Auto-apply coupons at checkout <em>Coming soon</em></h3><p>The PricePulse Chrome extension will try the working codes for you and keep the best one. Until then, copy a code here. Every coupon on PricePulse stays free.</p></div><button type="button" class="ppc-ext-btn" data-ppc-ext>Get the extension</button></section>`;
  const head=(id,t,sub,n,extra='',full=false)=>{const open=full||st.open.has(id);
    return `<div class="ppg-h2"><div><h2>${t}</h2><small>${sub}</small></div><div class="ppc-h2b">${extra}${full?'':`<button type="button" class="ppg-va ppf-cp-all" data-ppf-cpall="${id}" data-n="${n}" aria-expanded="${open}">${open?'Show less':`View all (${n})`}</button>`}</div></div>`;};
  const cls=(id,full)=>`ppg-sec ppc-sec${full||st.open.has(id)?'':' is-clip'}`;
  const CLIPN=12; /* clipped sections show 2 rows (max 5 columns = 10 tiles); render only that many, View all renders the rest */
  /* a long list (a tab or View all) shows its first FIRSTN tiles at once; the rest are added in small batches (flushTiles), so the click answers at once */
  const FIRSTN=24,PEND={};let flushT=0;
  const tilesFor=(id,list,all)=>{if(!all){delete PEND[id];return list.slice(0,CLIPN);}if(list.length>FIRSTN){PEND[id]=list.slice(FIRSTN);return list.slice(0,FIRSTN);}delete PEND[id];return list;};
  function flushTiles(){const t=++flushT;Object.keys(PEND).forEach(id=>{const rest=PEND[id];delete PEND[id];const row=document.querySelector('#'+id+' .ppc-row');if(!row)return;(function step(){if(t!==flushT||!row.isConnected)return;row.insertAdjacentHTML('beforeend',rest.splice(0,40).map(ctile).join(''));if(rest.length)setTimeout(step,30);dispatchEvent(new Event('scroll'));})();});}
  const sec=(id,t,sub,list,full)=>list.length?`<section class="${cls(id,full)}" id="${id}">${head(id,t,sub,list.length,'',full)}<div class="ppg-row ppc-row">${tilesFor(id,list,full||st.open.has(id)).map(ctile).join('')}</div></section>`:'';
  const cardsOf=store=>{const mine=myCards();return [...new Map((cardRewards||[]).filter(c=>!store||c.store==='*'||sameStore(c.store,store)).sort((a,b)=>(mine.includes(b.card)-mine.includes(a.card))||b.pct-a.pct).map(c=>[store?c.card:c.card+'|'+c.store,c])).values()];};
  const addBtn=()=>{const m=myCards().length;return `<button type="button" class="ppg-va ppf-addc" data-ppf-cards>${m?`My cards (${m})`:'+ Add card'}</button>`;};
  function page(){
    const all=allOffers(),stores=storesOf(all),mine=myCards();
    const q=(st.q||'').trim().toLowerCase();
    const hit=q?all.filter(o=>(storeLabel(o.store)+' '+(o.text||'')+' '+(o.code||'')+' '+(o.bank||'')).toLowerCase().includes(q)):[];
    const tab=(st.tab&&st.tab!=='soon')?st.tab:'all',dl=o=>dayLeft(o.till),soonOk=o=>dl(o)!=null&&dl(o)<=7,catOk=o=>(!st.cat||effCat(o)===st.cat)&&(!st.soon||soonOk(o)),srt=l=>st.soon?l.slice().sort((a,b)=>dl(a)-dl(b)):l;
    const deals=all.filter(o=>o.kind==='other'&&catOk(o)).sort((a,b)=>(b.pct||0)-(a.pct||0)),coupons=all.filter(o=>o.kind==='coupon'&&catOk(o)),banks=all.filter(o=>(o.kind==='bank'||o.kind==='cashback')&&catOk(o)),gifts=all.filter(o=>o.kind==='giftcard'&&catOk(o));
    const nSoon=all.filter(o=>soonOk(o)&&(!st.cat||effCat(o)===st.cat)).length,sts=stores.filter(s=>all.some(o=>o.store===s&&catOk(o)));
    const full=tab!=='all'||!!st.cat||!!st.soon;
    const sideIt=(k,i,t,n)=>`<button type="button" class="ppg-side-it${st.cat===k?' is-on':''}" data-ppc-f="cat:${k}" aria-pressed="${st.cat===k}"><span><i class="ppg-ic" aria-hidden="true">${i}</i>${t}</span><em>${n}</em></button>`;
    const side=sideIt('','\uD83C\uDFF7\uFE0F','All offers',all.length)+FCATS.map(([k,t,ic])=>[k,t,all.filter(o=>effCat(o)===k).length,ic]).filter(x=>x[2]||st.cat===x[0]).map(([k,t,n,ic])=>sideIt(k,ic,t,n)).join('');
    const qf=(nSoon||st.soon)?`<button type="button" class="ppg-sortbox ppg-qfbox${st.soon?' is-on':''}" data-ppc-f="soon:1" role="switch" aria-checked="${!!st.soon}"><span class="ppg-qf-t"><small>Quick filter</small><b><i aria-hidden="true">\u23F3</i> Ending soon <em>${nSoon}</em></b></span><i class="ppg-qf-sw" aria-hidden="true"></i></button>`:'';
    const tabB=(k,i,t)=>`<button type="button" class="ppg-tab${tab===k?' is-on':''}" data-ppc-f="tab:${k}" aria-pressed="${tab===k}"><i class="ppg-ti" aria-hidden="true">${i}</i><span>${t}</span></button>`;
    const catB=`<button type="button" class="ppg-tab ppc-catb${st.cats?' is-on':''}" data-ppc-f="cats:1" aria-expanded="${!!st.cats}"><i class="ppg-ti" aria-hidden="true">\uD83D\uDDC2\uFE0F</i><span>All categories</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>`;
    const srchB=`<button type="button" class="ppg-sbtn ppc-sbtn" data-ppc-tosearch aria-label="Search coupons"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span>Search</span></button>`;
    const tabs=tabB('all','\u2728','Overview')+tabB('stores','\uD83D\uDECD\uFE0F','Top stores')+tabB('coupons','\uD83C\uDF9F\uFE0F','Best coupons')+tabB('deals','\uD83D\uDD25','Deals')+tabB('bank','\uD83C\uDFE6','Bank offers')+tabB('cards','\uD83D\uDC8E','Card rewards');
    const cards=cardsOf(''),nCards=(cardRewards||[]).length?new Set(cardRewards.map(c=>c.card)).size:0;
    const allC=all.filter(o=>o.kind==='coupon'),fanL=allC.filter(o=>o.amount||o.pct).slice(0,3),flt=bestTxt(allC.concat(all.filter(o=>o.kind==='bank'||o.kind==='cashback')));
    const fan=fanL.length?`<div class="ppg-fan" aria-hidden="true">${[1,0,2].filter(i=>fanL[i]).map(i=>cface(fanL[i],'ppg-big ppg-f'+(i===0?2:i===1?1:3))).join('')}${flt?`<span class="ppg-flt">Up to ${H(flt)} off today</span>`:''}</div>`:'<div></div>';
    const empty=!all.length&&!cards.length;
    return `<div class="ppx-product ppx-list-page container pp-gift-page ppg-page ppf-page ppf-cpp ppc-page">${K.crumbs('Coupons & Offers')}
      <section class="ppg-hero">
        <div class="ppg-hero-tx"><div class="ppg-eb">PRICEPULSE COUPONS <em>Updated every morning</em></div>
          <h1>Coupons &amp; offers <span>that actually work</span></h1>
          <p>Working codes, bank offers and card rewards for the stores you compare. Copy a code, then pay less at checkout.</p>
          <form class="ppg-sb" data-ppc-search role="search"><span aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></span><input type="search" placeholder="Search a store or coupon" aria-label="Search coupons" value="${H(st.q||'')}" data-ppc-q><button type="submit">Search</button></form>
          <div class="ppg-tr"><span>${all.length} live offers</span><span>${stores.length} stores</span><span>${nCards} credit cards</span></div></div>
        ${fan}
      </section>
      <div class="ppg-body${st.cats?'':' is-cl'}"><aside class="ppg-side" aria-label="Categories"><div class="ppg-side-k">${catB}${srchB}</div><div class="ppg-side-list">${side}${qf}</div></aside>
      <div class="ppg-right"><div class="ppg-tabs"><div class="ppg-tabs-in">${catB}${srchB}${tabs}</div></div>
      <div class="ppg-main">
      ${q?`<section class="ppg-sec ppc-sec" id="cp-res"><div class="ppg-h2"><div><h2>Results for “${H(st.q.trim())}”</h2><small>${hit.length} offer${hit.length===1?'':'s'} found</small></div><button type="button" class="ppg-va" data-ppc-clear>Clear search</button></div>${hit.length?`<div class="ppg-row ppc-row">${hit.map(ctile).join('')}</div>`:'<div class="ppf-cp-empty"><b>No offers match this search.</b><span>Try a store name like Nykaa or Vijay Sales.</span></div>'}</section>`:''}
      ${(tab==='all'||tab==='stores')&&sts.length?`<section class="${cls('cp-stores',full)}" id="cp-stores">${head('cp-stores','Shop coupons by store','Pick a store to see all its coupons, bank offers, card rewards and gift card.',sts.length,'',full)}<div class="ppc-row ppc-strow ppc-tkrow">${artSort(sts).map(s=>stTile(s,all.filter(o=>o.store===s))).join('')}</div></section>`:''}
      ${tab==='all'||tab==='coupons'?sec('cp-top','Best coupons today','Biggest savings first. "New users" codes work only on your first order.',srt(coupons),full):''}
      ${tab==='all'||tab==='deals'?sec('cp-deals','Top deals','No code needed. The price drops on the store page.',srt(deals),full):''}
      ${tab==='all'||tab==='bank'?sec('cp-bank','Bank &amp; card offers','Instant discounts when you pay with these cards.',srt(banks),full):''}
      ${tab==='all'?sec('cp-gift','Gift card offers','Buy a store gift card at a discount, then pay with it.',srt(gifts),full):''}
      ${tab==='all'?extBox('ppc-ext'):''}
      ${((tab==='all'&&!st.soon)||tab==='cards')&&cards.length?`<section class="${cls('cp-cards',tab==='cards')}" id="cp-cards">${head('cp-cards','Card rewards','Cashback or points from your credit card, after you pay. Add your cards and we show yours first.',cards.length,addBtn(),tab==='cards')}<div class="ppg-row ppc-row ppc-ccrow">${cards.map(c=>cctile(c,mine.includes(c.card))).join('')}</div></section>`:''}
      ${tab==='all'&&!st.cat&&!st.soon?giftSec():''}
      ${(tab==='coupons'&&!coupons.length)||(tab==='deals'&&!deals.length)||(tab==='bank'&&!banks.length)||(tab==='all'&&(st.cat||st.soon)&&!coupons.length&&!banks.length&&!deals.length)?'<div class="ppf-cp-empty"><b>No offers here right now.</b><span>New coupons arrive every morning.</span></div>':''}
      ${empty?'<div class="ppf-cp-empty"><b>No offers right now.</b><span>New coupons arrive every morning.</span></div>':''}
      </div></div></div>
      <section class="ppg-stack"><div><h3>Stack the savings on one order</h3><p>Use a coupon, pay with a bank offer card, and add a gift card if the store allows.</p></div><div class="ppg-steps"><span class="is-g">🏷️ Coupon</span><i>+</i><a href="#cp-bank" data-ppc-jump="cp-bank">💳 Bank offer</a><i>+</i><a href="#/gift-cards">🎁 Gift card</a></div></section>
      <p class="ppf-off-note">Offers come from the stores and our partners and can change or end early. Links to stores may earn us a commission at no cost to you.</p>
    </div>`;
  }
  /* ---------- store coupon page ---------- */
  function rowHTML(o,i){
    const d=dayLeft(o.till),hot=d!=null&&d<=2,fl=offFlag(o),sn=storeLabel(o.store);
    const conds=o.kind==='other'?[o.category?`${o.category[0].toUpperCase()+o.category.slice(1)}`:''].filter(Boolean):[o.pct&&o.cap?`Up to ${M(o.cap)} off`:'',o.min?`Min order ${M(o.min)}`:'No minimum order',o.kind==='bank'&&o.bank?`Pay with ${o.bank} cards`:'',o.category?`${o.category[0].toUpperCase()+o.category.slice(1)} only`:'',fl==='new'?'First order only':''].filter(Boolean);
    /* V366: deal without a number -> % from its text ("Up to 35%"), else a word from the text (B1G1 / FREE GIFT), else DEAL */
    const tx=String(o.text||''),tp=o.kind==='other'&&!o.pct&&!o.amount?+((tx.match(/(\d{1,2})\s*%/)||[])[1]||0):0;
    const bg=tx.match(/buy\s*(\d)\s*,?\s*get\s*(\d)/i),bl=tx.match(/(below|under|starting(?:\s*(?:at|price|from))?|from|only|at)\s*(?:rs\.?|₹|inr)\s*([\d,]{2,9})/i);
    const blk=bl?(/below|under/i.test(bl[1])?'UNDER':/start|from/i.test(bl[1])?'FROM':'ONLY'):'',blv=bl?`₹${n0(+bl[2].replace(/,/g,''))}`:'';
    const word=bg?`B${bg[1]}G${bg[2]}`:bl?blv:/free\s+gift/i.test(tx)?'FREE GIFT':/\bfree\b/i.test(tx)?'FREE':'DEAL';
    /* word above the % on a deal: what the text really says (up to / minimum / flat), else nothing */
    const pre=o.kind!=='other'?'':bl&&!o.pct&&!tp&&!bg?blk:/\bup\s*to\b/i.test(tx)?'UP TO':/\b(min(imum)?|at\s*least)\b/i.test(tx)?'MIN':/\bflat\b/i.test(tx)?'FLAT':'';
    const big=tp?`${tp}%`:o.kind==='other'&&!o.pct&&!o.amount?'':o.pct?`${n0(o.pct)}%`:o.amount?`₹${n0(o.amount)}`:o.cap?`₹${n0(o.cap)}`:'';
    const how=o.code?`Add items to your ${H(sn)} cart${o.min?` worth at least ${M(o.min)}`:''}, paste <b>${H(o.code)}</b> on the payment page and tap Apply.`:o.kind==='bank'?`Pay with ${H(o.bank||'the listed')} cards on ${H(sn)}. The discount shows on the payment page.`:`The offer applies on ${H(sn)} without a code.`;
    return `<article class="ppc-row2" style="--c1:${pcol(o.store)}"><div class="ppc-r2-l${artFor(o.store)?' has-art':''}">${artFor(o.store)?`<img class="ppc-r2-bg" src="${H(artFor(o.store))}" alt="" aria-hidden="true" loading="lazy" onerror="this.remove()">`:''}<i class="ppc-pat" aria-hidden="true"></i>${pre?`<em>${pre}</em>`:''}<b${big?'':` class="is-w${String(big||word).length>7?' is-xl':''}"`}>${big||H(o.kind==='other'?word:NAME[o.kind]||'Offer')}</b>${big?`<em>${o.cap&&!o.pct&&!o.amount?'UP TO':'OFF'}</em>`:''}<span>${ceb(o)}</span></div>
      <div class="ppc-r2-m"><div class="ppc-r2-tags">${fl==='new'?'<span class="t-new">New users</span>':''}${o.till?`<span class="t-end${hot?' is-hot':''}">${H(ends(o.till))}</span>`:'<span>No end date given</span>'}</div>
        <h3>${H(o.text||'')}</h3>${conds.length?`<ul class="ppc-r2-c">${conds.map(c=>`<li>${H(c)}</li>`).join('')}</ul>`:''}
        <details class="ppc-r2-d"><summary>Details and terms</summary><p><b>How to use:</b> ${how}</p><p><b>Terms:</b> ${o.min?`Needs an order of ${M(o.min)} or more. `:''}${o.pct&&o.cap?`The discount stops at ${M(o.cap)}. `:''}Offer from ${H(sn)}${o.src==='cuelinks'?' through our partner':''}. The store can change or end it early, so check the final price at checkout.</p></details></div>
      <div class="ppc-r2-r">${codeBtn(o)}${goBtn(o,'ppc-shop','Shop on '+H(sn)+' ')}</div></article>`;
  }
  const storeOffers=s=>normOffers((adminOffers||[]).filter(o=>sameStore(o.store,s))).filter(o=>['coupon','bank','giftcard','cashback','other'].includes(o.kind));
  function calcHTML(s,amt){
    const price=Math.max(0,Math.round(Number(amt)||0));if(!price)return '<p class="ppc-calc-n">Type your order amount to see the best mix.</p>';
    const pl=plan(s,price,storeOffers(s)),c=pl.calc||{},gk=window.ppGiftKit&&window.ppGiftKit.forStore(storeLabel(s));
    const cp=c.coupon&&c.coupon.save>0?c.coupon:null,bk=!pl.dropBank&&c.bank&&c.bank.save>0?c.bank:null;
    const gs=gk&&gk.user_disc>0?Math.floor((price-(cp?cp.save:0)-(bk?bk.save:0))*gk.user_disc/100):0;
    const pay=price-(cp?cp.save:0)-(bk?bk.save:0)-gs,card=pl.card&&pl.card.save>0?pl.card:null;
    const ln=(t,v)=>`<div class="ppc-ln"><span>${t}</span><b class="g">− ${M(v)}</b></div>`;
    return (cp?ln((cp.offer&&cp.offer.code?H(cp.offer.code)+' coupon':'Best coupon')+(cp.offer&&cp.offer.category?` (${H(cp.offer.category)} only)`:''),cp.save):'')+(bk?ln(H((bk.offer&&bk.offer.bank)||'Bank')+' card offer',bk.save):'')+(gs?ln(`${H(storeLabel(s))} gift card, ${window.ppGiftKit.pct(gk.user_disc)}% off`,gs):'')
      +(!cp&&!bk&&!gs?'<p class="ppc-calc-n">No coupon fits this amount yet.</p>':'')
      +`<div class="ppc-ln is-tot"><span>You pay</span><b>${M(Math.max(0,pay))}</b></div>`
      +(card?`<div class="ppc-ln is-back"><span>+ ${H(card.card)} gives back later</span><b>${M(card.save)}</b></div>`:'')
      +`<p class="ppc-calc-n">Best mix on ${H(storeLabel(s))} today for ${M(price)}. Check the final price at checkout.</p>`;
  }
  function storePage(s){
    const sn=storeLabel(s),l=storeOffers(s),deals=l.filter(o=>o.kind==='other'),coupons=l.filter(o=>o.kind==='coupon'),banks=l.filter(o=>o.kind==='bank'||o.kind==='cashback'||o.kind==='giftcard');
    const cards=cardsOf(s),mine=myCards(),gk=window.ppGiftKit&&window.ppGiftKit.forStore(sn);
    /* V300d: "Best saving today" = ONE offer (its value, its code, its link). Real savings (coupons, bank offers) first, deals only if nothing else. */
    const rs=o=>o.amount||(o.pct&&o.cap)||0,pick=list=>list.slice().sort((a,b)=>(rs(b)-rs(a))||((b.pct||0)-(a.pct||0)))[0]||null;
    const top=pick(l.filter(o=>o.kind!=='other'&&(o.amount||o.pct||o.cap)))||pick(deals.filter(o=>o.amount||o.pct))||l[0]||null;
    const shopUrl=(top&&top.url)||(l.find(o=>o.url)||{}).url||'';
    const topV=!top?'':top.amount?`<small>${top.kind==='other'?'UP TO':'FLAT'}</small><b>₹${n0(top.amount)}<i>OFF</i></b>`:top.pct&&top.cap?`<small>UP TO</small><b>₹${n0(top.cap)}<i>OFF</i></b>`:top.pct?`<small>${top.kind==='other'?'UP TO':'EXTRA'}</small><b>${n0(top.pct)}%<i>OFF</i></b>`:top.cap?`<small>UP TO</small><b>₹${n0(top.cap)}<i>OFF</i></b>`:`<b class="is-w">${H(NAME[top.kind]||'Offer')}</b>`;
    const topT=!top?'':top.code?'with code '+H(top.code):top.kind==='bank'?`with ${H(top.bank||'bank')} cards`:top.kind==='other'?'No code needed':H(top.text||'');
    const tabs=[['cs-coupons','Coupons',coupons.length],['cs-deals','Deals',deals.length],['cs-bank','Bank offers',banks.length],['cs-cards','Card rewards',cards.length],['cs-gift','Gift card',gk?'':0],['cs-how','How to use','']].filter(t=>t[2]!==0);
    const chip=t=>`<button type="button" class="${t[0]==='cs-coupons'?'is-on':''}" data-ppc-jump="${t[0]}">${t[1]}${t[2]!==''?` <i>${t[2]}</i>`:''}</button>`;
    /* V366/V368: "More stores" = up to 10 related stores: same MAIN category (the category most of a store's offers have, min 2 offers), more offers in it first.
       Fewer than 4 related -> filled with the stores that have the most offers. Skipped here only: foreign (-uk/-us...) and adult stores. */
    const ao=allOffers(),cnt={},main=k=>{const c=cnt[k]&&cnt[k].c,b=c&&Object.keys(c).sort((x,y)=>c[y]-c[x])[0];return b&&c[b]>=2?b:null;};
    ao.forEach(o=>{const v=cnt[o.store]||(cnt[o.store]={n:0,c:{}});v.n++;if(o.category)v.c[o.category]=(v.c[o.category]||0)+1;});
    const skipOth=k=>sameStore(k,s)||/-(uk|us|usa|uae|global)$/i.test(skey(k))||/avidlove|mymuse|temptation|kama-?sutra|that-?sassy/i.test(skey(k));
    const mc=main(Object.keys(cnt).find(k=>sameStore(k,s))||s),pool=Object.keys(cnt).filter(k=>!skipOth(k));
    let others=mc?pool.filter(k=>main(k)===mc).sort((a,b)=>(cnt[b].c[mc]-cnt[a].c[mc])||(cnt[b].n-cnt[a].n)).slice(0,10):[];
    if(others.length<4)others=others.concat(pool.filter(k=>!others.includes(k)).sort((a,b)=>cnt[b].n-cnt[a].n).slice(0,10-others.length));
    const othLg=x=>{const nm=storeLabel(x),c=H((String(nm).match(/[A-Za-z0-9]/)||['?'])[0].toUpperCase());return `<span class="ppc-lg" style="--c1:${pcol(x)}"><img src="logos/store-icons/${H(skey(x))}.png" alt="" loading="lazy" onerror="this.parentNode.classList.add('is-ltr');this.outerHTML='<i>${c}</i>'"></span>`;};
    return `<div class="ppx-product ppx-list-page container pp-gift-page ppg-page ppf-page ppf-cpp ppc-page ppc-sp">
      <nav class="ppx-crumbs" aria-label="Breadcrumb"><a href="#/offers" class="ppx-back" data-ppc-back>‹ Back</a><span>/</span><a href="#/offers">Coupons</a><span>/</span><span class="is-current">${H(sn)}</span></nav>
      <section class="ppc-sh" style="--c1:${scol(s)}"><i class="ppc-pat" aria-hidden="true"></i>
        <div class="ppc-sh-tx"><div class="ppg-eb">${H(sn.toUpperCase())} COUPONS <em>Updated every morning</em></div><h1>${H(sn)} coupons &amp; offers</h1>
          <div class="ppc-sh-st">${[[coupons.length,'coupon'],[deals.length,'deal'],[banks.length,'bank offer'],[cards.length,'card reward']].filter(x=>x[0]).map(x=>`<span><b>${x[0]}</b> ${x[1]}${x[0]===1?'':'s'}</span>`).join('')}${gk?`<span><b>${window.ppGiftKit.pct(gk.user_disc)}%</b> off gift card</span>`:''}</div></div>
        ${top?`<div class="ppc-sh-best"><small>BEST SAVING TODAY</small><div class="ppc-sh-v">${topV}</div><span title="${H(top.text||'')}">${topT}</span>${offFlag(top)==='new'?'<em class="ppc-sh-new">New users only</em>':''}${shopUrl?`<a class="ppc-shop is-gold" href="${H(aiLinkUrl(shopUrl))}" target="_blank" rel="sponsored noopener" data-ppf-tkgo="${H(s)}">Shop on ${H(sn)} ${ARW}</a>`:''}</div>`:''}
      </section>
      <div class="ppc-tabs">${tabs.map(chip).join('')}</div>
      <div class="ppc-sb"><div class="ppc-sm">
        <section class="ppc-s2" id="cs-coupons"><h2>Coupons</h2>${coupons.length?coupons.map(rowHTML).join(''):`<div class="ppf-cp-empty"><b>No coupon codes for ${H(sn)} right now.</b><span>New coupons arrive every morning.</span></div>`}</section>
        ${deals.length?`<section class="ppc-s2" id="cs-deals"><h2>Deals, no code needed</h2>${deals.map(rowHTML).join('')}</section>`:''}
        ${banks.length?`<section class="ppc-s2" id="cs-bank"><h2>Bank &amp; card offers</h2>${banks.map(rowHTML).join('')}</section>`:''}
        ${cards.length?`<section class="ppc-s2" id="cs-cards"><div class="ppc-s2h"><h2>Card rewards on ${H(sn)}</h2>${addBtn()}</div><div class="ppg-row ppc-row ppc-ccrow${cards.length>3?' is-clip':''}">${cards.map(c=>cctile(c,mine.includes(c.card))).join('')}</div>${cards.length>3?`<button type="button" class="ppg-va ppc-cmore" data-ppc-cmore="${cards.length}">View all (${cards.length})</button>`:''}</section>`:''}
        ${gk?`<section class="ppc-s2" id="cs-gift"><h2>${H(sn)} gift card</h2><div class="ppc-gcrow">${window.ppGiftKit.tile(gk)}<div><p>Buy a ${H(sn)} gift card at ${window.ppGiftKit.pct(gk.user_disc)}% off, then pay with it on ${H(sn)}. You can still use a coupon on the same order if the store allows.</p><a class="ppg-va" href="#/gift-cards/${encodeURIComponent(gk.id)}">See this gift card</a></div></div></section>`:''}
        <section class="ppc-s2" id="cs-how"><h2>How to use a ${H(sn)} coupon</h2><ol class="ppc-how"><li>Tap <b>Copy</b> on the coupon you want.</li><li>Open ${H(sn)} with <b>Shop on ${H(sn)}</b> and add your items.</li><li>Paste the code on the cart or payment page and tap Apply.</li>${banks.length?'<li>Pay with the bank card from the offer to get the extra discount.</li>':''}</ol></section>
      </div>
      <aside class="ppc-side">
        <div class="ppc-calc" data-ppc-calc="${H(s)}"><h3>What will you pay?</h3><label>Your order on ${H(sn)}<input type="text" inputmode="numeric" value="₹2,000" data-ppc-amt aria-label="Order amount"></label><div class="ppc-calc-o">${calcHTML(s,2000)}</div></div>
        ${extBox('ppc-sext')}
        ${others.length?`<div class="ppc-oth"><b>More stores</b><div>${others.map(x=>`<a href="#/offers/${encodeURIComponent(x)}">${othLg(x)}${H(storeLabel(x))}</a>`).join('')}</div><a class="ppc-oth-all" href="#/offers">All stores ${ARW}</a></div>`:''}
      </aside></div>
      <p class="ppf-off-note">Offers come from ${H(sn)} and our partners and can change or end early. Links to stores may earn us a commission at no cost to you.</p>
    </div>`;
  }
  /* 2 rows per section first (card rewards on the main page: 2 rows); phones show a swipe row */
  function clip(){
    flushTiles();
    document.querySelectorAll('.ppf-cpp .ppc-sec').forEach(sec=>{
      const g=sec.querySelector('.ppc-row');if(!g)return;
      const items=[...g.children],btn=sec.querySelector('.ppg-h2 [data-ppf-cpall]');
      /* V369: the same View all / Show less button again UNDER the list, so a user who scrolls down sees there is more */
      let mb=sec.querySelector(':scope>.ppg-more');
      if(!btn){if(mb)mb.remove();items.forEach(i=>i.hidden=false);return;}
      if(!mb){mb=document.createElement('div');mb.className='ppg-more';mb.innerHTML='<button type="button" class="ppg-morebtn"></button>';sec.appendChild(mb);}
      const n=+btn.dataset.n||items.length,h={'cp-stores':'stores','cp-top':'coupons','cp-deals':'deals','cp-bank':'bank offers','cp-cards':'card rewards'}[sec.id]||'',bb=mb.firstChild;
      bb.dataset.ppfCpall=btn.dataset.ppfCpall;
      if(!sec.classList.contains('is-clip')){items.forEach(i=>i.hidden=false);bb.innerHTML='Show less <i aria-hidden="true">↑</i>';mb.hidden=n<=12;return;}
      const cols=Math.max(1,getComputedStyle(g).gridTemplateColumns.split(' ').filter(x=>x&&x!=='none').length);
      const lim=Math.max(cols*2,4);
      items.forEach((i,k)=>i.hidden=k>=lim);
      btn.hidden=mb.hidden=n<=lim;
      bb.innerHTML=`View all ${n} ${h} <i aria-hidden="true">↓</i>`;
    });
  }
  function rerender(){const y=scrollY;window.ppShowPage('offers',st.page?storePage(st.page):page());clip();scrollTo(0,y);}
  let qT=0;
  document.addEventListener('input',e=>{
    const i=e.target.closest&&e.target.closest('[data-ppc-q]');
    if(i){clearTimeout(qT);qT=setTimeout(()=>{st.q=i.value;const pos=i.selectionStart;rerender();const n=document.querySelector('[data-ppc-q]');if(n){n.focus();try{n.setSelectionRange(pos,pos);}catch(_){}}},250);return;}
    const a=e.target.closest&&e.target.closest('[data-ppc-amt]');
    if(a){const box=a.closest('[data-ppc-calc]'),o=box&&box.querySelector('.ppc-calc-o');if(o)o.innerHTML=calcHTML(box.dataset.ppcCalc,String(a.value).replace(/[^0-9]/g,''));}
  });
  document.addEventListener('submit',e=>{const fm=e.target.closest&&e.target.closest('[data-ppc-search]');if(!fm)return;e.preventDefault();const i=fm.querySelector('[data-ppc-q]');st.q=i?i.value:'';rerender();document.getElementById('cp-res')?.scrollIntoView({behavior:'smooth',block:'start'});});
  let toastT=0;
  document.addEventListener('click',e=>{
    const c=e.target.closest&&e.target.closest('[data-ppc-clear]');if(c){st.q='';rerender();return;}
    const ts=e.target.closest&&e.target.closest('[data-ppc-tosearch]');
    if(ts){e.preventDefault();const i=document.querySelector('.ppc-page [data-ppc-q]');if(i){i.closest('form').scrollIntoView({behavior:'smooth',block:'center'});setTimeout(()=>{try{i.focus({preventScroll:true});}catch(_){i.focus();}},450);}return;}
    const f=e.target.closest&&e.target.closest('[data-ppc-f]');
    if(f){const v=f.dataset.ppcF;if(v.startsWith('tab:'))st.tab=v.slice(4);else if(v==='soon:1')st.soon=!st.soon;else if(v==='cats:1'){if(st.cats){st.keep={cat:st.cat,soon:st.soon};st.cat='';st.soon=false;st.cats=false;}else{if(st.keep){st.cat=st.keep.cat;st.soon=st.keep.soon;st.keep=null;}st.cats=true;}}else st.cat=v.slice(4);st.open=new Set();rerender();return;}
    const cm=e.target.closest&&e.target.closest('[data-ppc-cmore]');
    if(cm){const g=cm.previousElementSibling,open=g.classList.toggle('is-clip');cm.textContent=open?`View all (${cm.dataset.ppcCmore})`:'Show less';if(open)cm.closest('section').scrollIntoView({behavior:'smooth',block:'start'});return;}
    const j=e.target.closest&&e.target.closest('[data-ppc-jump]');
    if(j){e.preventDefault();const el=document.getElementById(j.dataset.ppcJump);el&&el.scrollIntoView({behavior:'smooth',block:'start'});j.parentElement.querySelectorAll('[data-ppc-jump]').forEach(b=>b.classList.toggle('is-on',b===j));return;}
    const x=e.target.closest&&e.target.closest('[data-ppc-ext]');
    if(x){e.preventDefault();const t=document.getElementById('pp78ExtTop');if(t){scrollTo({top:0,behavior:'smooth'});setTimeout(()=>t.click(),250);}else location.hash='#/welcome';return;}
    /* the shared copy handler runs first and swaps the button text, which detaches the clicked <b>/<span>; so find the button from the click path, not from e.target */
    let cp=e.composedPath?e.composedPath().find(n=>n&&n.dataset&&n.dataset.ppfCopy!=null):(e.target.closest&&e.target.closest('[data-ppf-copy]'));if(cp&&!cp.closest('.ppc-page'))cp=null;
    if(cp){/* the shared copy handler copies; this only shows where to paste + the extension note */
      let t=document.getElementById('ppcToast');if(!t){t=document.createElement('div');t.id='ppcToast';t.className='ppc-toast';t.setAttribute('role','status');document.body.appendChild(t);}
      t.innerHTML=`<div><b>✓ ${H(cp.dataset.ppfCopy)} copied.</b> Paste it at ${H(storeLabel(cp.dataset.ppcStore||''))} checkout.<small>Auto-apply with the PricePulse extension is coming soon.</small></div><button type="button" data-ppc-ext>Get the extension</button>`;
      t.classList.add('is-on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('is-on'),5000);
    }
  });
  window.addEventListener('hashchange',()=>{if(!/^#\/offers/.test(location.hash)){const t=document.getElementById('ppcToast');t&&t.classList.remove('is-on');}});
  let clipT=0;window.addEventListener('resize',()=>{clearTimeout(clipT);clipT=setTimeout(clip,150);});
  async function renderOffers(param){
    if(param==null){const m=location.hash.match(/^#\/offers\/([^?]+)/);param=m?decodeURIComponent(m[1]):'';}
    window.ppShowPage('offers','<div class="ppx-product ppx-list-page container ppf-page"><p class="ppf-muted" style="padding:60px 0;text-align:center">Loading coupons…</p></div>');
    await Promise.all([loadAdminOffers(),loadCardRewards(),window.ppGiftKit?window.ppGiftKit.load().catch(()=>null):null]);
    if(!/^#\/offers/.test(location.hash))return;
    st.page=param?(storesOf(allOffers()).find(x=>sameStore(x,param))||skeyOf(param)):'';
    window.ppShowPage('offers',st.page?storePage(st.page):page());markScrollers();clip();document.title=st.page?storeLabel(st.page)+' Coupons & Offers | PricePulse':'Coupons & Offers | PricePulse';
    if(gotoSec){const el=document.getElementById(gotoSec);gotoSec='';el&&setTimeout(()=>el.scrollIntoView({behavior:'smooth',block:'start'}),60);}
    topNavActive();
  }
  window.ppRegisterRoute('offers',renderOffers);
  window.ppOffersKit={load:()=>Promise.all([loadAdminOffers(),loadCardRewards()]),all:allOffers,ticket,logo,storeLabel,sameStore,markScrollers,scroller,
    best:p=>Array.isArray(adminOffers)&&Array.isArray(cardRewards)?bestWithOffers(p):null,
    /* V278 (L3): coupons + bank offers + card rewards of ONE store, for the Deal Radar total */
    netAt:(p,store,price)=>{if(!Array.isArray(adminOffers)||!Array.isArray(cardRewards)||!Number.isFinite(price))return null;const cats=p&&p.category?[String(p.category).toLowerCase()]:[];const pl=plan(store,price,adminOffersFor(store,cats));return {final:pl.final,save:price-pl.final};}};
  /* V277 (P26): Deal Radar "Biggest total saving" needs the offers - redraw the home rows once they are in */
  Promise.all([loadAdminOffers(),loadCardRewards()]).then(()=>{try{window.ppHomeLayout&&window.ppHomeLayout();}catch(_){}});
  window.addEventListener('pp-cashback',()=>{try{window.ppHomeLayout&&window.ppHomeLayout();}catch(_){}});

  /* top menu (desktop header) + bottom nav (phones) */
  const TOP=[['deals',ei('fire'),'Deals','#/deals'],['offers',ei('tag'),'Coupons','#/offers'],['find',ei('chart'),'Price History','#/find']]; /* price alerts = the bell in the header */
  /* V276 (P1, P2): the old Deals / Coupons / Price History pills in the header are gone; the menu row (polish-v276.js) has them.
     topNavActive() still marks the menu item of the open page. */
  function topNav(){}
  function topNavActive(){const r=(location.hash.match(/^#\/([a-z-]+)/)||[])[1]||'';document.querySelectorAll('[data-ppf-top]').forEach(a=>a.classList.toggle('is-on',a.dataset.ppfTop===r));}
  window.addEventListener('hashchange',topNavActive);
  function bottomNav(){
    const b=document.querySelector('#ppBottomNav [data-ppx-nav="categories"]');if(!b)return;
    b.dataset.ppxNav='offers';b.dataset.ppfOffersNav='1';
    b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="8" cy="8" r="1.5"/></svg><span>Offers</span><b class="ppx-nav-count" hidden></b>';
  }
  document.addEventListener('click',e=>{
    const f=e.target.closest&&e.target.closest('[data-ppf-of]');
    if(f){const [k,v]=f.dataset.ppfOf.split(':');
      if(k==='strip'){stripStore=v;strip(true);return;}
      st[k]=v;const y=scrollY;window.ppShowPage('offers',page());clip();scrollTo(0,y);return;}
    const vl=e.target.closest&&e.target.closest('[data-ppf-vall]');if(vl){e.preventDefault();openOffersFor(vl.dataset.store,vl.dataset.ppfVall==='cards'?'cp-cards':'');return;}
    const gt=e.target.closest&&e.target.closest('[data-ppf-goto]');if(gt){gotoSec=gt.dataset.ppfGoto;if(/^#\/offers/.test(location.hash)){e.preventDefault();renderOffers();}}
    const mc=e.target.closest&&e.target.closest('[data-ppc-mycard]');
    if(mc){e.preventDefault();const id=mc.getAttribute('data-ppc-mycard'),l=myCards();setMyCards(l.includes(id)?l.filter(x=>x!==id):l.concat(id));window.dispatchEvent(new Event('ppf-cards'));return;}
    const va=e.target.closest&&e.target.closest('[data-ppf-cpall]');
    if(va){const id=va.dataset.ppfCpall;st.open.has(id)?st.open.delete(id):st.open.add(id);rerender();if(!st.open.has(id))document.getElementById(id)?.scrollIntoView({block:'start'});return;}
    const n=e.target.closest&&e.target.closest('[data-ppf-offers-nav]');if(n){e.preventDefault();location.hash='#/offers';}
    const g=e.target.closest&&e.target.closest('[data-ppf-tkgo]');if(g){try{const r=window.PPData&&window.PPData.logClick&&window.PPData.logClick(null,storeLabel(g.dataset.ppfTkgo),'coupon',true);r&&r.catch&&r.catch(()=>{});}catch(_){}}
  });
  ['ppf-cards','ppf-gifts'].forEach(ev=>window.addEventListener(ev,()=>{if(/^#\/offers/.test(location.hash))rerender();}));
  /* V378: home box gets the gift cards row once the list arrives */
  window.addEventListener('ppf-gifts',()=>{if(document.getElementById('ppfOffersStrip'))strip(true);});
  window.addEventListener('ppf-gifts',()=>{if(/^#\/find/.test(location.hash)&&typeof lastApply==='function')lastApply();});/* 30 Nov: gift card row in the store-row offers panel */
  let t=0;
  const run=()=>{t=0;topNav();bottomNav();strip(false);badges();};
  Promise.all([loadAdminOffers(),loadCardRewards()]).then(run);
  const mo=new MutationObserver(()=>{if(!t)t=setTimeout(run,400);});
  const start=()=>{mo.observe(document.body,{childList:true,subtree:true});topNav();bottomNav();};
  if(document.body)start();else document.addEventListener('DOMContentLoaded',start);
})();

})(); /* end of the V251 find-page scope (V273 blocks live inside it) */
/* V376: store coupon page Back goes to the page you came from (My orders, a product...); opened from a link, it goes to all Coupons */
document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('[data-ppc-back]');if(!a)return;if(window.ppCanBack&&window.ppCanBack()&&window.ppGoBack){e.preventDefault();window.ppGoBack();}});
