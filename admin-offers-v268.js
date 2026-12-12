/* PricePulse V268 (+V270 Cuelinks tag) — Admin: "Store offers" (needs supabase-offers-v268.sql).
   Bank / coupon / gift card / EMI / cashback offers per store. They show on the Find best price page under that store's row,
   and bank + coupon savings are used in the Net effective price. Expired offers are hidden automatically. */
(function(){
  const $=id=>document.getElementById(id);
  const h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const ready=()=>typeof api!=='undefined'&&api;
  const STORES=[['amazon','Amazon'],['flipkart','Flipkart'],['croma','Croma'],['vijay-sales','Vijay Sales'],['reliance-digital','Reliance Digital'],['tata-cliq','Tata CLiQ'],['jiomart','JioMart'],['shopsy','Shopsy'],['myntra','Myntra'],['ajio','AJIO'],['nykaa','Nykaa'],['nykaa-fashion','Nykaa Fashion'],['purplle','Purplle'],['meesho','Meesho'],['adidas','Adidas']];
  const KINDS=[['bank','Bank / card offer'],['coupon','Coupon code'],['giftcard','Gift card discount'],['emi','EMI'],['cashback','Cashback'],['other','Other']];
  const CATS=[['','All categories'],['mobiles','Mobiles'],['laptops','Laptops'],['electronics','Electronics'],['home','Home & Kitchen'],['fashion','Fashion'],['appliances','Appliances'],['beauty','Beauty']];
  const name=s=>(STORES.find(x=>x[0]===s)||[s,s])[1];
  const kname=k=>(KINDS.find(x=>x[0]===k)||[k,k])[1];
  const inr=v=>'₹'+Math.round(Number(v)).toLocaleString('en-IN');
  const opts=(l,sel)=>l.map(([v,t])=>`<option value="${h(v)}"${v===sel?' selected':''}>${h(t)}</option>`).join('');
  let rows=[],editing=null;
  const msg=(t,bad)=>{const el=$('ppSoMsg');if(el){el.textContent=t||'';el.style.color=bad?'#E5484D':'#5B655F';}};
  const needSql=e=>e&&(/does not exist|Could not find the function/i.test(e.message||'')||['PGRST202','42883','42P01'].includes(e.code));

  function install(){
    const host=$('ppGrowthAdmin');if(!host)return false;if($('ppStoreOffers'))return true;
    const w=document.createElement('section');w.id='ppStoreOffers';w.className='pp-deals-admin-card pp-growth-card';
    w.innerHTML=`<div class="pp-deals-admin-head"><div><h2>Store offers</h2><p class="muted">Bank offers, coupon codes, gift card discounts and EMI per store. They appear under that store's row on <b>Find best price</b>. Net effective price uses the best <b>bank</b> offer + best <b>coupon</b> (gift cards are shown as an extra saving). Expired offers hide by themselves. Only add offers you have checked.</p></div><span class="pp-deals-admin-badge">🏷 OFFERS</span></div>
      <form id="ppSoForm" class="pp-so-form" autocomplete="off">
        <label>Store<select name="store">${opts(STORES,'')}</select></label>
        <label>Type<select name="kind">${opts(KINDS,'bank')}</select></label>
        <label class="wide">Title (what the shopper reads)<input name="title" maxlength="120" placeholder="e.g. Flat 6% off with code JM6"></label>
        <label>Bank / card (optional)<input name="bank" maxlength="40" placeholder="HDFC, Axis, SBI…"></label>
        <label>Coupon code<input name="code" maxlength="30" placeholder="JM6"></label>
        <label>Percent off<input name="pct" type="number" min="0" max="100" step="0.01" placeholder="10"></label>
        <label>Flat ₹ off<input name="flat" type="number" min="0" step="1" placeholder="1500"></label>
        <label>Max ₹ saving (cap)<input name="cap" type="number" min="0" step="1" placeholder="2000"></label>
        <label>Min order ₹<input name="min_order" type="number" min="0" step="1" placeholder="5000"></label>
        <label>Category<select name="category">${opts(CATS,'')}</select></label>
        <label>Valid till<input name="valid_till" type="date"></label>
        <div class="pp-so-act"><button type="submit" id="ppSoSave">Add offer</button><button type="button" id="ppSoCancel" class="subtle" hidden>Cancel edit</button></div>
      </form>
      <p id="ppSoMsg" class="muted" role="status"></p>
      <div id="ppSoList" class="pp-deals-list"></div>`;
    const a=$('ppExtAdmin')||$('ppFullUrlAdmin');
    if(a&&a.parentNode===host)a.before(w);else host.prepend(w);
    if(!$('ppSoStyle')){const st=document.createElement('style');st.id='ppSoStyle';st.textContent=`.pp-so-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:12px 0}.pp-so-form label{display:grid;gap:4px;font-size:12px;font-weight:700;color:#4a5b55}.pp-so-form .wide{grid-column:1/-1}.pp-so-form input,.pp-so-form select{padding:8px 10px;border:1px solid #E1E6E3;border-radius:10px;font:inherit;font-weight:500}.pp-so-act{display:flex;gap:8px;align-items:end}.pp-so-row{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;justify-content:space-between;padding:10px 12px;border:1px solid #E1E6E3;border-radius:12px;margin-top:8px;background:#fff}.pp-so-row.off{opacity:.55}.pp-so-row h3{font-size:14px;margin:0}.pp-so-row small{color:#5B655F}.pp-so-btns{display:flex;gap:6px}`;document.head.appendChild(st);}
    $('ppSoForm').addEventListener('submit',save);
    $('ppSoCancel').addEventListener('click',()=>reset());
    $('ppSoList').addEventListener('click',onList);
    document.querySelector('[data-admin-view="growth"]')?.addEventListener('click',()=>setTimeout(load,0));
    [800,2400,6000].forEach(t=>setTimeout(load,t));
    return true;
  }
  function reset(){editing=null;const f=$('ppSoForm');if(!f)return;f.reset();$('ppSoSave').textContent='Add offer';$('ppSoCancel').hidden=true;}
  const num=v=>{v=String(v||'').trim();if(!v)return null;const n=Number(v);return Number.isFinite(n)&&n>0?n:null;};
  async function save(e){
    e.preventDefault();if(!ready())return;
    const f=e.target,d=Object.fromEntries(new FormData(f).entries());
    if(!d.title.trim()){msg('Write a title.',true);return;}
    if(d.kind==='coupon'&&!d.code.trim()){msg('A coupon needs a code.',true);return;}
    if(['bank','coupon','giftcard'].includes(d.kind)&&!num(d.pct)&&!num(d.flat)&&!num(d.cap)){msg('Add a percent, a flat ₹ amount or a cap, so the saving can be calculated.',true);return;}
    const {data,error}=await api.rpc('pp_store_offer_save',{p_id:editing,p_store:d.store,p_kind:d.kind,p_title:d.title,p_bank:d.bank||null,p_pct:num(d.pct),p_flat:num(d.flat),p_cap:num(d.cap),p_min:num(d.min_order),p_code:d.code||null,p_category:d.category||null,p_valid:d.valid_till||null,p_active:true});
    if(error||!data||!data.ok){msg(error?(needSql(error)?'Run supabase-offers-v268.sql in Supabase first.':error.message):(data&&data.error)||'Not saved',true);return;}
    msg(editing?'Offer updated.':'Offer added.');reset();load();
  }
  async function load(){
    if(!ready()||!$('ppSoList'))return;
    const {data,error}=await api.rpc('pp_store_offers_admin');
    if(error){msg(needSql(error)?'Run supabase-offers-v268.sql in Supabase first.':error.message,true);return;}
    rows=data&&data.ok&&Array.isArray(data.rows)?data.rows:[];render();
  }
  function render(){
    const el=$('ppSoList');if(!el)return;
    const today=new Date().toISOString().slice(0,10);
    el.innerHTML=rows.length?rows.map(o=>{
      const expired=o.valid_till&&o.valid_till<today;
      const val=[o.pct?o.pct+'% off':'',o.flat?inr(o.flat)+' off':'',o.cap?'up to '+inr(o.cap):'',o.min_order?'min '+inr(o.min_order):''].filter(Boolean).join(' · ');
      return `<div class="pp-so-row${o.active&&!expired?'':' off'}" data-id="${o.id}"><div><h3>${o.source==='cuelinks'?'<span style="background:#EDFCF7;color:#148362;border-radius:6px;padding:1px 6px;font-size:11px;margin-right:4px">Cuelinks</span>':''}${h(name(o.store))} · ${h(kname(o.kind))}${o.code?` · <code>${h(o.code)}</code>`:''}</h3><small>${h(o.title)}${o.bank?' · '+h(o.bank):''}${val?' · '+h(val):''}${o.category?' · '+h(o.category):''}${o.valid_till?' · till '+h(o.valid_till):''}${expired?' · EXPIRED':''}${o.active?'':' · HIDDEN'}</small></div><div class="pp-so-btns"><button type="button" class="subtle" data-act="edit">Edit</button><button type="button" class="subtle" data-act="toggle">${o.active?'Hide':'Show'}</button><button type="button" class="subtle" data-act="del">Delete</button></div></div>`;}).join(''):'<p class="muted">No offers yet. Add the first one above.</p>';
  }
  async function onList(e){
    const b=e.target.closest('[data-act]');if(!b)return;
    const id=Number(b.closest('[data-id]').dataset.id),o=rows.find(x=>x.id===id);if(!o)return;
    if(b.dataset.act==='edit'){
      editing=id;const f=$('ppSoForm');
      ['store','kind','title','bank','code','pct','flat','cap','min_order','category','valid_till'].forEach(k=>{if(f.elements[k])f.elements[k].value=o[k]==null?'':o[k];});
      $('ppSoSave').textContent='Save changes';$('ppSoCancel').hidden=false;f.scrollIntoView({behavior:'smooth',block:'center'});return;
    }
    if(b.dataset.act==='del'){if(!confirm('Delete this offer?'))return;const {error}=await api.rpc('pp_store_offer_delete',{p_id:id});if(error){msg(error.message,true);return;}msg('Deleted.');load();return;}
    if(b.dataset.act==='toggle'){const {error}=await api.rpc('pp_store_offer_save',{p_id:id,p_store:o.store,p_kind:o.kind,p_title:o.title,p_bank:o.bank,p_pct:o.pct,p_flat:o.flat,p_cap:o.cap,p_min:o.min_order,p_code:o.code,p_category:o.category,p_valid:o.valid_till,p_active:!o.active});if(error){msg(error.message,true);return;}load();}
  }
  let tries=0;const t=setInterval(()=>{if(install()||++tries>40)clearInterval(t);},500);
})();

