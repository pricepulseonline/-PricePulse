/* PricePulse membership page (9 Dec 2026; 12 Dec: Free + Pro only; 15 Dec: first month of Pro free with AutoPay): Free gets the plans page, a Pro member gets "My membership".
   Opens through window.renderProPanel(). Styles: pro-reference-redesign-v156.css (.ppm-*).
   Plan state is read from script.js (ppProIsActive = Pro member, ppPlanOfferInfo, ppProMembership, ppPlan).
   Every price, limit, month count and cashback word comes from the plan data (ppPlanKit = database setting "membership").
   Nothing here takes a payment or changes a plan: the buy buttons open that plan's checkout page (ppOpenCheckout, script.js). */
let ppProPageView=null;

function ppClosePremiumProPage(){
  ppProPageView?.remove();
  ppProPageView=null;
  document.body.classList.remove('pp-pro-page-open');
}

/* features not built yet carry a SOON tag on the plans page too (owner rule: unbuilt Pro features say SOON) */
const PPM_SOON=' <span class="ppm-soon">SOON</span>';
/* One list for the plan cards and the compare table, so the two can never disagree. Built from the plan data each time. */
function ppmRows(){
  const K=ppPlanKit,tg=k=>{const t=K.telegram(k);return t==null?'Unlimited':`${t} a month`;};
  return [
    ['Price compare, coupons, auto coupon','yes','yes'],
    ['Deal Alerts',K.alertsTxt('free'),K.alertsTxt('pro')],
    ['Telegram alerts',tg('free'),tg('pro')],
    ['Full price history, EMI real cost, monthly report','no','yes'],
    ['Cashback','Cashback','More'],
    ['Pro tools (price drop protection, best combo, sale planner, best time to buy)','no','soon'],
    ['Pro-only Telegram deals, family sharing','no','soon']
  ];
}
/* Plan cards (12 Dec 2026, owner OK on the demo): the SAME rows in the same order on Free and Pro, so the two cards read as one
   side-by-side compare. Each row: [Free text or null (= not in Free), Pro text, Pro adds more (green), not built yet (SOON)] */
