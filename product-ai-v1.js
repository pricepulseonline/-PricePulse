/* PricePulse AI-PLAN P2 (similar but cheaper) — product page, from OUR data only. (R3 "ask about this product" now lives inside the Product details card: details-v260.js, 19 Nov.)
   P2: up to 3 products of the same category with a verified price at or below this one (not below 60% of it),
       best Deal Score first, clearly labelled "Similar, not the same product".
   R3: shopper types a question (or taps a chip); we look for it in the product details stores show on their pages
       (pp_ext_details_public). Found -> the store's own words; not found -> "Not in our data". No AI, nothing guessed. */
(function(){
  'use strict';
  if(window.__ppProductAiV1)return;window.__ppProductAiV1=true;
  const H=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const M=n=>'₹'+Math.round(n).toLocaleString('en-IN');
  const K=()=>window.ppLinkKit;
  const det=new Map();
  function details(id){if(det.has(id))return det.get(id);const p=(async()=>{try{if(typeof supabaseClient==='undefined'||!supabaseClient)return null;const r=await supabaseClient.rpc('pp_ext_details_public',{p_product_id:id});return r.error||!r.data||r.data.ok===false?null:r.data;}catch(_){return null;}})();det.set(id,p);return p;}
  const val=v=>v&&typeof v==='object'?String(v.v??v.value??''):String(v??'');
  function pairs(d){const out=[];if(d)for(const g of [d.fields,d.specs])if(g&&typeof g==='object')for(const [k,v] of Object.entries(g)){const s=val(v).trim();if(s)out.push([k,s]);}return out;}
  function css(){if(document.getElementById('ppPaiCss'))return;const st=document.createElement('style');st.id='ppPaiCss';
    st.textContent='.ppai-sec{margin:18px 0;padding:14px 16px;border:1px solid #e3ebe7;border-radius:16px;background:#fff}.ppai-sec h2{font-size:17px;margin:0 0 4px}.ppai-sec .mut{font-size:12px;color:#64756e;margin:0 0 8px}.ppai-sim{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px}.ppai-sim a{display:flex;gap:10px;align-items:center;padding:8px;border:1px solid #e3ebe7;border-radius:12px;text-decoration:none;color:inherit}.ppai-sim img{width:48px;height:48px;object-fit:contain}.ppai-sim b{display:block;font-size:13px}.ppai-sim .pr{color:#1f7a55;font-weight:800}.ppai-sim small{display:block;font-size:11.5px;color:#64756e}.ppai-q form{display:flex;gap:6px}.ppai-q input{flex:1;font:inherit;padding:8px 10px;border:1px solid #d5e2db;border-radius:10px}.ppai-q button{font:inherit;border:0;border-radius:10px;background:#1f7a55;color:#fff;padding:8px 14px;font-weight:700;cursor:pointer}.ppai-chips{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.ppai-chips button{background:#f3f7f5;color:#10211b;border:1px solid #dbe7e1;border-radius:99px;padding:4px 10px;font-size:12px;font-weight:600}.ppai-ans{font-size:13.5px;line-height:1.5}.ppai-ans dt{color:#64756e;font-size:12px}.ppai-ans dd{margin:0 0 6px}.ppai-simup .ppai-note{font-size:12px;color:#64756e;margin:-2px 0 10px}';document.head.appendChild(st);}
  async function paint(){
    const m=/^#\/product\/([^?/]+)/.exec(location.hash);if(!m)return;const id=decodeURIComponent(m[1]);
    const page=document.querySelector('.ppx-product');const hero=page&&page.querySelector('.ppx-hero');if(!hero)return;
    {const cur=page.querySelector('.ppai-simup'),tg=page.querySelector('.ppx-similar');if(cur&&tg&&cur.nextElementSibling!==tg)tg.insertAdjacentElement('beforebegin',cur);}
    if(page.dataset.ppaiFor===id)return;page.dataset.ppaiFor=id;css();
    page.querySelectorAll('.ppai-sec,.ppai-q,.ppai-simup').forEach(x=>x.remove());
    const k=K();const idx=k?k.productIndex():[];const me=idx.find(x=>x.id===id);
    const myPrice=Number(String((hero.querySelector('.ppx-hero-price b')||{}).textContent||'').replace(/[^\d.]/g,''));
    const host=hero.closest('section,div')?.parentNode||page;
    // P2
    let sim=null;
    if(me&&me.category&&myPrice>0&&k){
      const list=idx.filter(x=>x.id!==id&&x.category===me.category).map(x=>{const b=k.bestPrice(x);let a=null;try{a=k.dealAnalysis(x.id,b.price,null,b.stores);}catch(_){}return {x,price:b.price,stores:b.stores,st:b.state,a};})
        .filter(r=>Number.isFinite(r.price)&&r.price<=myPrice&&r.price>=myPrice*0.6).sort((A,B)=>((B.a?.score??-1)-(A.a?.score??-1))||(A.price-B.price)).slice(0,3);
      if(list.length){sim=document.createElement('section');sim.className='ppx-panel ppai-simup';
        const img=x=>{const src=k.photoOf?k.photoOf(x):'';try{if(typeof ppGlobalPrimaryImageItem==='function'&&typeof ppGlobalImageDataAttrs==='function'&&typeof ppGlobalImageBgClass==='function'&&typeof ppGlobalImageStyle==='function'){const it=ppGlobalPrimaryImageItem(String(x.id||''),src||'');if(it&&it.url)return {surface:'pp-global-product-surface '+ppGlobalImageBgClass(it),html:`<img class="pp-global-product-image" src="${H(it.url)}" alt="" loading="lazy" ${ppGlobalImageDataAttrs(it)} style="${H(ppGlobalImageStyle(it))}">`};}}catch(_){}return {surface:'',html:src?`<img src="${H(src)}" alt="" loading="lazy">`:''};};
        const card=r=>{const im=img(r.x);const n=Array.isArray(r.stores)?r.stores.length:Number(r.stores)||0;const brand=r.x.brand||r.x.brandName||'';
          const sn=r.st?(r.st.uniqueLowest?.name||r.st.bestOffers?.[0]?.name||r.st.inStock?.[0]?.name||''):'';const pp=typeof window.ppMiniParts==='function'?window.ppMiniParts(r.x.id,sn,true):{heart:'',logo:'',cmp:''};
          return `<a class="ppx-mini" href="#/product/${encodeURIComponent(r.x.id)}"><span class="ppx-mini-img ${im.surface}">${im.html}${pp.heart}${pp.logo}</span>${brand?`<span class="ppx-mini-brand">${H(brand)}</span>`:''}<span class="ppx-mini-name">${H(r.x.name)}</span><span class="ppx-mini-price"><b>${M(r.price)}</b>${n?`<small>best of ${n} ${n===1?'store':'stores'}</small>`:''}${r.price<myPrice?`<small class="ppx-mini-diff is-less">${M(myPrice-r.price)} cheaper${r.a?' · Deal Score '+r.a.score:''}</small>`:r.a?`<small>Deal Score ${r.a.score}</small>`:''}</span>${pp.cmp}<span class="ppx-mini-go" aria-hidden="true">→</span></a>`;};
        sim.innerHTML=`<div class="ppx-panel-head"><div><span class="ppx-eyebrow">SIMILAR PRODUCTS</span><h2>Similar, but cheaper</h2></div></div><p class="ppai-note">Similar products in ${H(k.catLabel?k.catLabel(me.category):me.category)} with a verified price at or below this one. Not the same product: compare the details before you buy.</p><div class="ppx-mini-row">${list.map(card).join('')}</div>`;}
    }
    const heroBlock=hero.parentNode===page?hero:hero.closest('.ppx-product > *')||hero;
    if(sim){const tgt=page.querySelector('.ppx-similar');if(tgt)tgt.insertAdjacentElement('beforebegin',sim);else page.appendChild(sim);}
  }
  let t=0;const later=()=>{clearTimeout(t);t=setTimeout(()=>{paint().catch(()=>{});},350);};
  new MutationObserver(later).observe(document.documentElement,{childList:true,subtree:true});
  window.addEventListener('hashchange',later);later();
})();
