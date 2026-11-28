/* PricePulse photo search, V424 (step 4): SCREENSHOT ONLY, read for free in the visitor's own browser (Tesseract.js, loaded
   only when a screenshot is picked). We read the text, pick the product name line, then the normal name search runs
   (on the site -> cards + Find; not on the site -> Find page). No AI, no camera. An image with no product name = error. */
(function(){
  'use strict';
  if(window.__ppPhotoV1)return;window.__ppPhotoV1=true;
  const H=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const ICON='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 15.5l-4.5-4.5-8.5 8.5"/></svg>';
  const OCR_JS='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  const OCR_LANG='https://tessdata.projectnaptha.com/4.0.0_fast';
  const NOT_PRODUCT='This image doesn\'t show a product. Please upload a screenshot of a product page.';
  function css(){if(document.getElementById('ppPhCss'))return;const st=document.createElement('style');st.id='ppPhCss';
    st.textContent='.pph-btn{display:inline-flex;align-items:center;justify-content:center;width:38px;height:38px;border:0;border-radius:10px;background:transparent;color:inherit;cursor:pointer;flex:none}.pph-btn:hover{background:rgba(31,122,85,.08)}'
    +'.pph-btn{position:relative}.pph-btn[data-tip]:hover:not(.pph-nt)::after{content:attr(data-tip);position:absolute;top:calc(100% + 6px);right:0;z-index:99998;white-space:nowrap;background:#10211b;color:#fff;font-size:12px;font-weight:600;padding:5px 9px;border-radius:7px;pointer-events:none}'
    +'.pph-tip{position:fixed;z-index:99999;display:flex;align-items:center;gap:10px;background:#fff;color:#1f2a24;border:1px solid #e3e8e5;padding:11px 14px;border-radius:12px;font-size:14px;line-height:1.35;width:max-content;max-width:min(92vw,560px);box-shadow:0 6px 22px rgba(0,0,0,.12)}'
    +'.pph-tip.is-busy{background:#10211b;color:#fff;border-color:#10211b;box-shadow:0 10px 34px rgba(0,0,0,.32)}.pph-tip.is-err{color:#c62828}.pph-tip.is-ok{color:#1f7a55}.pph-tip>span:not(.pph-spin){flex:1}.pph-tip button{color:inherit;background:transparent;border:1px solid currentColor;border-radius:8px;padding:4px 10px;font:inherit;font-weight:700;cursor:pointer;flex:none}'
    +'.pph-spin{width:16px;height:16px;border:2.5px solid rgba(255,255,255,.35);border-top-color:#3DDC97;border-radius:50%;animation:pphSp .8s linear infinite;flex:none}@keyframes pphSp{to{transform:rotate(360deg)}}';document.head.appendChild(st);}
  /* the message sits right under the search box (always on screen), not at the bottom edge of the window */
  let tipT=0;
  function anchor(){const list=[...document.querySelectorAll('#siteSearch,.ppf-hero form,form.pp-onebox,.pp-onebox')];
    for(const el of list){const r=el.getBoundingClientRect();if(r.width>200&&r.height>20&&r.bottom>0)return el;}return document.getElementById('siteSearch');}
  function place(t){const f=anchor();
    if(f){let r=f.getBoundingClientRect();if(r.bottom<60||r.top>innerHeight*.6){window.scrollTo({top:Math.max(0,scrollY+r.top-130),behavior:'instant'});r=f.getBoundingClientRect();}
      t.style.top=Math.min(Math.max(r.bottom+10,70),innerHeight-80)+'px';t.style.left=Math.max(8,Math.min(r.left+r.width/2-t.offsetWidth/2,innerWidth-t.offsetWidth-8))+'px';t.style.bottom='auto';}
    else{t.style.top='90px';t.style.left='50%';t.style.transform='translateX(-50%)';}}
  function tip(html,ms,kind){let t=document.getElementById('pphTip');if(!t){t=document.createElement('div');t.id='pphTip';t.setAttribute('role','status');t.setAttribute('aria-live','polite');document.body.appendChild(t);}
    t.className='pph-tip'+(kind?' is-'+kind:'');t.innerHTML=(kind==='busy'?'<i class="pph-spin" aria-hidden="true"></i>':'')+'<span>'+html+'</span>'+(kind==='busy'?'':'<button type="button" data-pph-x aria-label="Close">OK</button>');
    t.querySelector('[data-pph-x]')?.addEventListener('click',()=>t.remove());place(t);[250,800].forEach(d=>setTimeout(()=>{if(t.isConnected)place(t);},d));clearTimeout(tipT);if(ms)tipT=setTimeout(()=>t.remove(),ms);return t;}

  /* screenshot -> canvas the OCR reads well: text ~2x for small images, grey, dark mode turned light */
  function prep(file){return new Promise((res,rej)=>{const img=new Image();img.onload=()=>{
    const w=img.width,h=img.height;const s=w<900?2:(w>1800?1800/w:1);const c=document.createElement('canvas');c.width=Math.round(w*s);c.height=Math.round(h*s);
    const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(img.src);
    const d=x.getImageData(0,0,c.width,c.height),p=d.data;let sum=0;for(let i=0;i<p.length;i+=4){const g=p[i]*.299+p[i+1]*.587+p[i+2]*.114;p[i]=p[i+1]=p[i+2]=g;sum+=g;}
    if(sum/(p.length/4)<110)for(let i=0;i<p.length;i+=4){p[i]=p[i+1]=p[i+2]=255-p[i];}
    x.putImageData(d,0,0);res(c);};img.onerror=rej;img.src=URL.createObjectURL(file);});}

  let libP=null,workerP=null;
  function loadLib(){return libP||(libP=new Promise((res,rej)=>{if(window.Tesseract)return res();const sc=document.createElement('script');sc.src=OCR_JS;sc.async=true;sc.onload=()=>res();sc.onerror=()=>{libP=null;rej(new Error('lib'));};document.head.appendChild(sc);}));}
  function worker(){return workerP||(workerP=loadLib().then(()=>window.Tesseract.createWorker('eng',1,{langPath:OCR_LANG})).catch(e=>{workerP=null;throw e;}));}
  function withTime(p,ms){return Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(new Error('time')),ms))]);}

  /* ---- pick the product name from the screenshot text ---- */
  const UI=/\b(add to (cart|bag|wishlist)|buy now|deliver(y|ing)? to|delivery by|free delivery|in stock|out of stock|sold by|visit the|ratings?|reviews?|bank offer|no cost emi|emi from|cashback|coupon|exchange|offers?|inclusive of|mrp|save extra|limited time|deal of the day|bestseller|best seller|sponsored|search|sign in|login|account|returns?|replacement|warranty|share|similar products|customers also|frequently bought|apply|view details|see all|qty|quantity|size chart|select (size|colou?r)|wishlist|cart|home|categories|menu|notifications?)\b/i;
  const NAV=/^(amazon(\.in)?|flipkart|myntra|ajio|croma|reliance digital|tata cliq|meesho|nykaa|jiomart|vijay sales|snapdeal|shopsy|blinkit|zepto|google|chrome)$/i;
  function cleanLine(l){return String(l||'').replace(/[|•·►▶»«©®™]+/g,' | ').replace(/[^\p{L}\p{N}\s.,&+'"()\/:%₹|-]/gu,' ').replace(/\s+/g,' ').trim();}
  function isJunk(l){const w=l.split(' ');if(l.length<3||w.length>40)return true;if(NAV.test(l))return true;
    if(/^[\d\s.,:%₹/()+-]+$/.test(l))return true; /* only numbers / prices / time */
    if(/^(₹|rs\.?|inr)\s?[\d,]/i.test(l))return true;
    if(UI.test(l)&&w.length<=8)return true;
    const letters=(l.match(/\p{L}/gu)||[]).length;return letters<3||letters/l.length<.45;}
  /* a store title is often "Name (Colour, 8GB, 128GB) | feature | feature" - keep the name + first bracket */
  function trimTitle(t){let s=t.split(/\s\|\s|\s[-–—]\s(?=[A-Z0-9])/)[0].trim();s=s.replace(/\s+(with|featuring|upto|up to)(\s.*)?$/i,'').trim();
    const w=s.split(' ');if(w.length>14)s=w.slice(0,14).join(' ');return s.replace(/[\s,(:-]+$/,'').replace(/\(([^)]*)$/,'($1)');}
  function norm(s){return String(s||'').toLowerCase().replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();}
  function scoreName(q,K,cat){
    let sc=0;const d=K.detectProduct(K.textLink(q));const known=!!d.brand&&!d.brandGuessed; /* a guessed brand = just the first word */
    if(known)sc+=4;if(d.model)sc+=2;if(d.kind)sc+=2;if(d.category&&d.category!=='other')sc+=1;
    const tq=new Set(norm(q).split(' '));let best=0;
    for(const n of cat){const tn=n.split(' ').filter(x=>x.length>1);if(tn.length<2)continue;const hit=tn.filter(x=>tq.has(x)).length/tn.length;if(hit>best)best=hit;}
    if(best>=.8)sc+=6;else if(best>=.6)sc+=2;
    if(UI.test(q))sc-=3;
    const early=!!d.brand&&norm(q).split(' ').slice(0,3).join(' ').includes(norm(d.brand)); /* real titles start with the brand */
    return {sc,known,early,model:!!d.model,kind:!!d.kind,shop:d.category&&d.category!=='other',cat:best>=.8};
  }
  /* a price on screen (OCR often reads the rupee sign as % or 3) */
  const PRICE=/(₹|\brs\.?\s?\d|m\.?r\.?p|\b\d{1,3},\d{3}\b)/i;
  /* a sentence / our own page text is not a product title */
  const SENT=/\b(will|open|verify|associate|are|you|your|is|was|this|that|have|has|please|not|can|here|there|just|about|click|tap)\b/gi;
  const MENU=/\b(electronics|mobiles|accessories|laptops|entertainment|audio|cameras|computers?|appliances|fashion|beauty|grocery|furniture|toys|books|sports|men|women|kids|baby|footwear|jewellery|deals|categories)\b/gi;
  function looksLikeTitle(q){if((q.match(/&/g)||[]).length>=2||((q.match(MENU)||[]).length>=4))return false;if(/pricepulse|price-pulse|price pulse/i.test(q))return false;if(((q.match(SENT)||[]).length)>=2)return false;
    const o=(q.match(/\(/g)||[]).length,c=(q.match(/\)/g)||[]).length;if(c>o)return false;return true;}
  function pickName(text,K){
    if(!K||!K.detectProduct||!K.textLink)return '';
    const lines=String(text||'').split(/\n+/).map(cleanLine).filter(l=>!isJunk(l));
    let cat=[];try{cat=(K.productIndex?K.productIndex():[]).map(p=>norm(p.name)).filter(Boolean);}catch(_){cat=[];}
    let best=null;const price=PRICE.test(text);
    for(let i=0;i<lines.length;i++){
      /* a title wraps over 2-3 lines: try the line alone and joined with the next ones */
      for(let k=1;k<=3&&i+k<=lines.length;k++){
        const q=trimTitle(lines.slice(i,i+k).join(' '));if(q.split(' ').length<2&&!/\d/.test(q))continue;
        /* product = on our site, or a known brand + model/type, or (unknown brand) a shop category word + a price on screen */
        if(!looksLikeTitle(q))continue;
        const r=scoreName(q,K,cat);const ok=r.cat||(r.known&&r.early&&(r.model||r.kind||r.shop))||(r.shop&&price&&/^[A-Z0-9]/.test(q)&&q.split(' ').length>=3);if(!ok)continue;
        const sc=r.sc-k*.5-i*.05; /* shorter + higher on the screen wins a tie */
        if(!best||sc>best.sc)best={q,sc};
      }
    }
    return best?best.q:'';
  }

  async function run(file){
    if(!file)return;
    if(!/^image\/(png|jpe?g|webp)$/i.test(file.type||'')){tip(NOT_PRODUCT,8000,'err');return;}
    tip('Reading your screenshot… <small>(first time can take a few seconds)</small>',0,'busy');
    let text='';
    try{const c=await prep(file);const w=await withTime(worker(),25000);const r=await withTime(w.recognize(c),25000);text=r&&r.data&&r.data.text||'';}
    catch(_){tip('Could not read this screenshot. Please check your internet and try again.',8000,'err');return;}
    const q=pickName(text,window.ppLinkKit);
    if(!q){tip(NOT_PRODUCT,9000,'err');return;}
    const inp=document.querySelector('#siteSearch input');
    if(inp){inp.value=q;inp.dispatchEvent(new Event('input',{bubbles:true}));const f=document.getElementById('siteSearch');f.requestSubmit?f.requestSubmit():f.dispatchEvent(new Event('submit',{cancelable:true}));}
    document.getElementById('pphTip')?.remove();
    setTimeout(()=>tip(`Found: <b>${H(q)}</b>`,6000,'ok'),500); /* after the Price Check page has opened, so it sits under its box */
  }
  function install(){
    const form=document.getElementById('siteSearch');if(!form||form.querySelector('.pph-btn'))return !!form;
    css();
    const b=document.createElement('button');b.type='button';b.className='pph-btn';b.setAttribute('aria-label','Search with a screenshot');b.setAttribute('data-tip','Search with a screenshot');b.innerHTML=ICON;
    const inp=document.createElement('input');inp.type='file';inp.accept='image/png,image/jpeg,image/webp';inp.hidden=true;
    /* own small tooltip (the browser's native one freezes on screen while the file window is open): hidden after a click until the mouse leaves */
    b.addEventListener('click',()=>{b.classList.add('pph-nt');inp.click();});b.addEventListener('mouseleave',()=>b.classList.remove('pph-nt'));
    inp.addEventListener('change',()=>{run(inp.files&&inp.files[0]);inp.value='';});
    const text=form.querySelector('input');(text&&text.parentNode?text:form).insertAdjacentElement('afterend',b);form.appendChild(inp);
    return true;
  }
  let n=0;const iv=setInterval(()=>{if(install()||++n>40)clearInterval(iv);},500);
})();