function ppmCmpRows(){
  const K=ppPlanKit,n=v=>v==null?'Unlimited':String(v);
  const fa=K.alerts('free'),pa=K.alerts('pro'),ft=K.telegram('free'),pt=K.telegram('pro');
  return [
    ['Compare prices across stores','Compare prices across stores',false,false],
    ['Coupons + auto coupon at checkout','Coupons + auto coupon at checkout',false,false],
    [`<em>${n(fa)}</em> Deal alerts`,`<em>${n(pa)}</em> Deal alerts`,true,false],
    [ft==null?'<em>Unlimited</em> Telegram alerts':`<em>${ft}</em> Telegram alerts a month`,pt==null?'<em>Unlimited</em> Telegram alerts':`<em>${pt}</em> Telegram alerts a month`,true,false],
    ['Cashback','<em>More</em> cashback',true,false],
    [null,'Full price history, EMI cost, report',true,false],
    [null,'Price drop protection, best combo',true,true],
    [null,'Pro-only deals, family sharing',true,true]
  ];
}
function ppmBenefits(){
  return [
    ['bell','Unlimited alerts','Track every product you want. Every drop reaches you on email and Telegram.'],
    ['coin','More cashback','More of the cashback on eligible orders than a Free account.'],
    ['shield','Price drop protection'+PPM_SOON,'We keep checking after you buy and alert you inside the return window.'],
    ['gift','Best combo, worked out'+PPM_SOON,'Gift card + bank card + coupon picked for the lowest final price.'],
    ['send','Pro-only deals'+PPM_SOON,'The strongest deals reach Pro members first on a private Telegram channel.']
  ];
}
function ppmIcon(name){
  const p={
    tick:'<path d="M5 12.5 10 17 19 7"/>',
    coin:'<circle cx="12" cy="12" r="8.5"/><path d="M9 9h6M9 12h6M10 9c3.5 0 3.5 4.5 0 4.5L14 17"/>',
    shield:'<path d="M12 3l7.5 3v5.5c0 4.6-3.2 8-7.5 9.5-4.3-1.5-7.5-4.9-7.5-9.5V6z"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/>',
    gift:'<rect x="3.5" y="8" width="17" height="12" rx="2"/><path d="M3.5 12h17M12 8v12M12 8c-2-4-6-3-5 0M12 8c2-4 6-3 5 0"/>',
    send:'<path d="M20.5 4.5 3.5 11l5.5 2 2 5.5 3-4 4 3z"/><path d="M9 13l6-4.5"/>',
    cart:'<path d="M4 7h3l2 9h9l2-6H8"/><circle cx="10" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/>',
    star:'<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.3l6-.7z"/>',
    ok:'<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/>',
    bell:'<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
    chart:'<path d="M4 19V5M4 19h16M8 15l3-4 3 2 4-6"/>',
    family:'<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.3"/><path d="M3 19c0-3.3 2.7-5 6-5s6 1.7 6 5M15.5 14c2.7 0 5 1.4 5 4"/>'
  }[name]||'';
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${name==='tick'?2.6:2}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
}
function ppmState(){
  const pro=ppProIsActive();
  const ap=!!(ppPlan&&ppPlan.autopay==='active'&&ppPlan.autopay_next);
  /* free month with AutoPay: it ends on the payment day (Pro itself stays on a little longer so a late debit never cuts it) */
  const end=ap&&ppPlan.trial?ppPlan.autopay_next:ppProMembership.expires_at;
  return {
    pro,
    /* Pro from a gift ("Diwali gift", Admin > Gift Pro offers): its name on the member page */
    gift:pro&&ppPlan&&ppPlan.gift?String(ppPlan.gift):'',
    offer:ppPlanOfferInfo().offer,
    trial:!!(ppPlan&&ppPlan.trial),
    /* the free month is still there (it comes with AutoPay): signed out (not known yet) or the plan says so */
    trialOpen:!pro&&ppPlanKit.trialShown(),
    /* AutoPay (15 Dec 2026): on = the next payment day is what the member sees (free month: the day it ends) */
    ap:ap?{next:ppPlan.autopay_next,when:ppFormatProDate(ppPlan.autopay_next),rs:ppPlanKit.rs(Number(ppPlan.autopay_amount)||0),every:ppPlanKit.offer(ppPlan.autopay_offer).dur}:null,
    apPaused:!!(ppPlan&&ppPlan.autopay==='paused'),
    until:ppFormatProDate(end),
    expires:end
  };
}
function ppmBtn(label,kind,action,off){
  return `<button type="button" class="ppm-btn ppm-btn-${kind} ppm-btn-full" data-ppm="${action}"${off?' disabled':''}>${escapeHTML(label)}</button>`;
}
let ppmDur=null;   /* the offer picked in the 3 months / 12 months switch (default: the best value one) */
function ppmDurInfo(){
  const K=ppPlanKit,L=K.offers(),best=K.best();
  const o=L.find(x=>x.code===ppmDur)||best;
  return {o,L,best};
}
function ppmProPrice(s){
  const {o}=ppmDurInfo(),K=ppPlanKit;
  /* big number = the month price ("Rs 17 / month"); the real one-time price stays right under it */
  return {p:o.perMonth,d:'/ month',m:s.trialOpen?`First ${K.trialDays()} days free with AutoPay`:`${o.rs} for ${o.dur}`,
    n:s.trialOpen?`Then ${o.rs} every ${o.dur} · switch it off any time`:K.autopayOn()?`Pay once, or AutoPay every ${o.dur}`:`One payment for ${o.dur}`,buy:`Get Pro · ${o.rs} / ${o.dur}`,code:o.code};
}
function ppmPlans(s){
  const {o,L,best}=ppmDurInfo(),P=ppmProPrice(s),R=ppmCmpRows();
  const tick=ppmIcon('tick');
  const sw=L.length>1?`<div class="ppm-sw" role="group" aria-label="Pro length">${L.map(x=>`<button type="button" data-ppm-dur="${x.code}" class="${x.code===o.code?'on':''}" aria-pressed="${x.code===o.code}">${escapeHTML(x.dur)}${x.code===best.code&&ppPlanKit.save()>0?`<small>SAVE ${ppPlanKit.save()}%</small>`:''}</button>`).join('')}</div>`:'';
  const freeRows=R.map(r=>r[0]==null?`<li class="is-no"><span class="ppm-ci">–</span><span>${r[1]}</span></li>`:`<li><span class="ppm-ci">${tick}</span><span>${r[0]}</span></li>`).join('');
  const proRows=R.map(r=>`<li class="${r[2]?'is-up':''}"><span class="ppm-ci">${tick}</span><span>${r[1]}${r[3]?PPM_SOON:''}</span></li>`).join('');
  const proBtn=s.trialOpen?ppmBtn(`Start my free month`,'green','trial')
    :`<button type="button" class="ppm-btn ppm-btn-green ppm-btn-full" data-ppm="${P.code}" data-ppm-buy>${escapeHTML(P.buy)}</button>`;
  return `<div class="ppm-cmpw">${sw}
   <div class="ppm-cmp">
    <article class="ppm-cf">
      <h3>Free</h3><p class="ppm-cs">Find the right price before you buy.</p>
      <div class="ppm-cp"><b>${ppPlanKit.rs(0)}</b><span>forever</span><small>No card needed</small></div>
      ${ppmBtn('Continue with Free','line','free',false)}<p class="ppm-cn">${s.pro?'':'Your plan now'}</p>
      <ul class="ppm-cr">${freeRows}</ul>
    </article>
    <article class="ppm-cpro">${s.trialOpen?'<span class="ppm-ribbon is-green">FIRST MONTH FREE</span>':''}
      <h3><span class="ppm-cst" aria-hidden="true">\u2605</span>Pro</h3><p class="ppm-cs">PricePulse watches prices and gets you more back.</p>
      <div class="ppm-cp"><b data-ppm-p>${P.p}</b><span data-ppm-d>${P.d}</span><small data-ppm-m>${escapeHTML(P.m)}</small></div>
      ${proBtn}<p class="ppm-cn" data-ppm-n>${escapeHTML(P.n)}</p>
      <ul class="ppm-cr">${proRows}</ul>
    </article>
   </div>
   <p class="ppm-leg"><i></i>Green = what Pro adds on top of Free</p>
  </div>`;
}
/* the 3 months / 12 months switch: only the Pro price block and button change, the page is not drawn again */
function ppmSetDur(code){
  ppmDur=code;const v=ppProPageView;if(!v)return;
  const P=ppmProPrice(ppmState());
  v.querySelectorAll('[data-ppm-dur]').forEach(b=>{const on=b.dataset.ppmDur===code;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);});
  const t=(sel,txt)=>{const e=v.querySelector(sel);if(e)e.textContent=txt;};
  t('[data-ppm-p]',P.p);t('[data-ppm-d]',P.d);t('[data-ppm-m]',P.m);t('[data-ppm-n]',P.n);
  const b=v.querySelector('[data-ppm-buy]');if(b){b.textContent=P.buy;b.dataset.ppm=P.code;}
}
/* Free month strip (only while the free month is still open for this person) */
function ppmTrialStrip(s){
  if(!s.trialOpen)return '';
  const d=ppPlanKit.trialDays();
  return `<div class="ppm-combo"><div class="ppm-combo-l"><span class="ppm-ic is-g">${ppmIcon('star')}</span><div><h4>Your first month of Pro is free</h4><p>Switch AutoPay on and get ${d} days of everything Pro, free. Nothing is taken today, and you can switch AutoPay off any time.</p></div></div>
    <button type="button" class="ppm-btn ppm-btn-green" data-ppm="trial">Start my free month</button></div>`;
}
function ppmCell(v){
  if(v==='yes')return `<span class="ppm-ck ppm-g">${ppmIcon('tick')}</span>`;
  if(v==='no')return '<span class="ppm-no">—</span>';
  if(v==='More')return '<b class="ppm-g">More</b>';
  if(v==='soon')return `<span class="ppm-ck ppm-g">${ppmIcon('tick')}</span><span class="ppm-soon">SOON</span>`;
  return /^(Unlimited|\d+)$/.test(v)?`<b>${v}</b>`:escapeHTML(v);
}
function ppmTable(s){
  const me=s&&s.pro,you='<span class="ppm-youtag">YOU</span>';
  return `<div class="ppm-tbl"><table>
        <tr><th></th><th>Free${me?'':you}</th><th class="ppm-prc">Pro${me?you:''}</th></tr>
        ${ppmRows().map(r=>`<tr><td>${escapeHTML(r[0])}</td><td>${ppmCell(r[1])}</td><td class="ppm-prc">${ppmCell(r[2])}</td></tr>`).join('')}
      </table></div>`;
}

