/* PricePulse AI-PLAN P5 (trust) + P7 (price-drop protection info) — site side.
   - Product page: small "Wrong price? Report" link at the bottom-right of the dark best-price card; opens a small popup (needs supabase-trust-v1.sql).
     Popup: store (pre-filled), "What's wrong?" (required choice), price (required for lower/higher, checked against the current price), one report per product + store per day per browser. No free-text note.
   - New page #/how-we-check : how PricePulse checks prices (plain, true statements only). Linked from the footer and the popup.
   - (19 Nov: return-window line removed; report moved from under the trust strip into the dark card.) */
(function(){
  'use strict';
  if(window.__ppTrustV1)return;window.__ppTrustV1=true;
  const H=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const REASONS={low:'Lower on the store page',high:'Higher on the store page',oos:'Out of stock there',var:'Wrong product or variant'};
  function css(){if(document.getElementById('ppTrustCss'))return;const st=document.createElement('style');st.id='ppTrustCss';
    st.textContent='.ppt-rl{position:absolute;right:30px;bottom:26px;background:none;border:0;padding:2px 0;font:inherit;font-size:12px;font-weight:500;color:#8fa39a;text-decoration:underline;text-underline-offset:2px;cursor:pointer;z-index:2}.ppt-rl:hover,.ppt-rl[aria-expanded=true]{color:#fff}'
    +'.ppt-pop{position:fixed;left:8px;top:8px;width:min(300px,calc(100vw - 16px));max-height:calc(100vh - 16px);overflow:auto;background:#fff;color:#15211c;border-radius:14px;padding:14px;box-shadow:0 10px 28px rgba(0,0,0,.35);z-index:99999;font-size:13px;line-height:1.4;box-sizing:border-box;text-align:left}'
    +'.ppt-pop h4{margin:0 22px 2px 0;font-size:14px;font-weight:700;color:#15211c}.ppt-pop p{margin:0 0 4px;font-size:12px;color:#4b5f56}.ppt-pop .ppt-f{font-size:11.5px;color:#4b5f56;margin:9px 0 4px;font-weight:600}'
    +'.ppt-pop select,.ppt-pop input[type=text]{width:100%;height:34px;font:inherit;font-size:13px;color:#15211c;background:#fff;border:1.5px solid #9fb8ab;border-radius:8px;padding:0 8px;box-sizing:border-box}.ppt-pop select{-webkit-appearance:none;appearance:none;padding-right:34px;background:#fff url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2712%27 height=%278%27 viewBox=%270 0 12 8%27%3E%3Cpath d=%27M1 1.5l5 5 5-5%27 fill=%27none%27 stroke=%27%2315211c%27 stroke-width=%271.8%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27/%3E%3C/svg%3E") no-repeat right 14px center;background-size:12px 8px;cursor:pointer}.ppt-pop select:focus,.ppt-pop input[type=text]:focus{outline:0;border-color:#1f7a55;box-shadow:0 0 0 3px rgba(31,122,85,.18)}'
    +'.ppt-ch{display:block;border:1.5px solid #9fb8ab;border-radius:8px;padding:7px 10px;margin:0 0 5px;font-size:12.5px;cursor:pointer;color:#15211c;background:#fff}.ppt-ch.on{border-color:#1f7a55;background:#e8f3ec;color:#0f3d2a;font-weight:600}.ppt-ch input{position:absolute;opacity:0;pointer-events:none}.ppt-ch:focus-within{box-shadow:0 0 0 3px rgba(31,122,85,.18)}'
    +'.ppt-err{display:none;color:#a32d2d;font-size:11.5px;margin:3px 0 0}.ppt-err.on{display:block}'
    +'.ppt-pop .ppt-send{width:100%;margin-top:11px;background:#1f7a55;color:#fff;border:0;border-radius:8px;height:36px;font:inherit;font-size:13px;font-weight:700;cursor:pointer}.ppt-pop .ppt-send:hover{background:#186445}'
    +'.ppt-pop .ppt-x{position:absolute;top:8px;right:10px;background:none;border:0;color:#4b5f56;font-size:18px;line-height:1;cursor:pointer;padding:2px 4px}'
    +'.ppt-pop small{display:block;margin-top:8px;font-size:11.5px;color:#4b5f56}.ppt-pop small a{color:#1f7a55;font-weight:600;text-decoration:underline}.ppt-ok{color:#1f7a55;font-weight:700;text-align:center;padding:22px 0;margin:0}'
    +'@media(max-width:420px){.ppt-rl{position:static;align-self:flex-end;margin-top:2px}}'
    +'.ppt-page{max-width:820px;margin:0 auto;padding:24px 16px 60px;line-height:1.65}.ppt-page h1{font-size:28px;margin:0 0 12px}.ppt-page h2{font-size:18px;margin:22px 0 6px}.ppt-page li{margin:4px 0}';document.head.appendChild(st);}
  const num=s=>parseInt(String(s||'').replace(/[^0-9]/g,''),10)||0;
  const today=()=>new Date().toISOString().slice(0,10);
  const getStores=()=>[...new Set([...document.querySelectorAll('article.ppx-store[data-retailer]')].map(e=>String(e.dataset.retailer||'').trim()).filter(s=>s&&s.length<40))].slice(0,12);
  function build(hero,id){
    css();
    const ref=num(hero.querySelector('.ppx-hero-price b')&&hero.querySelector('.ppx-hero-price b').textContent);
    const btn=hero.querySelector('.ppx-btn-primary');const bm=btn&&/\bon\s+(.+?)\s*$/i.exec(btn.textContent.replace(/\s+/g,' ').trim());
    const link=document.createElement('button');link.type='button';link.className='ppt-rl';link.textContent='Wrong price? Report';link.setAttribute('aria-expanded','false');
    const pop=document.createElement('div');pop.className='ppt-pop';pop.hidden=true;pop.setAttribute('role','dialog');pop.setAttribute('aria-label','Report a wrong price');
    const draw=()=>{
      const stores=getStores();const pre=bm?stores.find(s=>s.toLowerCase()===bm[1].toLowerCase()):'';
      pop.innerHTML=`<button type="button" class="ppt-x" aria-label="Close">×</button><form novalidate><h4>Report a wrong price</h4><p>Tell us what you see on the store page.</p>`
      +`<div class="ppt-f">Store</div>${stores.length?`<select name="store">${stores.map(s=>`<option${s===pre?' selected':''}>${H(s)}</option>`).join('')}</select>`:`<input type="text" name="store" maxlength="60" value="${H(bm?bm[1]:'')}" placeholder="Store">`}`
      +`<div class="ppt-f">What's wrong?</div><select name="why"><option value="">Choose one</option>${Object.keys(REASONS).map(k=>`<option value="${k}">${H(REASONS[k])}</option>`).join('')}</select><div class="ppt-err" data-e="why">Choose what's wrong</div>`
      +`<div data-pw hidden><div class="ppt-f">Price you see there</div><input type="text" name="price" inputmode="numeric" maxlength="9" placeholder="e.g. ${ref?ref-1000>0?ref-1000:ref:'45999'}"><div class="ppt-err" data-e="price">Enter the price you see on the store page</div></div>`
      +`<div class="ppt-err" data-e="dup">You already reported this today</div><button type="submit" class="ppt-send">Send report</button><small>We check reports by hand. <a href="#/info/howcheck">How we check prices</a></small></form>`;
      const f=pop.querySelector('form');const err=k=>f.querySelector('[data-e="'+k+'"]');const pw=f.querySelector('[data-pw]');
      pop.querySelector('.ppt-x').onclick=()=>close();
      f.elements.why.addEventListener('change',()=>{const v=f.elements.why.value;
        err('why').classList.remove('on');err('dup').classList.remove('on');
        pw.hidden=!(v==='low'||v==='high');err('price').classList.remove('on');place();});
      f.elements.price&&f.elements.price.addEventListener('input',()=>err('price').classList.remove('on'));
      f.elements.store&&f.elements.store.addEventListener('change',()=>err('dup').classList.remove('on'));
      f.addEventListener('submit',async e=>{e.preventDefault();
        const why=f.elements.why.value||'';const store=String(f.elements.store.value||'').trim();
        if(!why){err('why').classList.add('on');place();return;}
        let price=null;
        if(why==='low'||why==='high'){price=num(f.elements.price.value);if(!price||(ref&&(price<ref*0.5||price>ref*2))){err('price').classList.add('on');place();return;}}
        const key='pptRep:'+id+':'+store.toLowerCase()+':'+today();let seen=false;try{seen=!!localStorage.getItem(key);}catch(_){}
        if(seen){err('dup').classList.add('on');place();return;}
        const b=f.querySelector('.ppt-send');b.disabled=true;b.textContent='Sending…';
        let ok=false;try{if(typeof supabaseClient!=='undefined'&&supabaseClient){const r=await supabaseClient.rpc('pp_price_report_add',{p_product:id,p_store:store,p_price:price,p_note:REASONS[why],p_url:location.href});ok=!r.error&&r.data&&r.data.ok;}}catch(_){}
        if(ok){try{localStorage.setItem(key,'1');}catch(_){}}
        pop.innerHTML=ok?'<p class="ppt-ok">Thanks! We will re-check this price.</p>':'<p class="ppt-ok" style="color:#a32d2d">Could not send right now. Please try again later.</p>';
        place();setTimeout(close,ok?1800:2600);});
    };
    pop.__link=link;
    const topSafe=()=>{let t=8;document.querySelectorAll('header,nav,.nav-wrap,.header,[class*=header],[class*=navbar]').forEach(e=>{const cs=getComputedStyle(e);if(cs.position!=='fixed'&&cs.position!=='sticky')return;const b=e.getBoundingClientRect();if(b.top<=2&&b.bottom<260&&b.height>20)t=Math.max(t,b.bottom+8);});return t;};
    const place=()=>{const r=link.getBoundingClientRect(),vw=window.innerWidth,vh=window.innerHeight,ts=topSafe();
      if(r.bottom<=ts||r.top>vh){close();return;}
      pop.style.maxHeight=Math.max(160,vh-ts-8)+'px';
      const w=pop.offsetWidth,h=pop.offsetHeight;const left=Math.max(8,Math.min(r.right-w,vw-w-8));let top;
      if(vh-r.bottom-8>=h+6)top=r.bottom+6;else if(r.top-ts>=h+6)top=r.top-h-6;else top=Math.max(ts,Math.min(r.bottom+6,vh-h-8));
      pop.style.left=left+'px';pop.style.top=top+'px';};
    const close=()=>{pop.hidden=true;link.setAttribute('aria-expanded','false');window.removeEventListener('scroll',place,true);window.removeEventListener('resize',place);};
    link.addEventListener('click',e=>{e.stopPropagation();if(!pop.hidden){close();return;}draw();pop.hidden=false;link.setAttribute('aria-expanded','true');
      try{link.scrollIntoView({block:'center',behavior:'instant'});}catch(_){link.scrollIntoView(true);}
      place();requestAnimationFrame(()=>{if(!pop.hidden)place();});window.addEventListener('scroll',place,true);window.addEventListener('resize',place);});
    pop.addEventListener('click',e=>e.stopPropagation());
    document.addEventListener('click',()=>{if(!pop.hidden)close();});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!pop.hidden)close();});
    hero.appendChild(link);document.body.appendChild(pop);
  }
  function paint(){
    const m=/^#\/product\/([^?/]+)/.exec(location.hash);if(!m)return;
    const id=decodeURIComponent(m[1]);
    document.querySelectorAll('.ppt-rep').forEach(e=>e.remove());
    document.querySelectorAll('.ppt-pop').forEach(p=>{if(!p.__link||!p.__link.isConnected)p.remove();});
    document.querySelectorAll('.ppx-hero:not(.is-pending)').forEach(hero=>{
      if(hero.querySelector('.ppt-rl'))return;
      if(!hero.querySelector('.ppx-hero-price'))return;
      build(hero,id);
    });
  }
  const BODY=`<p><strong>Last updated: November 2026</strong></p>
    <p>We want you to trust every number you see here. This is exactly what each label means.</p>
    <p><strong>Verified</strong><br>A PricePulse team member opened the store's own product page and checked the price, stock and variant. Every verified price shows when it was checked. After 24 hours it is hidden until it is checked again.</p>
    <p><strong>Seen</strong><br>Prices seen by shoppers who use the PricePulse browser extension, on the store's page. They are never shown as "Verified".</p>
    <p><strong>From the web</strong><br>On Price Check, our system searches for the same product on other stores and reads the price from each store's page. We never use a price written by AI. If a page cannot be read, we show "Check price on store" without a number. Prices in your area (quick-commerce apps) can be different.</p>
    <p><strong>Deal Score and price history</strong><br>Made only from our verified price checks. "Lowest in 30 days" is shown only when it is true. We do not show "% off MRP" as a real discount when the price is the usual one. "Buy now or wait?" uses past prices only. We do not forecast sales.</p>
    <p><strong>Money</strong><br>Some store links earn us a commission at no extra cost to you. It never changes the order of prices: the cheapest store is shown first even when we earn nothing from it.</p>
    <p><strong>Found a wrong price?</strong><br>Use "Wrong price? Report" on the product page. We check every report by hand.</p>`;
  function reg(){if(typeof infoContent!=='undefined'&&infoContent&&!infoContent.howcheck){infoContent.howcheck={title:'How we check prices',body:BODY};return true;}return typeof infoContent!=='undefined';}
  reg();
  function route(){reg();if(typeof window.ppGoPage==='function')window.ppGoPage('info','howcheck');}
  function footer(){const info=document.querySelector('.footer .info-link[data-info="affiliate"]');if(info&&!document.getElementById('pptFootLink')){const a=document.createElement('button');a.id='pptFootLink';a.type='button';a.className='info-link';a.dataset.info='howcheck';a.textContent='How we check prices';info.after(a);}}
  if(typeof window.ppRegisterRoute==='function')window.ppRegisterRoute('how-we-check',route);
  let t=0;const later=()=>{clearTimeout(t);t=setTimeout(()=>{paint();footer();},150);};
  new MutationObserver(later).observe(document.documentElement,{childList:true,subtree:true});
  window.addEventListener('hashchange',later);later();
})();