/* ===== V292 (20 Nov 2026) Admin > Wallet & Rewards > "Gift cards" (needs supabase-giftcards-v1.sql) =====
   Money rule: vendor discount -> gateway fee + GST first -> our profit -> rest = shopper discount.
   Everything here is saved in Supabase and the site follows at once. Nothing is hidden unless you hide it. */
(function(){
  const $=id=>document.getElementById(id);
  const h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const ready=()=>typeof api!=='undefined'&&api;
  const R2=n=>'₹'+Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
  let D=null,q='',flt='all',page=0;const PER=40;
  const msg=(t,bad)=>{const el=$('ppGaMsg');if(el){el.textContent=t||'';el.style.color=bad?'#E5484D':'#148362';}};
  const css=`#ppGiftAdmin .ga-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}#ppGiftAdmin label{display:grid;gap:4px;font-size:12px;font-weight:700;color:#41524b}
  #ppGiftAdmin input,#ppGiftAdmin select{padding:7px 9px;border:1px solid #E1E6E3;border-radius:9px;font:inherit;min-width:0}
  #ppGiftAdmin h3{margin:18px 0 8px;font-size:15px}#ppGiftAdmin .muted{font-size:12px}
  #ppGiftAdmin table{width:100%;border-collapse:collapse;font-size:12.5px}#ppGiftAdmin th,#ppGiftAdmin td{padding:6px 7px;border-bottom:1px solid #F6F8F7;text-align:left;vertical-align:middle}
  #ppGiftAdmin th{font-size:11px;color:#5B655F;text-transform:uppercase;letter-spacing:.04em}#ppGiftAdmin td input{width:74px}
  #ppGiftAdmin .ga-wrap{overflow:auto;border:1px solid #E1E6E3;border-radius:12px}#ppGiftAdmin tr.is-loss td{background:#FCEBEB}#ppGiftAdmin tr.is-hid td{opacity:.55}
  #ppGiftAdmin .ga-neg{color:#E5484D;font-weight:800}#ppGiftAdmin .ga-pos{color:#148362;font-weight:800}
  #ppGiftAdmin .ga-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0}#ppGiftAdmin button{cursor:pointer}
  #ppGiftAdmin .ga-pg{display:flex;gap:8px;align-items:center;justify-content:flex-end;margin-top:8px;font-size:12px}
  #ppGiftAdmin .ga-mode{border:1px solid #E1E6E3;border-radius:14px;padding:14px;background:#FFFFFF}#ppGiftAdmin .ga-live{float:right;background:#EAFBF6;color:#148362;font-weight:800;font-size:12px;padding:4px 10px;border-radius:99px}
  
  #ppGiftAdmin .ga-seg{display:flex;gap:0;margin-top:10px;border:1px solid #E1E6E3;border-radius:12px;overflow:hidden;background:#fff}
  #ppGiftAdmin .ga-opt{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;margin:0;padding:11px 8px;text-align:center;cursor:pointer;font-weight:800;font-size:13.5px;color:#10211B;border-left:1px solid #E1E6E3;background:#fff}
  #ppGiftAdmin .ga-opt:first-child{border-left:0}
  #ppGiftAdmin .ga-opt input{position:absolute;opacity:0;pointer-events:none;width:0;height:0}
  #ppGiftAdmin .ga-opt.is-on{background:#10211B;color:#fff}
  #ppGiftAdmin .ga-opt.is-off{opacity:.5;cursor:not-allowed}
  #ppGiftAdmin .ga-soon{font-size:10.5px;font-weight:700;opacity:.8}
  #ppGiftAdmin .ga-optd{margin:8px 2px 0;font-size:12.5px;color:#5B655F;line-height:1.45}
  
  #ppGiftAdmin .ga-soon{background:#FCE9EA;color:#E5484D;font-size:11px;font-weight:800;padding:1px 8px;border-radius:99px;margin-left:6px}
  #ppGiftAdmin .ga-stat{display:flex;justify-content:space-between;font-size:12.5px;padding-top:8px;color:#5B655F}#ppGiftAdmin .ga-stat b{color:#10211B}
  #ppGaBody.ga-sdk .ga-own{display:none}#ppGiftAdmin .ga-sync{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px}
  #ppGiftAdmin .ga-warn{color:#E5484D;font-weight:700}#ppGiftAdmin tr.is-off td{opacity:.55}`;
  function install(){
    const anchor=$('voucherAdminCard')||$('walletAdminCard');if(!anchor)return false;if($('ppGiftAdmin'))return true;
    const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
    const w=document.createElement('section');w.id='ppGiftAdmin';w.className='wallet-admin-card wallet-only';
    w.innerHTML=`<div class="pp-deals-admin-head"><div><h2>Gift cards</h2><p class="muted">Vendor discount → gateway fee + GST → our profit → the rest is the shopper's discount. Prices below are for a card of the "Example amount". Red row = we lose money or a payment method is not possible.</p></div><button type="button" id="ppGaReload">Reload</button></div>
      <p id="ppGaMsg" class="muted" role="status"></p><div id="ppGaBody" class="muted">Open this tab to load.</div>`;
    anchor.after(w);
    $('ppGaReload').addEventListener('click',load);w.addEventListener('click',onClick);w.addEventListener('change',onChange);w.addEventListener('input',e=>{if(e.target.id==='ppGaQ'){q=e.target.value.toLowerCase();page=0;drawBrands();}});
    document.querySelector('[data-admin-view="wallet"]')?.addEventListener('click',()=>setTimeout(()=>{if(!D)load();},0));
    if(document.body.dataset.adminView==='wallet')load();
    return true;
  }
  async function load(){
    if(!ready())return;msg('Loading…');
    const {data,error}=await api.rpc('pp_gift_admin_load');
    if(error){msg(/does not exist|Could not find/i.test(error.message)?'Run supabase-giftcards-v1.sql first.':error.message,true);return;}
    if(!data?.ok){msg(data?.error||'Could not load',true);return;}
    D=data;msg('');draw();
  }
  async function save(p,okText){
    const {data,error}=await api.rpc('pp_gift_admin_save',{p});
    if(error||!data?.ok){msg(error?error.message:data?.error||'Not saved',true);return false;}
    await load();msg(okText||'Saved. The site uses it now.');return true;
  }
  function draw(){
    const c=D.config||{},vend=D.vendors||[];
    const cats=[...new Set((D.brands||[]).flatMap(b=>b.categories||[]))].sort();
    /* V2 (22 Nov): how buying works on the whole site. off = Opens soon + Notify me; sdk = partner checkout; own = our checkout (later) */
    const md=c.buy_mode||'off',or=D.orders||{},hs=c.hubble_sync||{},DESC={off:'Shows "Opens soon" and a Notify me form. Nobody can buy.',sdk:'Buy opens the partner\'s checkout inside PricePulse. Payment, voucher, delivery and support by the partner. Price and discount come from the partner.',own:'Our checkout, our payment page, our profit and fee rules below. Coming later.'},
      opt=(v,t,dis)=>`<label class="ga-opt${md===v?' is-on':''}${dis?' is-off':''}" data-d="${h(DESC[v])}"><input type="radio" name="ppGaMode" value="${v}"${md===v?' checked':''}${dis?' disabled':''}><span>${t}</span>${dis?'<span class="ga-soon">Coming later</span>':''}</label>`;
    $('ppGaBody').innerHTML=`
      <div class="ga-mode"><span class="ga-live">${md==='sdk'?'● Live: Partner checkout':'Buying is off'}</span><h3 style="margin-top:0">Gift card buying</h3>
        <p class="muted">One switch for the whole site: brand pages, the product page gift row and the extension.</p>
        <div class="ga-seg">${opt('off','Off')}${opt('sdk','Partner checkout (SDK)')}${opt('own','Own checkout (API + Cashfree)',true)}</div>
        <p class="ga-optd" id="ppGaDesc">${h(DESC[md]||DESC.off)}</p>
        <div class="ga-grid" style="margin-top:10px"><label>Partner environment<select id="ppGaEnv"><option value="staging"${c.sdk_env!=='production'?' selected':''}>Staging (test)</option><option value="demo"${c.sdk_env==='demo'?' selected':''}>Demo (fake checkout, no money)</option><option value="production"${c.sdk_env==='production'?' selected':''}>Production (real money)</option></select></label>
          <label>&nbsp;<button type="button" data-ga="mode">Save buying</button></label></div>
        <div class="ga-stat"><span>Hubble brands</span><b>${hs.at?h(new Date(hs.at).toLocaleString('en-IN'))+' · '+h(hs.source==='export'?'export file':'Hubble')+' · '+h(hs.in_list)+' in list, +'+h(hs.added)+' new, '+h(hs.inactive)+' off, '+h(hs.missing)+' missing':'Not synced yet'}</b></div>
        ${hs.warn?`<p class="muted ga-warn">${h(hs.warn)}</p>`:''}
        <div class="ga-sync"><button type="button" data-ga="sync">Sync from Hubble</button><button type="button" data-ga="import">Import Hubble export (CSV)</button><input type="file" id="ppGaCsv" accept=".csv,text/csv" hidden>
          <span class="muted">Sync adds new Hubble brands, updates User % and hides switched-off ones. If Hubble's list does not match ours, nothing is changed. Client % comes from the export file and Hubble's webhooks.</span></div>
        <div class="ga-stat"><span>Orders through PricePulse</span><b>Today ${h(or.today??0)} · This month ${h(or.month??0)}</b></div>
</div>
      <div class="ga-own"><h3>Defaults</h3><div class="ga-grid">
        <label>Our profit (% of card value)<input id="ppGaProfit" type="number" step="0.05" min="0" max="50" value="${h(c.default_profit_pct)}"></label>
        <label>Example amount (₹) for "Up to X% off"<input id="ppGaRef" type="number" step="50" min="10" value="${h(c.ref_amount)}"></label>
        <label>&nbsp;<button type="button" data-ga="cfg">Save defaults</button></label></div>
      <h3>Payment methods</h3><p class="muted">Gateway % and fixed ₹ = what Cashfree really cuts (from your contract). GST is added on that fee. "Free up to ₹" = no fee when the card value is up to this amount (UPI rule). Shopper fee % blank = AUTO (the price already covers the real fee). A number = fixed fee shown to the shopper (Save8 style); if it is less than the real fee, the rest comes from our profit.</p>
      <div class="ga-wrap"><table><tr><th>Method</th><th>On</th><th>Gateway %</th><th>Fixed ₹</th><th>GST %</th><th>Free up to ₹</th><th>Shopper fee %</th><th></th></tr>
      ${(D.methods||[]).map(m=>`<tr data-code="${h(m.code)}"><td><b>${h(m.label)}</b></td><td><input type="checkbox" data-f="enabled"${m.enabled?' checked':''}></td>
        <td><input type="number" step="0.01" min="0" data-f="gw_pct" value="${h(m.gw_pct)}"></td><td><input type="number" step="0.5" min="0" data-f="gw_fixed" value="${h(m.gw_fixed)}"></td>
        <td><input type="number" step="1" min="0" data-f="gw_gst_pct" value="${h(m.gw_gst_pct)}"></td><td><input type="number" step="100" min="0" data-f="free_upto" value="${h(m.free_upto??'')}" placeholder="—"></td>
        <td><input type="number" step="0.05" min="0" data-f="shopper_fee_pct" value="${h(m.shopper_fee_pct??'')}" placeholder="Auto"></td><td><button type="button" data-ga="method">Save</button></td></tr>`).join('')}</table></div>
      <h3>Festival offers</h3><p class="muted">During these dates our profit changes to the % you set. Brand list wins over categories; empty both = all brands. After the end date the normal profit comes back on its own.</p>
      <div class="ga-grid"><label>Name<input id="ppGaCName" placeholder="Diwali sale"></label><label>Starts<input id="ppGaCS" type="datetime-local"></label><label>Ends<input id="ppGaCE" type="datetime-local"></label>
        <label>Profit %<input id="ppGaCP" type="number" step="0.05" min="0" value="0"></label>
        <label>Categories (optional)<select id="ppGaCC" multiple size="3">${cats.map(x=>`<option>${h(x)}</option>`).join('')}</select></label>
        <label>Brand ids (optional, comma)<input id="ppGaCB" placeholder="tata-cliq, ajio"></label><label>&nbsp;<button type="button" data-ga="camp">Add festival</button></label></div>
      ${(D.campaigns||[]).length?`<div class="ga-wrap" style="margin-top:8px"><table><tr><th>Name</th><th>From</th><th>To</th><th>Profit %</th><th>For</th><th>On</th><th></th></tr>${D.campaigns.map(k=>{const now=Date.now(),live=k.enabled&&now>=Date.parse(k.starts_at)&&now<=Date.parse(k.ends_at);
        return `<tr data-id="${k.id}"><td><b>${h(k.name)}</b>${live?' <span class="ga-pos">LIVE</span>':''}</td><td>${h(new Date(k.starts_at).toLocaleString('en-IN'))}</td><td>${h(new Date(k.ends_at).toLocaleString('en-IN'))}</td><td>${h(k.profit_pct)}</td>
        <td>${h((k.brand_ids||[]).join(', ')||(k.categories||[]).join(', ')||'All brands')}</td><td><input type="checkbox" data-ga-camp-on${k.enabled?' checked':''}></td><td><button type="button" data-ga="campdel">Delete</button></td></tr>`;}).join('')}</table></div>`:''}
      </div>
      <h3>Vendors</h3><div class="ga-bar">${vend.map(v=>`<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-ga-vend="${h(v.code)}"${v.enabled?' checked':''}> ${h(v.name)} (${h(v.code)})</label>`).join('')}
        <input id="ppGaVCode" placeholder="new vendor code" style="width:140px"><input id="ppGaVName" placeholder="name" style="width:120px"><button type="button" data-ga="vend">Add vendor</button></div>
      <p class="muted">A vendor that is off stops selling everywhere at once. New vendor offers come from that vendor's sync; each brand then uses the best active vendor, or the one you pick below.</p>
      <h3>Brands (${(D.brands||[]).length})</h3>
      <div class="ga-bar"><input id="ppGaQ" placeholder="Search brand" value="${h(q)}" style="width:200px">
        ${(md==='sdk'?[['all','All'],['nouser','No User %'],['nomargin','Margin 0 or less'],['off','Not active on Hubble'],['hidden','Hidden'],['pinned','Pinned']]:[['all','All'],['loss','Red (loss / not possible)'],['hidden','Hidden'],['pinned','Pinned'],['custom','Own profit']]).map(([k,t])=>`<button type="button" data-ga-flt="${k}"${flt===k?' style="background:#10211B;color:#fff"':''}>${t}</button>`).join('')}</div>
      <div id="ppGaBrands"></div>`;
    $('ppGaBody').classList.toggle('ga-sdk',md==='sdk');
    drawBrands();
  }
  const isLoss=b=>(b.calc||[]).some(x=>!x.available||Number(x.profit)<0)||!(b.calc||[]).length;
  /* V4 (30 Nov): Partner checkout (SDK) = Hubble's own rates. Client % = to us, User % = shopper, margin = Client - User (comes to our Hubble wallet). */
  const hub=b=>(b.offers||[]).find(o=>o.vendor==='hubble')||null;
  const marg=o=>o&&o.user_disc!=null?Math.round((Number(o.buy_disc)-Number(o.user_disc))*100)/100:null;
  function drawSdk(box){
    const L=(D.brands||[]).filter(b=>{const o=hub(b),m=marg(o);return (!q||b.name.toLowerCase().includes(q)||b.id.includes(q))&&(flt==='all'||(flt==='nouser'&&(!o||o.user_disc==null))||(flt==='nomargin'&&m!=null&&m<=0)||(flt==='off'&&(!o||o.status!=='ACTIVE'))||(flt==='hidden'&&b.hidden)||(flt==='pinned'&&b.pinned>0));});
    const pages=Math.max(1,Math.ceil(L.length/PER));if(page>=pages)page=pages-1;const sh=L.slice(page*PER,page*PER+PER);
    const ref=Number((D.config||{}).ref_amount)||1000;
    box.innerHTML=`<p class="muted">Client % = Hubble's discount to us. User % = what the shopper gets (the site shows only this). Our margin = Client − User, paid to our Hubble wallet. ₹ column = margin on a ₹${h(ref.toLocaleString('en-IN'))} card.</p>
      <div class="ga-wrap" data-pa-pager><table><tr><th>Brand</th><th>Hubble</th><th>Client %</th><th>User %</th><th>Our margin</th><th>Pin</th><th>Show</th></tr>
      ${sh.map(b=>{const o=hub(b),m=marg(o),off=!o||o.status!=='ACTIVE';
        return `<tr data-id="${h(b.id)}" class="${m!=null&&m<0?'is-loss':''}${b.hidden?' is-hid':''}${off?' is-off':''}"><td><b>${h(b.name)}</b><br><span class="muted">${h(b.id)}${b.redeem==='OFFLINE'?' · in store':''}</span></td>
        <td>${o?(o.status==='ACTIVE'?'<span class="ga-pos">Active</span>':`<span class="ga-neg">${o.status==='MISSING'?'Not in list':'Off'}</span>`):'—'}</td>
        <td>${o?h(o.buy_disc)+'%':'—'}</td><td>${o&&o.user_disc!=null?h(o.user_disc)+'%':'<span class="ga-warn">Not set</span>'}</td>
        <td>${m==null?'—':`<span class="${m<=0?'ga-neg':'ga-pos'}">${h(m)}%</span> <span class="muted">(${R2(ref*m/100)})</span>`}</td>
        <td><input type="number" step="1" min="0" data-b="pinned" value="${h(b.pinned)}" style="width:54px"></td>
        <td><input type="checkbox" data-b="show"${b.hidden?'':' checked'}></td></tr>`;}).join('')}</table></div>
      <div class="ga-pg">${L.length} brands · page ${page+1} of ${pages} <button type="button" data-ga="prev"${page?'':' disabled'}>‹ Prev</button><button type="button" data-ga="next"${page<pages-1?'':' disabled'}>Next ›</button></div>`;
  }
  /* Hubble "Export" CSV -> items for pp_gift_hubble_upsert (quoted fields may hold commas and new lines) */
  function csvRows(t){const R=[];let row=[],f='',qt=false;t=String(t).replace(/^\uFEFF/,'');
    for(let i=0;i<t.length;i++){const ch=t[i];
      if(qt){if(ch==='"'){if(t[i+1]==='"'){f+='"';i++;}else qt=false;}else f+=ch;}
      else if(ch==='"')qt=true;else if(ch===','){row.push(f);f='';}else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&t[i+1]==='\n')i++;row.push(f);f='';if(row.some(x=>x!==''))R.push(row);row=[];}else f+=ch;}
    row.push(f);if(row.some(x=>x!==''))R.push(row);return R;}
  function hubbleItems(text){
    const R=csvRows(text),hd=(R.shift()||[]).map(x=>x.trim()),ix=n=>hd.indexOf(n);
    const need=['ID','Name','Status','Client Discount %','User Discount %'];
    if(need.some(n=>ix(n)<0))throw new Error('This is not a Hubble catalogue export (columns '+need.join(', ')+' are needed).');
    const g=(r,n)=>{const i=ix(n);return i<0?'':String(r[i]??'').trim();},list=s=>s.split('|').map(x=>x.trim()).filter(Boolean);
    return R.map(r=>({vid:g(r,'ID'),name:g(r,'Name'),status:g(r,'Status'),product_type:g(r,'Product Type'),denom_type:g(r,'Denomination Type'),redeem:g(r,'Redemption Type'),
      client_disc:g(r,'Client Discount %'),user_disc:g(r,'User Discount %'),expiry:g(r,'Expiry (months)'),min:g(r,'Min Voucher Amount'),max:g(r,'Max Voucher Amount'),
      denoms:list(g(r,'Denominations')),categories:list(g(r,'Gift Card Categories')),how_to_use:g(r,'How To Use'),terms:g(r,'Terms & Conditions'),
      thumb:g(r,'Thumbnail URL'),logo:g(r,'Logo URL')})).filter(x=>x.vid&&x.name);
  }
  const syncMsg=r=>`${r.added} new, ${r.updated} updated, ${r.inactive} off on Hubble, ${r.missing} not in the list (hidden).${r.warn?' '+r.warn+'.':''}`;
  async function importCsv(file){
    let items;try{items=hubbleItems(await file.text());}catch(e){msg(e.message,true);return;}
    if(!items.length){msg('No brands found in this file.',true);return;}
    if(!confirm(`Import ${items.length} brands from ${file.name}? Rates, status and details will follow this file. Brands not in it will be hidden.`))return;
    msg('Importing…');const {data,error}=await api.rpc('pp_gift_hubble_upsert',{p_items:items,p_full:true,p_source:'export'});
    if(error||!data?.ok){msg(error?error.message:data?.error||'Import failed',true);return;}
    await load();msg('Imported. '+syncMsg(data));
  }
  async function syncNow(){
    msg('Syncing with Hubble…');
    try{const {data:sd}=await api.auth.getSession(),tk=sd&&sd.session&&sd.session.access_token;if(!tk){msg('Sign in again.',true);return;}
      const r=await fetch(api.supabaseUrl+'/functions/v1/gift-sdk/sync',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+tk,apikey:api.supabaseKey},body:'{}'});
      const d=await r.json().catch(()=>({}));if(!d.ok){msg('Sync failed: '+(d.error||r.status),true);return;}
      await load();msg('Synced. '+syncMsg(d));
    }catch(e){msg('Sync failed: '+e.message,true);}
  }
  function drawBrands(){
    const box=$('ppGaBrands');if(!box||!D)return;if((D.config||{}).buy_mode==='sdk'){drawSdk(box);return;}const ms=(D.methods||[]).filter(m=>m.enabled);
    let L=(D.brands||[]).filter(b=>(!q||b.name.toLowerCase().includes(q)||b.id.includes(q))&&(flt==='all'||(flt==='loss'&&isLoss(b))||(flt==='hidden'&&b.hidden)||(flt==='pinned'&&b.pinned>0)||(flt==='custom'&&b.profit_override!=null)));
    const pages=Math.max(1,Math.ceil(L.length/PER));if(page>=pages)page=pages-1;const sh=L.slice(page*PER,page*PER+PER);
    box.innerHTML=`<div class="ga-wrap" data-pa-pager><table><tr><th>Brand</th><th>Vendor %</th><th>Profit %</th>${ms.map(m=>`<th>${h(m.label)}<br>pay · our profit</th>`).join('')}<th>Own profit %</th><th>Pin</th><th>Vendor</th><th>Show</th></tr>
      ${sh.map(b=>{const best=(b.offers||[]).filter(o=>o.status==='ACTIVE')[0],cm=Object.fromEntries((b.calc||[]).map(x=>[x.method,x]));
        return `<tr data-id="${h(b.id)}" class="${isLoss(b)?'is-loss':''}${b.hidden?' is-hid':''}"><td><b>${h(b.name)}</b><br><span class="muted">${h(b.id)}${b.redeem==='OFFLINE'?' · in store':''}</span></td>
        <td>${(b.offers||[]).map(o=>`${h(o.vendor)} ${h(o.buy_disc)}%${o.status!=='ACTIVE'?' (off)':''}`).join('<br>')||'—'}</td>
        <td>${(b.calc&&b.calc[0])?h(b.calc[0].profit_pct_used):'—'}</td>
        ${ms.map(m=>{const x=cm[m.code];if(!x)return '<td>—</td>';return `<td>${x.available?R2(x.pay):'<span class="ga-neg">Not possible</span>'}<br><span class="${Number(x.profit)<0?'ga-neg':'ga-pos'}">${R2(x.profit)}</span> <span class="muted">(${h(x.saving_pct)}% off)</span></td>`;}).join('')}
        <td><input type="number" step="0.05" min="0" data-b="profit_override" value="${h(b.profit_override??'')}" placeholder="Default"></td>
        <td><input type="number" step="1" min="0" data-b="pinned" value="${h(b.pinned)}" style="width:54px"></td>
        <td><select data-b="preferred_vendor"><option value="">Best</option>${(b.offers||[]).map(o=>`<option value="${h(o.vendor)}"${b.preferred_vendor===o.vendor?' selected':''}>${h(o.vendor)}</option>`).join('')}</select></td>
        <td><input type="checkbox" data-b="show"${b.hidden?'':' checked'}></td></tr>`;}).join('')}</table></div>
      <div class="ga-pg">${L.length} brands · page ${page+1} of ${pages} <button type="button" data-ga="prev"${page?'':' disabled'}>‹ Prev</button><button type="button" data-ga="next"${page<pages-1?'':' disabled'}>Next ›</button></div>`;
  }
  async function onClick(e){
    const b=e.target.closest('[data-ga]'),f=e.target.closest('[data-ga-flt]');
    if(f){flt=f.dataset.gaFlt;page=0;draw();return;}
    if(!b)return;const k=b.dataset.ga;
    if(k==='prev'){page--;drawBrands();return;}if(k==='next'){page++;drawBrands();return;}
    if(k==='sync'){b.disabled=true;await syncNow();b.disabled=false;return;}
    if(k==='import'){$('ppGaCsv').click();return;}
    if(k==='cfg'){await save({kind:'config',default_profit_pct:$('ppGaProfit').value,ref_amount:$('ppGaRef').value});return;}
    if(k==='mode'){const v=(document.querySelector('#ppGiftAdmin [name=ppGaMode]:checked')||{}).value||'off',env=$('ppGaEnv').value;
      if(v==='sdk'&&env==='production'&&!confirm('Turn on real buying (production)? Shoppers will pay real money.'))return;
      await save({kind:'config',buy_mode:v,sdk_env:env},v==='sdk'?'Partner checkout is on. The site uses it now.':'Buying is off.');return;}
    if(k==='method'){const tr=b.closest('tr'),p={kind:'method',code:tr.dataset.code};tr.querySelectorAll('[data-f]').forEach(i=>{p[i.dataset.f]=i.type==='checkbox'?i.checked:i.value;});await save(p);return;}
    if(k==='camp'){const s=$('ppGaCS').value,en=$('ppGaCE').value,n=$('ppGaCName').value.trim();if(!n||!s||!en){msg('Festival needs a name, start and end.',true);return;}if(Date.parse(en)<=Date.parse(s)){msg('End must be after start.',true);return;}
      await save({kind:'campaign',name:n,starts_at:new Date(s).toISOString(),ends_at:new Date(en).toISOString(),profit_pct:$('ppGaCP').value||0,categories:[...$('ppGaCC').selectedOptions].map(o=>o.value),brand_ids:$('ppGaCB').value.split(',').map(x=>x.trim()).filter(Boolean)},'Festival added.');return;}
    if(k==='campdel'){if(!confirm('Delete this festival offer?'))return;await save({kind:'campaign_delete',id:b.closest('tr').dataset.id},'Deleted.');return;}
    if(k==='vend'){const c=$('ppGaVCode').value.trim().toLowerCase();if(!/^[a-z0-9_-]{2,30}$/.test(c)){msg('Vendor code: small letters/numbers, 2-30.',true);return;}await save({kind:'vendor',code:c,name:$('ppGaVName').value.trim()||c,enabled:true},'Vendor added.');return;}
  }
  async function onChange(e){
    const t=e.target;
    if(t.id==='ppGaCsv'){const f=t.files&&t.files[0];t.value='';if(f)await importCsv(f);return;}
    if(t.name==='ppGaMode'){document.querySelectorAll('#ppGiftAdmin .ga-opt').forEach(o=>o.classList.toggle('is-on',o.contains(t)));const dd=$('ppGaDesc');if(dd)dd.textContent=t.closest('.ga-opt').dataset.d||'';return;}
    if(t.matches('[data-ga-vend]')){if(!t.checked&&!confirm('Turn this vendor off? Its gift cards stop selling at once.')){t.checked=true;return;}await save({kind:'vendor',code:t.dataset.gaVend,enabled:t.checked});return;}
    if(t.matches('[data-ga-camp-on]')){await save({kind:'campaign',id:t.closest('tr').dataset.id,enabled:t.checked});return;}
    if(t.matches('[data-b]')){const id=t.closest('tr').dataset.id,f=t.dataset.b,p={kind:'brand',id};
      if(f==='show')p.hidden=!t.checked;else p[f]=t.value;await save(p);}
  }
  let tries=0;const t=setInterval(()=>{if(install()||++tries>40)clearInterval(t);},500);
})();
