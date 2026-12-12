/* PricePulse AI-PLAN Q3 (EMI real cost) — product page + Price check page, inside the dark "Best you can pay" box of the Saving stack.
   4 Dec 2026 (v12): EMI is worked out on the STORE price (the box says so) and compared with "Best you can pay" above it.
   What each saving does on EMI (data-emi on .ppf-stack, made in compare-v251.js stackHTML): coupon and gift card stay (the gift card pays part
   of the bill first, so EMI is only on the rest); the bank instant offer is lost unless its own text says EMI; the card reward is lost.
   No-cost EMI (the store's EMI offer, up to its months): the bank's interest comes back as a discount, but you pay 18% GST on that interest.
   Regular EMI (no offer, or more months than the offer): full interest + GST. Fee always + 18% GST. Clearly an ESTIMATE. */
(function(){
  'use strict';
  if(window.__ppDealToolsV1)return;window.__ppDealToolsV1=true;
  const M=n=>'₹'+Math.round(n).toLocaleString('en-IN');
  const H=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function css(){if(document.getElementById('ppDtCss'))return;const st=document.createElement('style');st.id='ppDtCss';
    st.textContent='.ppdt{margin:12px 0 0;display:flex;flex-wrap:wrap;gap:8px;grid-column:1/-1;width:100%}.ppdt>button{border:1px solid #E1E6E3;background:#fff;border-radius:99px;padding:6px 12px;font:inherit;font-size:12.5px;cursor:pointer}.ppdt>button[aria-expanded=true]{border-color:#148362;color:#148362}'
    +'.ppdt-pop{position:relative;grid-column:1/-1;width:100%;margin:10px 0 0;background:#10211B;color:#FFF6DF;border:1px solid rgba(255,255,255,.14);border-radius:12px;padding:12px;font-size:12.5px;line-height:1.4;box-sizing:border-box;text-align:left}.ppdt-pop[hidden]{display:none}'
    +'.ppdt-pop h4{margin:0 34px 8px 0;font-size:13px;font-weight:700;color:#FFF6DF}.ppdt-pop h4 small{font-size:11.5px;font-weight:600;color:#b9b4a8;margin-left:4px}.ppdt-pop h4 small.nc{color:#18D49D}'
    +'.ppdt-pop .ppdt-x{position:absolute;top:8px;right:8px;width:28px;height:28px;display:flex;align-items:center;justify-content:center;padding:0;border-radius:50%;border:1.5px solid rgba(255,255,255,.4);background:rgba(255,255,255,.1);color:#fff;cursor:pointer}.ppdt-pop .ppdt-x svg{width:12px;height:12px;display:block}.ppdt-pop .ppdt-x:hover{background:#E5484D;border-color:#E5484D}'
    +'.ppdt-for{display:flex;align-items:center;gap:6px;background:#2a2d31;border:1px solid #3a3d42;border-radius:10px;padding:7px 8px;margin:0 0 10px;flex-wrap:nowrap}.ppdt-for span{flex:none;font-size:11.5px;color:#b9b4a8}.ppdt-for b{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12.5px;font-weight:600;color:#FFF6DF}.ppdt-for em{flex:none;margin-left:auto;font-style:normal;font-size:13px;font-weight:700;color:#E8B954}'
    +'.ppdt-in{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin:0 0 10px}.ppdt-in label{display:flex;flex-direction:column;font-size:12px;color:#DFD5C0;min-width:0}.ppdt-in input,.ppdt-in select{margin-top:3px;width:100%;height:32px;font:inherit;font-size:13px;color:#FFF6DF;background:#2a2d31;border:1.5px solid #5B655F;border-radius:8px;padding:0 10px;box-sizing:border-box}'
    +'.ppdt-in select{-webkit-appearance:none;appearance:none;padding-right:30px;cursor:pointer;background:#2a2d31 url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2712%27 height=%278%27 viewBox=%270 0 12 8%27%3E%3Cpath d=%27M1 1.5l5 5 5-5%27 fill=%27none%27 stroke=%27%23b9b4a8%27 stroke-width=%271.8%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27/%3E%3C/svg%3E") no-repeat right 11px center;background-size:12px 8px}.ppdt-in input:focus,.ppdt-in select:focus{outline:0;border-color:#E8B954;box-shadow:0 0 0 3px rgba(232,185,84,.2)}'
    +'.ppdt-res{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:0 0 8px}.ppdt-res>div{background:#2a2d31;border-radius:10px;padding:8px;min-width:0}.ppdt-res small{display:block;font-size:11.5px;color:#b9b4a8}.ppdt-pop .ppdt-res strong{display:block;white-space:nowrap;font:700 14px Manrope,sans-serif;margin-top:2px;color:#FFF6DF}.ppdt-res strong i{font-style:normal;font-size:12px;font-weight:400;color:#b9b4a8}'
    +'.ppdt-res .real{grid-column:1/-1;display:flex;align-items:center;justify-content:space-between;gap:8px;background:#10211B;border:1px solid #8A6514}.ppdt-pop .ppdt-res .real strong{margin-top:0;font-size:16px}.ppdt-res .real small,.ppdt-pop .ppdt-res .real strong{color:#E8B954}'
    +'.ppdt-pop .ppdt-pf{white-space:nowrap;font-size:12.5px;color:#FFF6DF;margin:0 0 6px}.ppdt-pop .ppdt-pf b{color:#E8B954;font:800 1.04em Manrope,sans-serif}.ppdt-note{font-size:11px;color:#9a958a;margin:0}'
    ;document.head.appendChild(st);}
  /* P = amount on EMI, ratePa = bank interest % a year, n = months, fee = processing fee (without GST), nc = no-cost */
  function emiCost(P,ratePa,n,fee,nc){const r=ratePa/1200;const emi=r?P*r*Math.pow(1+r,n)/(Math.pow(1+r,n)-1):P/n;const interest=Math.max(0,emi*n-P);const gst=interest*0.18,feeG=fee*1.18;
    return {interest,gst,fee:feeG,fin:(nc?0:interest)+gst+feeG,emi:nc?P/n:emi};}
  /* the selected store + price + what each saving does on EMI, read from the Saving stack (data-store / data-price / data-emi) */
  function stackInfo(st){let d={};try{d=JSON.parse(st.dataset.emi||'{}')||{};}catch(_){d={};}
    const price=Number(st.dataset.price)||0;return {price,name:st.dataset.store||'',d,best:Number(d.best)||price};}
  const MONTHS=[3,6,9,12,18,24,36];
  function popHTML(info){
    const d=info.d,n0=d.nc&&d.ncMax?(MONTHS.filter(m=>m<=d.ncMax).pop()||6):6;
    return `<button type="button" class="ppdt-x" aria-label="Close" title="Close"><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 2l8 8M10 2l-8 8"/></svg></button><h4 data-o="h"></h4>`
    +`<div class="ppdt-for"><span>EMI on store price</span><b title="${H(info.name||'')}">${H(((n)=>n.length>11&&/\s/.test(n)?n.split(/\s+/)[0]:n)(info.name||'this store'))}</b><em>${M(info.price)}</em></div>`
    +`<div class="ppdt-in"><label>Months<select name="n">${MONTHS.map(m=>`<option${m===n0?' selected':''}>${m}</option>`).join('')}</select></label><label>Interest %<input name="r" inputmode="decimal" value="16"></label><label>Fee ₹<input name="f" inputmode="numeric" value="199"></label></div>`
    +`<div class="ppdt-res"><div><small>Monthly</small><strong data-o="m"></strong></div><div><small>Extra cost</small><strong data-o="x"></strong></div><div class="real"><small>Total on EMI</small><strong data-o="t"></strong></div></div>`
    +`<p class="ppdt-pf" data-o="pf"></p><p class="ppdt-note" data-o="nt"></p>`;
  }
  function build(st,btn){
    const pop=document.createElement('div');pop.className='ppdt-pop';pop.hidden=true;pop.setAttribute('role','dialog');pop.setAttribute('aria-label','EMI real cost');pop.__btn=btn;
    let info=null;
    const run=()=>{const g=n=>pop.querySelector('[name='+n+']');const n=Number(g('n').value)||6,r=Number(String(g('r').value).replace(/[^\d.]/g,''))||0,f=Number(String(g('f').value).replace(/[^\d.]/g,''))||0;
      const d=info.d,P=info.price,nc=!!d.nc&&(!d.ncMax||n<=d.ncMax);
      const cpn=(Number(d.cpn)||0)+(d.bank&&d.bank.emi?Number(d.bank.save)||0:0),gs=Number(d.gs)||0,ga=Math.min(Number(d.ga)||0,Math.max(0,P-cpn));
      const lost=[];let lostAmt=0;
      if(d.bank&&!d.bank.emi&&d.bank.save>0){lost.push(d.bank.name+' offer');lostAmt+=d.bank.save;}
      if(d.card&&d.card.save>0){lost.push(d.card.name+' reward');lostAmt+=d.card.save;}
      /* coupon + a bank offer that also works on EMI come off the bill; the gift card pays its part first, so EMI is only on the rest; its saving still counts */
      const onEmi=Math.max(0,P-cpn-ga-(ga?0:gs)),c=emiCost(onEmi,r,n,f,nc);
      const total=P-cpn-gs+c.fin,extra=Math.max(0,total-info.best);
      pop.querySelector('[data-o=h]').innerHTML=nc?`No-cost EMI <small class="nc">${d.ncMax?`up to ${d.ncMax} months here`:'offered here'}</small>`:`Regular EMI <small>${d.nc?`no-cost only up to ${d.ncMax} months`:'no-cost offer not found'}</small>`;
      pop.querySelector('[data-o=m]').innerHTML=`${M(c.emi)} <i>× ${n}</i>`;pop.querySelector('[data-o=x]').textContent=M(extra);pop.querySelector('[data-o=t]').textContent=M(total);
      const pf=pop.querySelector('[data-o=pf]');pf.innerHTML=`EMI costs <b>${M(extra)}</b> more than Best you can pay`;
      /* keep this line on one line on small phones: shrink its font a little (not below 10px), else wrap */
      pf.style.fontSize='';pf.style.whiteSpace='';for(let fs=12;pf.scrollWidth>pf.clientWidth+1&&fs>=10;fs-=.5)pf.style.fontSize=fs+'px';
      if(pf.scrollWidth>pf.clientWidth+1){pf.style.fontSize='';pf.style.whiteSpace='normal';} /* still too long (very narrow phone): let it wrap */
      const parts=(nc?[]:['interest']).concat(['GST','fee']);
      pop.querySelector('[data-o=nt]').textContent=`Includes ${lost.length?parts.join(', ')+' and the '+lost.join(' + ')+' you lose on EMI':parts.slice(0,-1).join(', ')+' and '+parts[parts.length-1]}. Estimate, check with your bank.`;};
    pop.__close=()=>{pop.hidden=true;btn.setAttribute('aria-expanded','false');};
    pop.__open=()=>{const i=stackInfo(st);if(!(i.price>0))return;info=i;
      pop.innerHTML=popHTML(info);pop.querySelector('.ppdt-x').onclick=()=>pop.__close();
      pop.hidden=false;btn.setAttribute('aria-expanded','true');run();
      try{pop.scrollIntoView({block:'nearest',behavior:'smooth'});}catch(_){}};
    pop.addEventListener('click',e=>e.stopPropagation());pop.addEventListener('input',run);pop.addEventListener('change',run);
    return pop;
  }
  /* 4 Dec 2026: the "EMI real cost" button now comes in the Saving stack HTML itself (compare-v251.js, next to "Open store"), so it no longer
     pops in late (that was the blink). One click listener for every stack; the calculator box is made on the first click. */
  css();
  document.addEventListener('click',e=>{const btn=e.target.closest&&e.target.closest('.ppdt>[data-dt=emi]');if(!btn)return;
    const st=btn.closest('.ppf-stack');if(!st)return;e.stopPropagation();
    let pop=btn.__pop;if(!pop||!pop.isConnected){pop=build(st,btn);btn.__pop=pop;btn.parentElement.after(pop);}
    if(pop.hidden)pop.__open();else pop.__close();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')document.querySelectorAll('.ppdt-pop:not([hidden])').forEach(p=>p.__close&&p.__close());});
})();
