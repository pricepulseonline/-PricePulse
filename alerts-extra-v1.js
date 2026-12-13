/* PricePulse AI-PLAN M + P8 — site side (needs supabase-alerts-extra-v1.sql + supabase-telegram-alerts-v2.sql; sender = Edge Function send-deal-alerts).
   (Q10 back in stock moved to premium-v200.js window.ppStock, 4 Dec 2026.)
   - My Alerts page: R4 monthly report (found lower prices + watchlist + right time to buy + share with ₹100 referral; pp_my_report, supabase-monthly-report-v1.sql)
     + "Get alerts on Telegram" (links your Telegram, once) + "Weekly price email" on/off. Both cards appear together, after the data. */
(function(){
  'use strict';
  if(window.__ppAlertsExtraV1)return;window.__ppAlertsExtraV1=true;
  const sb=()=>typeof supabaseClient!=='undefined'?supabaseClient:null;
  const signed=()=>{try{return typeof currentUser!=='undefined'&&!!currentUser;}catch(_){return false;}};
  const signIn=()=>document.getElementById('signInBtn')?.click();
  function css(){if(document.getElementById('ppAeCss'))return;const st=document.createElement('style');st.id='ppAeCss';
    st.textContent='.ppae-card{margin:12px 0 16px;padding:14px 16px;border:1px solid #E1E6E3;border-radius:16px;background:#fff;display:flex;flex-wrap:wrap;gap:10px;align-items:center}.ppae-card b{flex-basis:100%;font-size:15px}.ppae-card small{flex-basis:100%;color:#5B655F;font-size:12px}.ppae-card button{border:1px solid #E1E6E3;background:#F6F8F7;border-radius:10px;padding:8px 12px;font:inherit;font-weight:700;cursor:pointer}.ppae-card button.on{background:#148362;color:#fff;border-color:#148362}'
      +'.ppae-sv{margin:12px 0 4px;border-radius:22px;overflow:hidden;background:#fff;border:1px solid #E1E6E3;box-shadow:0 10px 30px rgba(16,33,27,.08);color:#10211B}'
      +'.ppae-sv-hd{padding:20px 24px 20px;color:#10211B;background:#fff;border-bottom:1px solid #E1E6E3}'
      +'.ppae-sv-top{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}.ppae-sv-k{font-size:11px;font-weight:800;letter-spacing:.12em;color:#148362}'
      +'.ppae-sv-tb{display:inline-flex;gap:2px;padding:3px;border-radius:99px;background:#EAFBF6}.ppae-sv-tb button{border:0;background:transparent;color:#148362;font:800 12px Manrope,sans-serif;padding:6px 12px;border-radius:99px;cursor:pointer}.ppae-sv-tb button.on{background:#E8B954;color:#10211B}'
      +'.ppae-sv-mid{display:flex;gap:18px;align-items:flex-end;flex-wrap:wrap;margin-top:10px}.ppae-sv-l{flex:1;min-width:220px}'
      +'.ppae-sv-a{font-family:Sora,Manrope,sans-serif;font-size:40px;font-weight:800;line-height:1.1;margin:0 0 4px;color:#148362}.ppae-sv-s{font-size:13px;color:#5B655F;margin:0;line-height:1.5}'
      +'.ppae-sv-st{display:flex;gap:10px;flex-wrap:wrap}.ppae-sv-c{min-width:112px;padding:10px 14px;border-radius:14px;background:#F6F8F7;border:1px solid #E1E6E3}.ppae-sv-c small{display:block;font-size:11px;color:#5B655F;font-weight:700}.ppae-sv-c b{font-size:17px;font-weight:800;color:#10211B}'
      +'.ppae-sv-sec{padding:4px 24px 6px}.ppae-sv-h{margin:14px 0 2px;font:800 13px Manrope,sans-serif;letter-spacing:.04em;color:#5B655F;text-transform:uppercase}'
      +'.ppae-sv-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:12px;margin:8px 0 10px}'
      +'.ppae-t{position:relative;display:flex;flex-direction:column;gap:4px;padding:10px 10px 12px;border:1px solid #E1E6E3;border-radius:20px;background:#fff;color:#10211B;text-decoration:none;min-width:0;transition:box-shadow .15s,transform .15s}.ppae-t:hover{box-shadow:0 8px 22px rgba(16,33,27,.10);transform:translateY(-1px)}'
      +'.ppae-t .ph{display:flex;align-items:center;justify-content:center;aspect-ratio:1/1;border:1px solid #E1E6E3;border-radius:14px;background:#fff;overflow:hidden;margin-bottom:4px}.ppae-t .ph img{width:86%;height:86%;object-fit:contain}'
      +'.ppae-t .tg{position:absolute;top:16px;left:16px;font-size:11px;font-weight:800;padding:3px 8px;border-radius:99px;background:#EAFBF6;border:1px solid #18D49D;color:#148362}.ppae-t .tg.up{background:#FFF6DF;border-color:#F1D496;color:#E5484D}.ppae-t .tg.lo{background:#FFF6DF;border-color:#E8B954;color:#8A6514}'
      +'.ppae-t .nm{font-size:13px;font-weight:800;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:34px}'
      +'.ppae-t .pr{font-size:15px;font-weight:800;color:#148362}.ppae-t.up .pr{color:#E5484D}.ppae-t .pr s{font-size:12px;font-weight:600;color:#7E8C84;margin-right:4px}.ppae-t small{font-size:12px;color:#5B655F}.ppae-t .go{margin-top:auto;align-self:flex-start;background:#E8B954;color:#10211B;font-weight:800;font-size:12px;padding:6px 11px;border-radius:99px}'
      +'@media(max-width:620px){.ppae-sv-g{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}}'
      +'.ppae-sv{display:none}.ppae-rep-on .ppae-sv{display:block;margin-top:-14px}.ppae-rep-on .pp-alerts-shell>:not(.pp-da-brand):not(.pp-da-head):not(.pp-da-toolbar){display:none!important}'
      +'body .ppx-page-head .pp-ob-acts .ppae-rb.is-on,body .ppx-page-head .pp-ob-acts .ppae-rb.is-on:hover{background:#E8B954!important;color:#10211B!important;border-color:#E8B954!important}.ppae-rb svg{width:15px;height:15px}'
      +'@media(max-width:760px){body .pp-onebar .pp-ob-acts:has(.ppae-rb){flex:0 0 auto;flex-direction:row;gap:6px}body .pp-onebar .pp-ob-acts:has(.ppae-rb) .pp-hb-btn{padding:0 10px;gap:5px;white-space:nowrap}body .pp-onebar .pp-ob-acts:has(.ppae-rb) .pp-hb-btn svg{width:13px;height:13px}}'
      +'.ppae-rb .ppae-sh{display:none}@media(max-width:400px){body .ppae-rb .ppae-my{display:none}body .ppae-rb .ppae-sh{display:inline}}'
      +'.ppae-sv-e{padding:16px 24px;font-size:14px;color:#33443c;line-height:1.55}'
      +'.ppae-sv-sh{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:8px 24px 18px;padding:14px 16px;border-radius:16px;background:linear-gradient(135deg,#FFF6DF,#FDF0CC);border:1px solid #E8B954}'
      +'.ppae-sv-sh .t{flex:1;min-width:200px}.ppae-sv-sh .t b{display:block;font-size:15px;color:#2A1E05}.ppae-sv-sh .t a{font-size:12px;color:#8A6514}'
      +'.ppae-sv-sh .bt{display:flex;gap:8px;flex-wrap:wrap}.ppae-sv-sh button{border:0;border-radius:99px;padding:9px 14px;font:800 13px Manrope,sans-serif;cursor:pointer;background:#10211B;color:#fff}.ppae-sv-sh button.wa{background:#148362}.ppae-sv-sh button.ln{background:#fff;color:#10211B;border:1px solid #E8B954}'
      +'@media(max-width:620px){.ppae-sv-hd{padding:16px 16px 18px}.ppae-sv-a{font-size:32px}.ppae-sv-st{width:100%}.ppae-sv-c{flex:1;min-width:0;padding:8px 10px}.ppae-sv-c b{font-size:15px}.ppae-sv-sec{padding:4px 16px 6px}.ppae-sv-sh{margin:8px 16px 16px}.ppae-sv-e{padding:14px 16px}}';document.head.appendChild(st);}
  async function rpc(n,a){const c=sb();if(!c)return null;try{const r=await c.rpc(n,a||{});return r.error?null:r.data;}catch(_){return null;}}
  // R4 (6 Dec 2026): monthly report - no purchase needed (pp_my_report, supabase-monthly-report-v1.sql).
  // "Found lower" = gap between the store opened from PricePulse and the costliest verified store at that moment (server snapshot).
  // Share = image card + WhatsApp + link with the user's referral code (₹100 + ₹100 rule of the wallet, terms apply).
  const inr=n=>'₹'+Math.round(Number(n)||0).toLocaleString('en-IN');
  const esc=t=>String(t==null?'':t).replace(/[&<>"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]));
  const SITE='https://price-pulse.in';
  const RP={v:{},kind:'month',code:'',on:false,prev:''};
  const repHead=v=>{const f=Number(v.found)||0,d=Number(v.drop_total)||0;return f>0?{a:inr(f),s:`lower prices found for you on ${v.found_n} product${v.found_n==1?'':'s'}, compared with the costliest verified store.`}
    :d>0?{a:inr(d),s:`your watchlist got cheaper on ${v.drop_n} product${v.drop_n==1?'':'s'}.`}:{a:'₹0',s:'Open stores from PricePulse while signed in - every lower price we find for you adds up here.'};};
  function tile(x,tag,cls,price,was,sub,go){return `<a class="ppae-t ${cls||''}" href="#/product/${encodeURIComponent(x.product_id)}"><span class="ph">${x.image?`<img src="${esc(x.image)}" alt="" loading="lazy">`:''}</span><span class="tg ${cls||''}">${tag}</span><b class="nm">${esc(x.name)}</b><span class="pr">${was?`<s>${inr(was)}</s>`:''}${inr(price)}</span><small>${sub}</small>${go?'<span class="go">Buy now ›</span>':''}</a>`;}
  function reportHTML(v){
    const yr=v.kind==='year',hd=repHead(v),box=(k,val)=>`<div class="ppae-sv-c"><small>${k}</small><b>${val}</b></div>`;
    const found=(v.found_items||[]).map(x=>tile(x,`${inr(x.saved)} lower`,'',x.price,x.ref_price,`at ${esc(x.store)} · vs ${esc(x.ref_store)}`)).join('');
    const drops=(v.drops||[]).map(x=>tile(x,`▼ ${inr(x.p0-x.p1)}`,'',x.p1,x.p0,`at ${esc(x.store)}`)).join('')
      +(v.ups||[]).map(x=>tile(x,`▲ ${inr(x.p1-x.p0)}`,'up',x.p1,x.p0,`at ${esc(x.store)} · better to wait`)).join('');
    const buy=yr?'':(v.buy||[]).map(x=>tile(x,'Lowest in 90 days','lo',x.p1,0,`at ${esc(x.store)}`,true)).join('');
    const any=found||drops||buy;
    return `<div class="ppae-sv-hd"><div class="ppae-sv-top"><div class="ppae-sv-k">YOUR ${yr?'YEAR':'MONTH'} ON PRICEPULSE · ${esc(String(v.label||'').toUpperCase())}</div><div class="ppae-sv-tb"><button type="button" data-rp="month" class="${yr?'':'on'}">This month</button><button type="button" data-rp="year" class="${yr?'on':''}">${yr?esc(v.label):'This year'}</button></div></div>`
      +`<div class="ppae-sv-mid"><div class="ppae-sv-l"><div class="ppae-sv-a">${hd.a}</div><p class="ppae-sv-s">${esc(hd.s)}</p></div>`
      +`<div class="ppae-sv-st">${box('Watchlist cheaper',inr(v.drop_total))}${box('Alerts hit',Number(v.hits)||0)}${yr?box('Friends invited',Number(v.invited)||0):box('Last month found',inr(v.last_found))}</div></div></div>`
      +(found?`<div class="ppae-sv-sec"><p class="ppae-sv-h">Lower prices we found</p><div class="ppae-sv-g">${found}</div></div>`:'')
      +(drops?`<div class="ppae-sv-sec"><p class="ppae-sv-h">Your watchlist</p><div class="ppae-sv-g">${drops}</div></div>`:'')
      +(buy?`<div class="ppae-sv-sec"><p class="ppae-sv-h">Right time to buy</p><div class="ppae-sv-g">${buy}</div></div>`:'')
      +(any?'':`<div class="ppae-sv-e">Nothing yet ${yr?'this year':'this month'}. Add products to your Wishlist or set a Deal alert, and open stores from PricePulse - your report fills up here and arrives by email on the 1st.</div>`)
      +`<div class="ppae-sv-sh"><div class="t"><b>Share your ${yr?'year':'month'} - you and your friend both get ₹100</b><a href="wallet.html#invite">Terms apply · How rewards work</a></div><div class="bt"><button type="button" class="wa" data-rp-sh="wa">WhatsApp</button><button type="button" data-rp-sh="card">Share card</button><button type="button" class="ln" data-rp-sh="link">Copy link</button></div></div>`;
  }
  async function refCode(){if(RP.code)return RP.code;const r=await rpc('pp_get_or_create_referral_code');const c=String(Array.isArray(r)?r[0]||'':r||'').toUpperCase();if(/^PULSE[A-Z0-9-]{4,24}$/.test(c))RP.code=c;return RP.code;}
  const refUrl=c=>c?`${SITE}/?ref=${encodeURIComponent(c)}`:SITE;
  function shareText(v,url){const f=Number(v.found)||0,d=Number(v.drop_total)||0,when=v.kind==='year'?`in ${v.label}`:`this ${v.label}`;
    const line=f>0?`PricePulse found me ${inr(f)} lower prices ${when} 🔥`:d>0?`My watchlist got ${inr(d)} cheaper ${when} on PricePulse 🔥`:'I compare prices on PricePulse before I buy 🔥';
    return `${line}\nIt checks Amazon, Flipkart, Croma, Myntra & more and shows the lowest verified price.\nJoin with my link - we both get ₹100: ${url}`;}
  function drawCard(v,url,noLogo){return new Promise(res=>{const W=1080,H=1350,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
    const bg=g.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#10211B');bg.addColorStop(1,'#10211B');g.fillStyle=bg;g.fillRect(0,0,W,H);
    const gl=g.createRadialGradient(160,140,10,160,140,700);gl.addColorStop(0,'rgba(24,212,157,.25)');gl.addColorStop(1,'rgba(24,212,157,0)');g.fillStyle=gl;g.fillRect(0,0,W,H);
    g.fillStyle='#E8B954';g.fillRect(0,H-14,W,14);
    const f=Number(v.found)||0,d=Number(v.drop_total)||0,big=f>0?inr(f):d>0?inr(d):'',sub=f>0?'lower prices found for me':d>0?'my watchlist got cheaper':'';
    const T=(t,x,y,font,col,al)=>{g.font=font;g.fillStyle=col;g.textAlign=al||'left';g.fillText(t,x,y);};
    const fin=()=>{T('Price',230,150,'800 64px Sora,Manrope,sans-serif','#FFFFFF');T('Pulse',230+g.measureText('Price').width,150,'800 64px Sora,Manrope,sans-serif','#18D49D');T('RIGHT PRICE, RIGHT CHOICE',232,195,'700 24px Manrope,sans-serif','rgba(255,255,255,.88)');
      T(`MY ${v.kind==='year'?'YEAR':'MONTH'} ON PRICEPULSE · ${String(v.label||'').toUpperCase()}`,90,360,'800 30px Manrope,sans-serif','#18D49D');
      if(big){T(big,90,520,'800 150px Sora,Manrope,sans-serif','#18D49D');T(sub,92,590,'700 44px Manrope,sans-serif','#FFFFFF');}
      else{T('I check the lowest',90,500,'800 84px Sora,Manrope,sans-serif','#18D49D');T('verified price first.',90,600,'800 84px Sora,Manrope,sans-serif','#FFFFFF');}
      const st=[['Watchlist cheaper',inr(d)],['Alerts hit',String(Number(v.hits)||0)],['Stores compared','6+']];
      st.forEach(([k,val],i)=>{const x=90+i*310;g.fillStyle='rgba(255,255,255,.07)';g.strokeStyle='rgba(24,212,157,.35)';g.lineWidth=2;g.beginPath();g.roundRect(x,680,280,150,24);g.fill();g.stroke();
        T(k,x+24,730,'700 26px Manrope,sans-serif','#98C9BA');T(val,x+24,795,'800 46px Sora,Manrope,sans-serif','#FFFFFF');});
      g.fillStyle='#E8B954';g.beginPath();g.roundRect(90,920,900,230,32);g.fill();
      T('Join with my link -',130,1000,'800 50px Sora,Manrope,sans-serif','#10211B');T('we both get ₹100',130,1066,'800 50px Sora,Manrope,sans-serif','#10211B');
      T(url.replace(/^https:\/\//,''),130,1120,'700 30px Manrope,sans-serif','#8A6514');
      T('Terms apply · price-pulse.in',W/2,1262,'600 24px Manrope,sans-serif','#98C9BA','center');
      try{c.toBlob(b=>res(b),'image/png');}catch(_){res(noLogo?null:drawCard(v,url,true));}};
    if(noLogo)return fin();const im=new Image();im.onload=()=>{g.drawImage(im,90,80,120,120);fin();};im.onerror=fin;im.src='logo-icon.png?v=22';});}
  async function doShare(kind,btn){
    if(!signed()){signIn();return;}const v=RP.v[RP.kind];if(!v)return;const old=btn.textContent;btn.disabled=true;
    try{const url=refUrl(await refCode()),txt=shareText(v,url);
      if(kind==='wa'){window.open('https://wa.me/?text='+encodeURIComponent(txt),'_blank','noopener');}
      else if(kind==='link'){await navigator.clipboard.writeText(txt);btn.textContent='Copied ✓';setTimeout(()=>{btn.textContent=old;},1800);}
      else{const b=await drawCard(v,url);if(!b)throw new Error('card');const file=new File([b],'my-pricepulse-'+String(v.label||'report').toLowerCase()+'.png',{type:'image/png'});
        let shared=false;if(navigator.canShare&&matchMedia('(pointer:coarse)').matches&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],text:txt});shared=true;}catch(e){shared=e&&e.name==='AbortError';}}
        if(!shared){const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);try{await navigator.clipboard.writeText(txt);}catch(_){}btn.textContent='Saved · text copied ✓';setTimeout(()=>{btn.textContent=old;},2200);}}
    }catch(_){btn.textContent='Try again';setTimeout(()=>{btn.textContent=old;},1800);}finally{btn.disabled=false;}
  }
  function reportCard(v){
    const el=document.createElement('section');el.className='ppae-sv';RP.v.month=v;RP.kind='month';el.innerHTML=reportHTML(v);
    el.addEventListener('click',async e=>{
      const t=e.target.closest('[data-rp]');if(t){const k=t.dataset.rp;if(k===RP.kind)return;if(!RP.v[k]){t.textContent='Loading…';const r=await rpc('pp_my_report',{p_kind:k});if(!r||!r.ok){el.innerHTML=reportHTML(RP.v[RP.kind]);return;}RP.v[k]=r;}RP.kind=k;el.innerHTML=reportHTML(RP.v[k]);return;}
      const s=e.target.closest('[data-rp-sh]');if(s)doShare(s.dataset.rpSh,s);
    });
    return el;
  }
  // Report sits behind its own button in the page hero, next to "My Wishlist" (6 Dec 2026): one thing on screen at a time.
  // The button is part of the hero itself (premium-v200.js, Deal Alerts pageHead) so it shows with the page, never late.
  // Click = report on / off. Active / Triggered / All also bring the alerts back. Phone: title + both buttons on one line.
  function repTab(){
    const page=document.querySelector('.ppx-list-page');if(!page)return;
    const b=page.querySelector('.ppx-page-head [data-ae-rep]');if(!b)return;
    page.classList.toggle('ppae-rep-on',RP.on);b.classList.toggle('is-on',RP.on);b.setAttribute('aria-pressed',RP.on?'true':'false');
    const fl=page.querySelectorAll('.pp-da-tabs [data-deal-alert-action=filter]');
    if(RP.on){fl.forEach(x=>{if(x.classList.contains('is-active')){RP.prev=x.dataset.filter;x.classList.remove('is-active');}});}
    else if(RP.prev&&![...fl].some(x=>x.classList.contains('is-active'))){fl.forEach(x=>x.classList.toggle('is-active',x.dataset.filter===RP.prev));}
  }
  document.addEventListener('click',e=>{
    if(e.target.closest('[data-ae-rep]')){if(!signed()){signIn();return;}RP.on=!RP.on;repTab();if(RP.on)document.querySelector('.ppae-sv')?.scrollIntoView({block:'nearest',behavior:'smooth'});}
  },true);
  // the alert list handles its own tab clicks first, so watch the press (pointer / keyboard) to switch the report off
  const offByTab=e=>{if(RP.on&&e.target.closest&&e.target.closest('.pp-da-tabs [data-deal-alert-action=filter]')){RP.on=false;RP.prev='';repTab();}};
  window.addEventListener('pointerdown',offByTab,true);window.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')offByTab(e);},true);
  // M + P8
  let busy=null;
  async function alertsCard(){
    if(!/^#\/alerts/.test(location.hash))return;
    const page=document.querySelector('.ppx-list-page')||document.querySelector('.ppx-product');if(!page||page.querySelector('.ppae-card'))return;
    if(busy===page)return;busy=page;
    const [a,b,v]=signed()?await Promise.all([rpc('pp_tg_link_status'),rpc('pp_digest_get'),rpc('pp_my_report',{p_kind:'month'})]):[null,null,null];
    busy=null;if(!page.isConnected||page.querySelector('.ppae-card'))return;
    css();const c=document.createElement('section');c.className='ppae-card';
    c.innerHTML=`<b>More ways to get your alerts</b><button type="button" data-ae="tg">Get alerts on Telegram</button><button type="button" data-ae="dg">Weekly price email: Off</button><small>Telegram: your price and back-in-stock alerts as a message. Weekly email: every Sunday, the prices of your wishlist and alert products. Switch off any time.</small>`;
    const host=page.querySelector('.ppx-adopt-host');if(host)host.insertAdjacentElement('afterend',c);else{const head=page.querySelector('h1');(head&&head.closest('header')||head||page.firstElementChild||page).insertAdjacentElement('afterend',c);}
    if(v&&v.ok)c.insertAdjacentElement('beforebegin',reportCard(v));repTab();
    const tg=c.querySelector('[data-ae=tg]'),dg=c.querySelector('[data-ae=dg]');
    const paintTg=on=>{tg.classList.toggle('on',!!on);tg.textContent=on?'✓ Telegram alerts on (turn off)':'Get alerts on Telegram';tg.dataset.on=on?'1':'';};
    const paintDg=on=>{dg.classList.toggle('on',!!on);dg.textContent='Weekly price email: '+(on?'On':'Off');dg.dataset.on=on?'1':'';};
    if(a){tg.hidden=a.ready===false;paintTg(a.linked);}if(b)paintDg(b.on);
    tg.addEventListener('click',async()=>{if(!signed()){signIn();return;}
      if(tg.dataset.on){const r=await rpc('pp_tg_unlink');if(r)paintTg(false);return;}
      const w=window.open('about:blank','_blank');const r=await rpc('pp_tg_link_code');
      if(r&&r.ok&&r.url){if(w)w.location=r.url;else location.href=r.url;tg.textContent='Press START in Telegram, then come back';
        /* 14 Dec 2026: checked every 5 s while this tab is in view and the moment the person comes back to it, for 3 minutes (it was one check after 20 s: a later START left the button stuck) */
        const until=Date.now()+180000;let iv=0;
        const end=on=>{clearInterval(iv);document.removeEventListener('visibilitychange',look);if(tg.isConnected&&on!=null)paintTg(on);};
        async function look(){if(!tg.isConnected){end(null);return;}if(document.hidden)return;const s=await rpc('pp_tg_link_status');if(s&&s.linked)end(true);else if(Date.now()>until)end(false);}
        iv=setInterval(look,5000);document.addEventListener('visibilitychange',look);}
      else{if(w)w.close();tg.textContent='Could not start. Try again.';}});
    dg.addEventListener('click',async()=>{if(!signed()){signIn();return;}const r=await rpc('pp_digest_set',{p_on:!dg.dataset.on});if(r&&r.ok)paintDg(r.on);});
  }
  let t=0;const later=()=>{clearTimeout(t);t=setTimeout(()=>{alertsCard().catch(()=>{});repTab();},400);};
  new MutationObserver(()=>{if(RP.on)repTab();later();}).observe(document.documentElement,{childList:true,subtree:true});
  css();
  window.addEventListener('hashchange',()=>{if(!/^#\/alerts/.test(location.hash))RP.on=false;later();});later();
})();