/* ===== MEMBER VIEW (12 Dec 2026): what a Pro member sees instead of the plans page. =====
   Same look and same words as the plans page: the benefit names come from ppmBenefits / plan data, the table is ppmTable.
   Only new things: the membership card, the member's own numbers, and a status on each benefit.
   PPM_LIVE = benefits that really work today. Everything else shows "SOON": move a key here when that feature is built. */
const PPM_LIVE=new Set(['alerts','telegram','history','cashback']);
let ppmMe={uid:null,at:0,loading:false,report:null,card:null},ppmCounted=false;
function ppmLoadMe(){
  if(typeof supabaseClient==='undefined'||!supabaseClient||!currentUser||ppmMe.loading)return;
  if(ppmMe.uid===currentUser.id&&Date.now()-ppmMe.at<300000)return;
  ppmMe.loading=true;const uid=currentUser.id;
  const get=(fn,arg)=>supabaseClient.rpc(fn,arg).then(r=>r.error?null:r.data,()=>null);
  Promise.all([get('pp_my_report',{p_kind:'month'}),get('pp_get_my_member_card')]).then(([rep,card])=>{
    const had=JSON.stringify([ppmMe.report&&ppmMe.report.found,ppmMe.card]);
    ppmMe={uid,at:Date.now(),loading:false,report:rep,card:card&&card.ok?card:null};
    if(had!==JSON.stringify([rep&&rep.found,ppmMe.card])&&document.body.classList.contains('pp-pro-page-open')&&ppProPageView&&ppProPageView.querySelector('.ppm-me')){const y=window.scrollY;ppRenderPremiumProPage();if(y>0)requestAnimationFrame(()=>window.scrollTo({top:y}));}
  });
}
function ppmMine(){
  const K=ppPlanKit,B=ppmBenefits(),n=ppActiveDealAlertCount();
  const T=[
    ['alerts','bell','Unlimited Deal Alerts',`${n} active`,'We watch every product you track.','#/alerts','Open alerts'],
    ['telegram','send',K.telegram('pro')==null?'Unlimited Telegram alerts':'Telegram alerts','On','Every price drop reaches you in seconds.','#/alerts','Telegram settings'],
    ['history','chart','Full price history, EMI real cost, monthly report','On','See the whole picture before you buy.','#/alerts','See your report'],
    ['cashback','coin',B[1][1],'On',B[1][2],'',''],
    ['protect','shield',B[2][1],'On',B[2][2],'',''],
    ['combo','gift',B[3][1],'On',B[3][2],'',''],
    ['prodeals','send',B[4][1],'On',B[4][2],'',''],
    ['family','family','Share Pro with your family','On','Add your family to your Pro.','','']
  ];
  return T.map(t=>{
    const live=PPM_LIVE.has(t[0]),st=live?'ACTIVE':'SOON';
    const link=live&&t[5]?`<a class="ppm-go ppm-g" href="${t[5]}">${t[6]} →</a>`:'';
    return `<div><span class="ppm-st ${live?'':'is-soon'}">${st}</span><span class="ppm-ic is-g">${ppmIcon(t[1])}</span><h4>${escapeHTML(t[2].replace(PPM_SOON,''))}</h4>${live?`<div class="ppm-v">${escapeHTML(t[3])}</div>`:''}<p>${escapeHTML(t[4])}</p>${link}</div>`;
  }).join('');
}
function ppMemberPageHTML(s){
  const K=ppPlanKit,best=K.best(),L=K.offers(),short=L[0]||best;
  const p=(typeof currentProfile!=='undefined'&&currentProfile)||{},full=String(p.full_name||'').trim(),first=full.split(/\s+/)[0]||'';
  const ms=s.expires?new Date(s.expires).getTime():NaN,left=Number.isFinite(ms)?Math.max(0,Math.ceil((ms-Date.now())/864e5)):null;
  const span=s.trial?Math.max(K.trialDays()||30,left||0):365;
  const pct=left==null?100:Math.max(4,Math.min(100,Math.round(left/span*100)));
  const me=ppmMe.uid===(typeof currentUser!=='undefined'&&currentUser?currentUser.id:0)?ppmMe:{};
  const card=me.card||null,found=Math.round(Number(me.report&&me.report.found)||0);
  const price=Number(best.price)||0,times=price>0&&!s.trial?Math.floor(found/price):0;
  const since=card&&card.since?new Date(card.since).toLocaleDateString('en-IN',{month:'short',year:'numeric'}).toUpperCase():'';
  /* 12 Dec 2026 (owner): the free month = "PRO GUEST", no member number, no Founding badge; number + badge come with the first payment */
  const no=!s.trial&&card&&card.no?`PP · ${String(card.no).padStart(4,'0')}`:'';
  const buy=(s.trial&&!s.ap)||s.offer==='renew';   /* AutoPay on = nothing to buy: it renews by itself */
  const more0=s.offer==='renew'&&K.apKind()==='bonus'&&K.bonus()>0?` Renew with AutoPay and get ${K.bonus()} extra month${K.bonus()===1?'':'s'} free.`:'';
  /* one line about AutoPay for a paying member (also shown under the "found for you" number) */
  const apLine=s.trial?(found>0&&s.ap?` AutoPay takes ${s.ap.rs} on ${escapeHTML(s.ap.when)}, then every ${s.ap.every}. Switch it off any time in My Account.`:''):s.ap?` AutoPay renews your Pro on ${escapeHTML(s.ap.when)} (${s.ap.rs}).`:s.apPaused?' AutoPay is paused in your UPI app: your Pro will not renew by itself.':more0;
  /* free month: the month price leads ("Keep Pro · Rs 17 a month (12 months)", owner 12 Dec 2026); renew keeps the full price */
  const cta=buy?`<button type="button" class="ppm-btn ppm-btn-gold" data-ppm="${best.code}">${s.trial?`Keep Pro · ${best.perMonth} a month (${best.dur})`:`Renew Pro · ${best.rs} / ${best.dur}`}</button>`:'';
  return `<section id="ppProPage" class="ppm" aria-label="Your PricePulse membership">
  <div class="ppm-wrap">
    <div class="ppm-hero ppm-me">
      <div>
        <div class="ppm-kick">${s.gift?`YOUR ${escapeHTML(s.gift.toUpperCase())} · PRO ACTIVE`:s.trial?'YOUR FREE MONTH OF PRO · ACTIVE':'YOUR MEMBERSHIP · ACTIVE'}</div>
        <h1>${first?`Welcome back, ${escapeHTML(first)}.<br>`:''}You're <em>Pro</em></h1>
        ${found>0?`<div class="ppm-found"><b>₹<span data-ppm-count="${found}">${found.toLocaleString('en-IN')}</span></b><span>lower prices found for you this month</span></div>`:`<p>${s.trial?`Everything Pro is on for you${left!=null?` for ${left} more day${left===1?'':'s'}`:''}. ${s.ap?`AutoPay takes ${s.ap.rs} on ${escapeHTML(s.ap.when)}, then every ${s.ap.every}. Switch it off any time in My Account.`:`Keep it for ${K.hook()}, or ${K.low()} a month yearly.`}`:`Every Pro benefit is working for you.${apLine}`}</p>`}${found>0&&apLine?`<p>${apLine.trim()}</p>`:''}
        ${times>=1?`<div class="ppm-paid">${ppmIcon('ok')}<span>Your membership has paid for itself${times>=2?` <b>${times}x</b>`:''}</span></div>`:''}
        <div class="ppm-cta">${cta}<button type="button" class="ppm-btn ppm-btn-ghost" data-ppm="compare">Compare all features</button></div>
        ${buy&&L.length>1?`<button type="button" class="ppm-alt is-dark" data-ppm="${short.code}">${s.trial?`or ${short.rs} for ${short.dur}`:`Or ${short.dur} for ${short.rs}`}</button>`:''}
      </div>
      <div class="ppm-cardw"><div class="ppm-card"><i class="ppm-gl" aria-hidden="true"></i><i class="ppm-sh" aria-hidden="true"></i>
        <div class="ppm-c1"><span class="ppm-cbr"><img src="logo-icon.png?v=22" alt=""><span>Price<em>Pulse</em> <b>Pro</b></span></span><span class="ppm-tier">${s.trial?'PRO GUEST':card&&card.founding?'★ FOUNDING MEMBER':'★ PRO MEMBER'}</span></div>
        <div class="ppm-c2"><span class="ppm-chipm" aria-hidden="true"></span>${no?`<span class="ppm-cno">${no}</span>`:s.trial?`<span class="ppm-cno">${s.gift?escapeHTML(s.gift.toUpperCase()):'FREE MONTH'}</span>`:''}</div>
        <div class="ppm-nm"><small>${s.trial?(s.gift?`PRO GUEST · ${escapeHTML(s.gift.toUpperCase())}`:'PRO GUEST · FREE MONTH'):since?`MEMBER SINCE ${since}`:'MEMBER'}</small><b>${escapeHTML(full.toUpperCase()||'PRICEPULSE MEMBER')}</b></div>
        <div class="ppm-tl"><small>${s.trial?'FREE TILL':'VALID TILL'}${left!=null?` · ${left} DAY${left===1?'':'S'} LEFT`:''}</small><b>${escapeHTML(s.until||'Active')}</b><div class="ppm-bar"><u style="width:${pct}%"></u></div></div>
      </div></div>
    </div>

    <section class="ppm-sec">
      <h2>What you get</h2><p class="ppm-sub">Everything in your Pro membership, live from your account.</p>
      <div class="ppm-ben ppm-mine-grid">${ppmMine()}</div>
    </section>

    <section class="ppm-sec" id="ppmCompare">
      <h2>Compare all features</h2>
      ${ppmTable(s)}
      <p class="ppm-foot">Cashback is not available on Amazon orders · Cashback and rewards follow each store's confirmation and return rules</p>
    </section>
  </div></section>`;
}
/* after the member page is drawn: card tilt (mouse only), number counts up once per visit */
function ppmMemberAfter(){
  const v=ppProPageView;if(!v||!v.querySelector('.ppm-me'))return;
  /* member pass with no name / a name too long for it: ask once a visit to fix it in the profile (then back here) */
  let asked=false;try{asked=!!sessionStorage.getItem('ppNameAsked');}catch(_){}
  if(!asked&&typeof window.ppNameIssue==='function'&&window.ppNameIssue(currentProfile?.full_name))setTimeout(()=>{if(ppProPageView&&ppProPageView.querySelector('.ppm-me')&&!document.querySelector('.ppw-veil')&&document.getElementById('modal')?.hidden)window.ppNameFixPrompt({type:'pro-open'});},700);
  const calm=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const w=v.querySelector('.ppm-cardw'),c=v.querySelector('.ppm-card');
  if(w&&c&&!calm&&window.matchMedia('(hover:hover)').matches){
    w.addEventListener('mousemove',e=>{const r=c.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;c.style.transform=`rotateY(${(x-.5)*10}deg) rotateX(${(.5-y)*8}deg)`;c.style.setProperty('--mx',x*100+'%');c.style.setProperty('--my',y*100+'%');});
    w.addEventListener('mouseleave',()=>{c.style.transform='';});
  }
  const el=v.querySelector('[data-ppm-count]');
  if(el&&!calm&&!ppmCounted){ppmCounted=true;const n=Number(el.dataset.ppmCount)||0,t0=performance.now();
    (function f(t){const k=Math.min(1,(t-t0)/900);el.textContent=Math.round(n*(1-Math.pow(1-k,3))).toLocaleString('en-IN');if(k<1)requestAnimationFrame(f);})(t0);}
  if(ppmCounted||calm)v.querySelector('.ppm-sh')?.remove();
  if(el)ppmCounted=true;
}
function ppProPageHTML(){
  const s=ppmState(),K=ppPlanKit;
  if(s.pro){ppmLoadMe();return ppMemberPageHTML(s);}   /* Pro members get their own page; Free keeps the plans page */
  const egFree=Math.round(100*K.cashback('free')),egPro=Math.round(100*K.cashback('pro')),best=K.best(),d=K.trialShown()?K.trialDays():0;
  return `<section id="ppProPage" class="ppm" aria-label="PricePulse membership">
  <div class="ppm-wrap">
    <div class="ppm-hero">
      <div>
        <div class="ppm-kick">PRICEPULSE PRO</div>
        <h1>Pay less. <em>Get more back.</em></h1>
        <p>Comparing prices is free, always. Pro watches prices for you and returns more money on what you buy.</p>
        <div class="ppm-cta">${s.trialOpen?'<button type="button" class="ppm-btn ppm-btn-gold" data-ppm="trial">Start my free month</button>':`<button type="button" class="ppm-btn ppm-btn-gold" data-ppm="${best.code}">Get Pro · ${K.low()}/month</button>`}<button type="button" class="ppm-btn ppm-btn-ghost" data-ppm="compare">Compare all features</button></div>
      </div>
      <div class="ppm-pass">
        <div class="ppm-pass-row"><span class="ppm-tag">${d>0?'FIRST MONTH FREE':'PRICEPULSE PRO'}</span><span class="ppm-pill">${K.hook()}</span></div>
        <h3>${d>0?`${d} days of Pro, on us`:'Everything Pro, one price'}</h3>
        <p>${d>0?`Free for ${d} days with AutoPay. Nothing is taken today, and you can switch it off any time.`:'Unlimited alerts, more cashback and every Pro tool.'}</p>
        <ol>${d>0?`<li><b>1</b>Sign in to PricePulse</li><li><b>2</b>Switch AutoPay on: nothing is taken today</li><li><b>3</b>Pro is on for ${d} days, then ${K.hook()}</li>`:`<li><b>1</b>Unlimited Deal Alerts</li><li><b>2</b>More cashback</li><li><b>3</b>Every Pro tool</li>`}</ol>
      </div>
    </div>

    <section class="ppm-sec ppm-sec-plans" id="ppmPlans">
      <h2>Choose your plan</h2><p class="ppm-sub">Start free. Get Pro when you want PricePulse to do more for you.</p>
      ${ppmPlans(s)}${ppmTrialStrip(s)}
    </section>

    <section class="ppm-sec">
      <h2>What Pro does for you</h2><p class="ppm-sub">Five ways Pro puts money back in your pocket.</p>
      <div class="ppm-ben">${ppmBenefits().map(b=>`<div><span class="ppm-ic is-g">${ppmIcon(b[0])}</span><h4>${b[1]}</h4><p>${b[2]}</p></div>`).join('')}</div>
    </section>

    <section class="ppm-sec">
      <h2>How it shows up while you shop</h2><p class="ppm-sub">Small moments across the site and the extension. Amounts below are examples.</p>
      <div class="ppm-mom">
        <div class="ppm-mo"><div class="ppm-cap">FREE MONTH · WHEN IT STARTS</div>
          <div class="ppm-lock"><h5>Your free month of Pro has started</h5><div class="ppm-t">${d||30} days</div><p>Unlimited alerts and more cashback, free with AutoPay.</p>
            <div class="ppm-earn">It starts with your first price alert or compare.</div></div></div>
        <div class="ppm-mo"><div class="ppm-cap">CASHBACK · ON A STORE ROW</div>
          <div class="ppm-chip"><span class="ppm-g">${ppmIcon('ok')}</span>You get ${K.rs(egFree)} cashback</div>
          <div class="ppm-chip2"><span>With Pro you get <b>${K.rs(egPro)}</b></span><b>Get Pro ›</b></div>
          <p class="ppm-eg">Real cashback depends on the store and the order.</p></div>
        <div class="ppm-mo"><div class="ppm-cap">UPGRADE · WHEN A LIMIT IS REACHED</div>
          <div class="ppm-pop"><h5>You have used all ${K.alertsTxt('free')} Deal Alerts</h5><p>Pro tracks as many products as you want and sends every drop to Telegram.</p>
            <span class="ppm-btn ppm-btn-green ppm-btn-full">Get Pro · ${best.rs} / ${best.dur}</span></div></div>
      </div>
    </section>

    <section class="ppm-sec" id="ppmCompare">
      <h2>Compare all features</h2>
      ${ppmTable(s)}
      <p class="ppm-foot">Cashback is not available on Amazon orders · Cashback and rewards follow each store's confirmation and return rules</p>
    </section>
  </div></section>`;
}
function ppmScrollTo(sel){
  const box=ppProPageView?.querySelector(sel);if(!box)return;
  const head=document.querySelector('.site-header');
  const y=Math.max(0,window.scrollY+box.getBoundingClientRect().top-(head?head.getBoundingClientRect().height:0)-14);
  window.scrollTo({top:y,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
}
function ppBindPremiumProPage(){
  if(!ppProPageView)return;
  ppProPageView.addEventListener('click',e=>{
    const dur=e.target.closest('[data-ppm-dur]');if(dur){ppmSetDur(dur.dataset.ppmDur);return;}
    const btn=e.target.closest('[data-ppm]');if(!btn||btn.disabled)return;
    const a=btn.dataset.ppm;
    if(a==='trial'){   /* "Start my free month": the free month comes with AutoPay = the checkout, AutoPay picked. Signed out = sign in first */
      window.ppCheckoutHow='auto';
      if(typeof currentUser==='undefined'||!currentUser){if(typeof askSignIn==='function')askSignIn('pro-checkout',{plan:ppmDurInfo().o.code});return;}
      ppOpenCheckout(ppmDurInfo().o.code);return;
    }
    if(a==='plans'){ppmScrollTo('#ppmPlans');return;}
    if(a==='compare'){ppmScrollTo('#ppmCompare');return;}
    if(a==='free'){ppClosePremiumProPage();window.scrollTo({top:0});return;}
    if(a==='members'){ppClosePremiumProPage();void ppOpenMemberDeals();return;}
    if(a==='none')return;
    ppOpenCheckout(a);
  });
}
function ppRenderPremiumProPage(){
  closeModal();closeAccountPopover();
  if(typeof ppCloseMemberDeals==='function')ppCloseMemberDeals();
  /* drawing again must not count as leaving the page (the close function also clears the #/pro address) */
  ppProPageView?.remove();ppProPageView=null;
  const holder=document.createElement('div');holder.innerHTML=ppProPageHTML();ppProPageView=holder.firstElementChild;
  document.querySelector('main')?.prepend(ppProPageView);
  document.body.classList.add('pp-pro-page-open');
  window.scrollTo({top:0});ppBindPremiumProPage();ppmMemberAfter();
}
window.renderProPanel=ppRenderPremiumProPage;
/* The account changed (sign in, free month, payment, Admin gives a plan: 'pp-account', see ppAccountChanged in script.js) or the plan data changed
   (fresh setting loaded or Admin changed it: 'pp-plans'): the open page is drawn again at the same scroll position. */
['pp-account','pp-plans'].forEach(ev=>window.addEventListener(ev,()=>{
  if(ev==='pp-account'){try{if(ppProIsActive())ppmLoadMe();}catch(_){}}
  if(document.body.classList.contains('pp-pro-page-open')&&ppProPageView){const y=window.scrollY;ppRenderPremiumProPage();if(y>0)requestAnimationFrame(()=>window.scrollTo({top:y}));}
}));
document.addEventListener('click',e=>{if(!document.body.classList.contains('pp-pro-page-open'))return;if(e.target.closest('.category-nav button,.brand,[data-scroll],#footerCategoriesLink,[data-account-action="signout"],.footer .info-link,a.ppm-go'))ppClosePremiumProPage();},true);
document.querySelector('#siteSearch')?.addEventListener('submit',ppClosePremiumProPage,true);
document.querySelector('#searchInput')?.addEventListener('input',ppClosePremiumProPage,true);

/* 12 Dec 2026 (owner): "Welcome to Pro" card over the page, shown ONCE per account:
   'paid'  = first payment (member pass with number + Founding badge), receipt line
   'trial' = the free month starts (PRO GUEST, no number), shows the month price to keep Pro
   Returns false when it was shown before (the caller then shows a toast). */
function ppProWelcome(kind,g){
  const uid=(typeof currentUser!=='undefined'&&currentUser)?currentUser.id:'';
  if(!uid||document.querySelector('.ppw-veil'))return false;
  if(kind==='gift')return ppGiftWelcome(g||{});
  const key=`ppWelcome:${kind}:${uid}`;
  try{if(localStorage.getItem(key))return false;localStorage.setItem(key,'1');}catch(_){}
  const draw=(card)=>{
    const K=ppPlanKit,s=ppmState(),paid=kind==='paid';
    const p=(typeof currentProfile!=='undefined'&&currentProfile)||{},full=String(p.full_name||'').trim(),first=full.split(/\s+/)[0]||'';
    const lim=Number((typeof ppPlanCfg!=='undefined'&&ppPlanCfg&&ppPlanCfg.founding_limit)||1000);
    const no=paid&&card&&card.no?`PP · ${String(card.no).padStart(4,'0')}`:'';
    const badge=paid?(card&&card.founding?'★ FOUNDING MEMBER':'★ PRO MEMBER'):'PRO GUEST';
    const line=paid?(card&&card.no?(card.founding?`You are <b>Founding Member #${Number(card.no)}</b>. Only the first ${lim.toLocaleString('en-IN')} get this badge.`:`You are <b>Pro Member #${Number(card.no)}</b>.`):'')
      :s.ap?`Nothing is taken till <b>${escapeHTML(s.ap.when)}</b>. Then ${s.ap.rs} every ${s.ap.every}. Switch AutoPay off any time in My Account.`
      :`Keep Pro after your free month for <b>${escapeHTML(K.low())} a month</b>.`;
    const v=document.createElement('div');v.className='ppw-veil';
    v.innerHTML=`<section class="ppw" role="dialog" aria-modal="true" aria-labelledby="ppwT"><button type="button" class="ppw-x" aria-label="Close">×</button>
      <div class="ppw-kick">${paid?'★ PAYMENT RECEIVED':'★ YOUR FREE MONTH HAS STARTED'}</div>
      <h2 id="ppwT">Welcome to <em>Pro</em>${first?`, ${escapeHTML(first)}`:''}</h2>
      <p class="ppw-sub">${paid?'Your membership is active. Here is your member pass.':`Everything Pro is on for ${K.trialDays()||30} days.`}</p>
      <div class="ppw-card"><div class="ppw-ct"><span class="ppw-br"><img src="logo-icon.png?v=22" alt=""><span>Price<em>Pulse</em> <b>Pro</b></span></span><span class="ppw-bd">${badge}</span></div>
        <div class="ppw-mid"><span class="ppw-chip" aria-hidden="true"></span>${no?`<span class="ppw-no">${no}</span>`:paid?'':'<span class="ppw-no">FREE MONTH</span>'}</div>
        <div class="ppw-ft"><span><small>${paid?'MEMBER':'PRO GUEST'}</small><b>${escapeHTML(full.toUpperCase()||'PRICEPULSE MEMBER')}</b></span><span><small>${paid?'VALID TILL':'FREE TILL'}</small><b>${escapeHTML(String(s.until||'').toUpperCase())}</b></span></div></div>
      ${line?`<p class="ppw-fd">${line}</p>`:''}
      <div class="ppw-un"><h4>UNLOCKED FOR YOU</h4><ul>
        <li><span class="ppw-ck" aria-hidden="true">✓</span>Unlimited Deal alerts, on email and Telegram</li>
        <li><span class="ppw-ck" aria-hidden="true">✓</span>More cashback on eligible orders</li>
        <li><span class="ppw-ck" aria-hidden="true">✓</span>Full price history, EMI cost and your monthly report</li></ul></div>
      <div class="ppw-btns">${paid?'<button type="button" class="ppw-b ppw-b1" data-ppw="alerts">Set my first alert</button><button type="button" class="ppw-b ppw-b2" data-ppw="close">See my membership</button>'
        :'<button type="button" class="ppw-b ppw-b1" data-ppw="close">Continue</button><button type="button" class="ppw-b ppw-b2" data-ppw="pro">See what\'s included</button>'}</div>
      ${paid?'<p class="ppw-fine">A receipt is on its way to your email.</p>':''}
    </section>`;
    const w=v.querySelector('.ppw');
    if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches){const c=['var(--ppc-green)','var(--ppc-gold)','var(--ppc-white)'];for(let i=0;i<26;i++){const d=document.createElement('i');d.className='ppw-dot';d.style.left=(Math.random()*100)+'%';d.style.background=c[i%3];d.style.animationDelay=(Math.random()*.6+.3)+'s';w.appendChild(d);}}
    const close=()=>{v.remove();document.removeEventListener('keydown',esc);};
    const esc=e=>{if(e.key==='Escape')close();};
    v.addEventListener('click',e=>{
      const b=e.target.closest('[data-ppw]');
      if(e.target===v||e.target.closest('.ppw-x')){close();return;}
      if(!b)return;close();
      if(b.dataset.ppw==='alerts')window.ppGoPage('alerts');
      else if(b.dataset.ppw==='pro')window.ppGoPage('pro');
    });
    document.addEventListener('keydown',esc);
    document.body.appendChild(v);
    v.querySelector('.ppw-b1')?.focus({preventScroll:true});
  };
  if(kind==='paid'&&typeof supabaseClient!=='undefined'&&supabaseClient)supabaseClient.rpc('pp_get_my_member_card').then(r=>draw(r&&!r.error&&r.data&&r.data.ok?r.data:null),()=>draw(null));
  else draw(null);
  return true;
}
window.ppProWelcome=ppProWelcome;

/* GIFT OF PRO (15 Dec 2026, owner): Admin > Gift Pro offers makes a named gift ("Diwali gift", N days) for everyone / one account / the list.
   A signed-in person who can claim it sees this popup once per visit ("Later" = again on the next visit, till the last day to claim).
   Claim = Pro for the days (already Pro: the days are added), then the welcome card with the gift's name; a mail goes from the server. */
const ppGiftUnlocked=`<div class="ppw-un"><h4>UNLOCKED FOR YOU</h4><ul>
  <li><span class="ppw-ck" aria-hidden="true">✓</span>Unlimited Deal alerts, on email and Telegram</li>
  <li><span class="ppw-ck" aria-hidden="true">✓</span>More cashback on eligible orders</li>
  <li><span class="ppw-ck" aria-hidden="true">✓</span>Full price history, EMI cost and your monthly report</li></ul></div>`;
function ppGiftVeil(html,onBtn){
  const v=document.createElement('div');v.className='ppw-veil';
  v.innerHTML=`<section class="ppw" role="dialog" aria-modal="true" aria-labelledby="ppwT"><button type="button" class="ppw-x" aria-label="Close">×</button>${html}</section>`;
  const close=()=>{v.remove();document.removeEventListener('keydown',esc);};
  const esc=e=>{if(e.key==='Escape'){close();onBtn&&onBtn('later',close);}};
  v.addEventListener('click',e=>{
    if(e.target===v||e.target.closest('.ppw-x')){close();onBtn&&onBtn('later',close);return;}
    const b=e.target.closest('[data-ppw]');if(!b||b.disabled)return;
    if(onBtn)onBtn(b.dataset.ppw,close,b);else close();
  });
  document.addEventListener('keydown',esc);
  document.body.appendChild(v);
  v.querySelector('.ppw-b1')?.focus({preventScroll:true});
  return v;
}
function ppGiftDots(v){
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const w=v.querySelector('.ppw'),c=['var(--ppc-green)','var(--ppc-gold)','var(--ppc-white)'];
  for(let i=0;i<26;i++){const d=document.createElement('i');d.className='ppw-dot';d.style.left=(Math.random()*100)+'%';d.style.background=c[i%3];d.style.animationDelay=(Math.random()*.6+.3)+'s';w.appendChild(d);}
}
let ppGiftBusy=false,ppGiftAt=0;
/* not over the checkout or the page a payment comes back to (its own welcome card shows there) */
function ppGiftQuiet(){return /^#\/pro\/(checkout|paid)/.test(location.hash||'');}
async function ppGiftCheck(){
  if(ppGiftBusy||!window.__ppAuthResolved||typeof supabaseClient==='undefined'||!supabaseClient||typeof currentUser==='undefined'||!currentUser)return;
  if(ppGiftQuiet()||document.querySelector('.ppw-veil'))return;
  const uid=currentUser.id;
  ppGiftBusy=true;ppGiftAt=Date.now();
  let g=null;
  try{const r=await supabaseClient.rpc('pp_my_gift');g=r&&!r.error?r.data:null;}catch(_){}
  ppGiftBusy=false;
  if(!g||!g.id||!currentUser||currentUser.id!==uid||ppGiftQuiet()||document.querySelector('.ppw-veil'))return;
  const later=`ppGiftLater:${g.id}:${uid}`;
  try{if(sessionStorage.getItem(later))return;}catch(_){}
  const pro=g.pro===true,member=g.member===true&&!!g.until,name=String(g.name||'Gift'),days=Number(g.days)||0;
  /* a paid member: the day Pro runs till now -> the day after the gift */
  const d0=member?new Date(g.until):null,d1=member?new Date(d0.getTime()+days*864e5):null;
  const first=String((typeof currentProfile!=='undefined'&&currentProfile&&currentProfile.full_name)||'').trim().split(/\s+/)[0]||'';
  const by=ppFormatProDate(g.claim_until);
  /* PAID MEMBER (owner 15 Dec 2026): his own popup = an upgrade of his membership ("+30 days", old date -> new date), not the Free one */
  const html=member?`<div class="ppw-kick">★ A THANK-YOU FOR OUR MEMBER${first?', '+escapeHTML(first.toUpperCase()):''}</div>
    <h2 id="ppwT">Your <em>${escapeHTML(name)}</em>: +${days} days of Pro</h2>
    <p class="ppw-sub">Added after your current Pro. <b>Nothing to pay.</b></p>
    <div class="ppw-dates"><div><small>VALID TILL NOW</small><b>${escapeHTML(ppFormatProDate(d0))}</b></div><span aria-hidden="true">→</span><div class="is-new"><small>WITH YOUR GIFT</small><b>${escapeHTML(ppFormatProDate(d1))}</b></div></div>
    <div class="ppw-btns"><button type="button" class="ppw-b ppw-b1" data-ppw="claim">Claim my gift</button><button type="button" class="ppw-b ppw-b2" data-ppw="later">Later</button></div>
    ${by?`<p class="ppw-fine">Claim it by ${escapeHTML(by)}.</p>`:''}`
  :`<div class="ppw-kick">★ A GIFT FOR YOU${first?', '+escapeHTML(first.toUpperCase()):''}</div>
    <h2 id="ppwT">Your <em>${escapeHTML(name)}</em></h2>
    <p class="ppw-sub">${pro?`<b>${days} more days</b> of PricePulse Pro, added to your membership.`:`<b>${days} days</b> of PricePulse Pro, free. No card, nothing to pay.`}</p>
    <div class="ppw-gift" aria-hidden="true"><span>${days}</span><small>DAYS OF PRO</small></div>
    ${ppGiftUnlocked}
    <div class="ppw-btns"><button type="button" class="ppw-b ppw-b1" data-ppw="claim">Claim my gift</button><button type="button" class="ppw-b ppw-b2" data-ppw="later">Later</button></div>
    ${by?`<p class="ppw-fine">Claim it by ${escapeHTML(by)}.</p>`:''}`;
  const v=ppGiftVeil(html,
  async(a,close,b)=>{
    if(a==='later'){try{sessionStorage.setItem(later,'1');}catch(_){}close();return;}
    if(a!=='claim')return;
    b.disabled=true;b.textContent='Claiming…';
    let r=null;
    try{const q=await supabaseClient.rpc('pp_claim_gift',{p_id:Number(g.id)});r=q&&!q.error?q.data:null;}catch(_){}
    close();
    if(!r||!r.ok){showToast(r&&r.why==='gone'?'This gift has ended.':'Could not claim the gift. Please try again.');return;}
    try{await ppLoadProMembership();}catch(_){}
    try{if(typeof ppAccountChanged==='function')ppAccountChanged();}catch(_){}
    ppGiftWelcome(r);
  });
  ppGiftDots(v);
}
function ppGiftWelcome(r){
  const uid=(typeof currentUser!=='undefined'&&currentUser)?currentUser.id:'';
  if(!uid)return false;
  const name=String(r.name||'Gift'),days=Number(r.days)||0,was=r.was_pro===true,member=r.member===true;
  const from=r.from?ppFormatProDate(r.from):'';
  const p=(typeof currentProfile!=='undefined'&&currentProfile)||{},full=String(p.full_name||'').trim(),first=full.split(/\s+/)[0]||'';
  const till=ppFormatProDate(r.until);
  const draw=card=>{
    const no=card&&card.no?`PP · ${String(card.no).padStart(4,'0')}`:'';
    const badge=no?(card.founding?'★ FOUNDING MEMBER':'★ PRO MEMBER'):'PRO GUEST';
    const K=ppPlanKit;
    const line=was?'':K.autopayOn()&&K.apKind()==='trial'?`Keep Pro after it: switch AutoPay on and your first month is free too.`:`Keep Pro after it for <b>${escapeHTML(K.low())} a month</b>.`;
    if(member){
      const v=ppGiftVeil(`<div class="ppw-kick">★ ${escapeHTML(name.toUpperCase())} ADDED</div>
        <h2 id="ppwT"><em>+${days} days</em> on your Pro${first?`, ${escapeHTML(first)}`:''}</h2>
        <p class="ppw-sub">Thank you for being a member. Your Pro now runs till <b>${escapeHTML(till)}</b>.</p>
        <div class="ppw-card"><div class="ppw-ct"><span class="ppw-br"><img src="logo-icon.png?v=22" alt=""><span>Price<em>Pulse</em> <b>Pro</b></span></span><span class="ppw-bd">${badge}</span></div>
          <div class="ppw-mid"><span class="ppw-chip" aria-hidden="true"></span><span class="ppw-no">${no||'PRO MEMBER'}</span></div>
          <div class="ppw-ft"><span><small>MEMBER</small><b>${escapeHTML(full.toUpperCase()||'PRICEPULSE MEMBER')}</b></span><span><small>VALID TILL</small><b>${escapeHTML(String(till).toUpperCase())}</b></span></div></div>
        ${from?`<p class="ppw-fd">Was valid till ${escapeHTML(from)}. <b>Now ${escapeHTML(till)}.</b> Nothing to pay.</p>`:''}
        <div class="ppw-btns"><button type="button" class="ppw-b ppw-b1" data-ppw="pro">See my membership</button><button type="button" class="ppw-b ppw-b2" data-ppw="close">Continue</button></div>
        <p class="ppw-fine">A confirmation mail is on its way.</p>`,
      (a,close)=>{close();if(a==='pro')window.ppGoPage('pro');});
      ppGiftDots(v);return;
    }
    const v=ppGiftVeil(`<div class="ppw-kick">★ ${escapeHTML(name.toUpperCase())} CLAIMED</div>
      <h2 id="ppwT">${was?'Your Pro is longer':'Welcome to <em>Pro</em>'}${first?`, ${escapeHTML(first)}`:''}</h2>
      <p class="ppw-sub">${was?`${days} days added. Your Pro now runs till <b>${escapeHTML(till)}</b>.`:`Everything Pro is on for ${days} days, till <b>${escapeHTML(till)}</b>.`}</p>
      <div class="ppw-card"><div class="ppw-ct"><span class="ppw-br"><img src="logo-icon.png?v=22" alt=""><span>Price<em>Pulse</em> <b>Pro</b></span></span><span class="ppw-bd">${badge}</span></div>
        <div class="ppw-mid"><span class="ppw-chip" aria-hidden="true"></span><span class="ppw-no">${no||escapeHTML(name.toUpperCase())}</span></div>
        <div class="ppw-ft"><span><small>${no?'MEMBER':'PRO GUEST'}</small><b>${escapeHTML(full.toUpperCase()||'PRICEPULSE MEMBER')}</b></span><span><small>${no?'VALID TILL':'FREE TILL'}</small><b>${escapeHTML(String(till).toUpperCase())}</b></span></div></div>
      ${line?`<p class="ppw-fd">${line}</p>`:''}
      ${was?'':ppGiftUnlocked}
      <div class="ppw-btns"><button type="button" class="ppw-b ppw-b1" data-ppw="alerts">Set my first alert</button><button type="button" class="ppw-b ppw-b2" data-ppw="pro">See my membership</button></div>
      <p class="ppw-fine">A mail with your gift is on its way.${was?'':` Pro ends by itself after ${escapeHTML(till)}, nothing is charged.`}</p>`,
    (a,close)=>{close();if(a==='alerts')window.ppGoPage('alerts');else if(a==='pro')window.ppGoPage('pro');});
    ppGiftDots(v);
  };
  if(typeof supabaseClient!=='undefined'&&supabaseClient)supabaseClient.rpc('pp_get_my_member_card').then(q=>draw(q&&!q.error&&q.data&&q.data.ok?q.data:null),()=>draw(null));
  else draw(null);
  return true;
}
window.ppGiftCheck=ppGiftCheck;
/* looked for once the sign-in is known, on a new sign-in, and again on a page change when the last look is 10 minutes old
   (a gift made while the site is open, or the visit started on the checkout) */
let ppGiftUid='';
function ppGiftMaybe(){
  const u=(typeof currentUser!=='undefined'&&currentUser)?currentUser.id:'';
  if(!u){ppGiftUid='';return;}
  if(u!==ppGiftUid||ppGiftQuietSkipped||Date.now()-ppGiftAt>6e5){
    if(ppGiftQuiet()){ppGiftQuietSkipped=true;ppGiftUid=u;return;}
    ppGiftQuietSkipped=false;ppGiftUid=u;setTimeout(ppGiftCheck,900);
  }
}
let ppGiftQuietSkipped=false;
if(window.__ppAuthResolved)ppGiftMaybe();else document.addEventListener('pp-auth-resolved',ppGiftMaybe,{once:true});
window.addEventListener('pp-account',()=>{if(window.__ppAuthResolved)ppGiftMaybe();});
window.addEventListener('hashchange',()=>{if(window.__ppAuthResolved)ppGiftMaybe();});
