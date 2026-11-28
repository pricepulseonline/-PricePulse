/* PricePulse AI-PLAN Q3 (no-cost EMI truth) — product page, Saving stack.
   19 Nov (v6): the calculator now opens INSIDE the dark "Best you can pay" box (under the two buttons), not as a floating popup; Months list now goes 3 to 36.
   19 Nov (v4): the button now sits inside the dark "Best you can pay" box; the popup says "Total on EMI" and compares with paying in full. (v3): the calculator is now a floating dark popup (like the Wrong price? Report popup). The "No-cost EMI real cost" button stays at the bottom of the Saving stack.
   The popup shows which store + price it is calculated for (the selected store in the Saving stack header), three labelled results, and closes on outside click / Esc.
   "No-cost" EMI: the bank still charges interest; the store gives it back as a discount, but you pay the processing fee + 18% GST on that interest. Clearly an ESTIMATE.
   (R1 "Share this deal" removed 19 Nov.) */
(function(){
  'use strict';
  if(window.__ppDealToolsV1)return;window.__ppDealToolsV1=true;
  const M=n=>'₹'+Math.round(n).toLocaleString('en-IN');
  const H=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function css(){if(document.getElementById('ppDtCss'))return;const st=document.createElement('style');st.id='ppDtCss';
    st.textContent='.ppdt{margin:12px 0 0;display:flex;flex-wrap:wrap;gap:8px;grid-column:1/-1;width:100%}.ppdt>button{border:1px solid #d5e2db;background:#fff;border-radius:99px;padding:6px 12px;font:inherit;font-size:12.5px;cursor:pointer}.ppdt>button[aria-expanded=true]{border-color:#1f7a55;color:#0f3d2a}'
    +'.ppdt-pop{position:relative;grid-column:1/-1;width:100%;margin:10px 0 0;background:#202326;color:#f3efe6;border:1px solid rgba(255,255,255,.14);border-radius:12px;padding:12px;font-size:12.5px;line-height:1.4;box-sizing:border-box;text-align:left}.ppdt-pop[hidden]{display:none}'
    +'.ppdt-pop h4{margin:0 34px 8px 0;font-size:13px;font-weight:700;color:#f3efe6}.ppdt-pop .ppdt-x{position:absolute;top:8px;right:8px;width:28px;height:28px;display:flex;align-items:center;justify-content:center;padding:0;border-radius:50%;border:1.5px solid rgba(255,255,255,.4);background:rgba(255,255,255,.1);color:#fff;cursor:pointer}.ppdt-pop .ppdt-x svg{width:12px;height:12px;display:block}.ppdt-pop .ppdt-x:hover{background:#c0392b;border-color:#c0392b}'
    +'.ppdt-for{display:flex;align-items:center;gap:6px;background:#2a2d31;border:1px solid #3a3d42;border-radius:10px;padding:7px 8px;margin:0 0 10px;flex-wrap:nowrap}.ppdt-for span{flex:none;font-size:11.5px;color:#b9b4a8}.ppdt-for b{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12.5px;font-weight:600;color:#f3efe6}.ppdt-for em{flex:none;margin-left:auto;font-style:normal;font-size:13px;font-weight:700;color:#e6c46a}'
    +'.ppdt-in{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin:0 0 10px}.ppdt-in label{display:flex;flex-direction:column;font-size:12px;color:#d7d2c6;min-width:0}.ppdt-in input,.ppdt-in select{margin-top:3px;width:100%;height:32px;font:inherit;font-size:13px;color:#f3efe6;background:#2a2d31;border:1.5px solid #5a5e64;border-radius:8px;padding:0 10px;box-sizing:border-box}'
    +'.ppdt-in select{-webkit-appearance:none;appearance:none;padding-right:30px;cursor:pointer;background:#2a2d31 url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2712%27 height=%278%27 viewBox=%270 0 12 8%27%3E%3Cpath d=%27M1 1.5l5 5 5-5%27 fill=%27none%27 stroke=%27%23b9b4a8%27 stroke-width=%271.8%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27/%3E%3C/svg%3E") no-repeat right 11px center;background-size:12px 8px}.ppdt-in input:focus,.ppdt-in select:focus{outline:0;border-color:#e6c46a;box-shadow:0 0 0 3px rgba(230,196,106,.2)}'
    +'.ppdt-res{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:0 0 8px}.ppdt-res>div{background:#2a2d31;border-radius:10px;padding:8px;min-width:0}.ppdt-res small{display:block;font-size:11.5px;color:#b9b4a8}.ppdt-res strong{display:block;white-space:nowrap;font-size:14px;font-weight:700;margin-top:2px;color:#f3efe6}.ppdt-res strong i{font-style:normal;font-size:12px;font-weight:400;color:#b9b4a8}'
    +'.ppdt-res .real{grid-column:1/-1;display:flex;align-items:center;justify-content:space-between;gap:8px;background:#2a2618;border:1px solid #8a7433}.ppdt-res .real strong{margin-top:0;font-size:16px}.ppdt-res .real small,.ppdt-res .real strong{color:#e6c46a}'
    +'.ppdt-pf{white-space:nowrap;font-size:12px;color:#f3efe6;margin:0 0 6px}.ppdt-pf b{color:#e6c46a;font:inherit;font-weight:700}.ppdt-why{font-size:12px;color:#d7d2c6;margin:0 0 6px}.ppdt-note{font-size:11px;color:#9a958a;margin:0}'
    ;document.head.appendChild(st);}
  // interest of a reducing-balance loan: EMI*n - P
  function emiCost(P,ratePa,n,fee){const r=ratePa/1200;const emi=r?P*r*Math.pow(1+r,n)/(Math.pow(1+r,n)-1):P/n;const interest=Math.max(0,emi*n-P);const gst=interest*0.18;return {interest,gst,fee,extra:gst+fee,emi:P/n};}
  // the selected store + price, read from the Saving stack (data-store / data-price)
  function stackInfo(st){return {price:Number(st.dataset.price)||0,name:st.dataset.store||''};}
  function popHTML(info){
    return `<button type="button" class="ppdt-x" aria-label="Close" title="Close"><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 2l8 8M10 2l-8 8"/></svg></button><h4>No-cost EMI: what it really costs</h4>`
    +`<div class="ppdt-for"><span>Calculated for</span><b title="${H(info.name||'')}">${H(((n)=>n.length>11&&/\s/.test(n)?n.split(/\s+/)[0]:n)(info.name||'this store'))}</b><em>${M(info.price)}</em></div>`
    +`<div class="ppdt-in"><label>Months<select name="n"><option>3</option><option selected>6</option><option>9</option><option>12</option><option>18</option><option>24</option><option>36</option></select></label><label>Interest %<input name="r" inputmode="decimal" value="16"></label><label>Fee ₹<input name="f" inputmode="numeric" value="199"></label></div>`
    +`<div class="ppdt-res"><div><small>Monthly</small><strong data-o="m"></strong></div><div><small>Extra cost</small><strong data-o="x"></strong></div><div class="real"><small>Total on EMI</small><strong data-o="t"></strong></div></div>`
    +`<p class="ppdt-pf" data-o="pf"></p><p class="ppdt-note">Estimate. Card rewards may not apply on EMI. Check with your bank.</p>`;
  }
  function build(st,btn){
    const pop=document.createElement('div');pop.className='ppdt-pop';pop.hidden=true;pop.setAttribute('role','dialog');pop.setAttribute('aria-label','No-cost EMI real cost');pop.__btn=btn;
    let price=0;
    const run=()=>{const g=n=>pop.querySelector('[name='+n+']');const n=Number(g('n').value)||6,r=Number(String(g('r').value).replace(/[^\d.]/g,''))||0,f=Number(String(g('f').value).replace(/[^\d.]/g,''))||0;const c=emiCost(price,r,n,f);
      pop.querySelector('[data-o=m]').innerHTML=`${M(c.emi)} <i>× ${n}</i>`;pop.querySelector('[data-o=x]').textContent=M(c.extra);pop.querySelector('[data-o=t]').textContent=M(price+c.extra);
      pop.querySelector('[data-o=pf]').innerHTML=`EMI costs <b>${M(c.extra)}</b> more than full price`;};
    function close(){pop.hidden=true;btn.setAttribute('aria-expanded','false');}
    btn.addEventListener('click',e=>{e.stopPropagation();if(!pop.hidden){close();return;}
      const info=stackInfo(st);if(!(info.price>0))return;price=info.price;
      pop.innerHTML=popHTML(info);pop.querySelector('.ppdt-x').onclick=()=>close();
      pop.hidden=false;btn.setAttribute('aria-expanded','true');run();
      try{pop.scrollIntoView({block:'nearest',behavior:'smooth'});}catch(_){}});
    pop.addEventListener('click',e=>e.stopPropagation());pop.addEventListener('input',run);pop.addEventListener('change',run);
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!pop.hidden)close();});
    return pop;
  }
  function paint(){
    document.querySelectorAll('body>.ppdt-pop').forEach(p=>p.remove());
    if(!/^#\/(product\/|find)/.test(location.hash))return;
    document.querySelectorAll('.ppf-stack').forEach(st=>{
      if(st.querySelector('.ppdt'))return;
      if(!(stackInfo(st).price>0))return;
      css();
      const bar=document.createElement('div');bar.className='ppdt';
      const btn=document.createElement('button');btn.type='button';btn.setAttribute('data-dt','emi');btn.setAttribute('aria-expanded','false');btn.textContent='No-cost EMI real cost';
      bar.appendChild(btn);const host=st.querySelector('.ppf-stk-best')||st;host.appendChild(bar);host.appendChild(build(st,btn));
    });
  }
  let t=0;const later=()=>{clearTimeout(t);t=setTimeout(paint,260);};
  new MutationObserver(later).observe(document.documentElement,{childList:true,subtree:true});
  window.addEventListener('hashchange',later);later();
  window.ppDealTools={emiCost};
})();
