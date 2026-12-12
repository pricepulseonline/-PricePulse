/* PricePulse AI-1 — Admin > Growth: "AI link compare" (needs supabase-ai-link-v1.sql + Edge Function ai-link-compare).
   Shows this month's AI spend, last links, settings (on/off, provider, models, budget, limits) and a test box. */
(function(){
  const $=id=>document.getElementById(id);
  const h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const ready=()=>typeof api!=='undefined'&&api;
  const rs=n=>'₹'+Number(n||0).toLocaleString('en-IN',{maximumFractionDigits:2});
  const t=d=>{try{return new Date(d).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});}catch(_){return '';}};
  const msg=(id,text,bad)=>{const el=$(id);if(el){el.textContent=text||'';el.style.color=bad?'#E5484D':'#5B655F';}};
  const notRun=e=>/does not exist|Could not find/i.test(String(e&&e.message||e));
  let S=null;

  function install(){
    const host=$('ppGrowthAdmin');if(!host)return false;if($('ppAiAdmin'))return true;
    const w=document.createElement('section');w.id='ppAiAdmin';w.className='pp-deals-admin-card pp-growth-card';
    w.innerHTML=`<div class="pp-deals-admin-head"><div><h2>AI link compare</h2><p class="muted">Price Check page: AI finds the same product on other stores, our server reads each store page for the price. AI prices are never shown. Over the monthly budget the site shows normal search links only.</p></div><span class="pp-deals-admin-badge">🤖 AI</span></div>
      <div id="ppAiMaster" class="pp-ai-master"></div>
      <div id="ppAiStats" class="pp-ai-stats"></div>
      <h3 class="pp-ai-h3">Where the money went</h3><div id="ppAiKinds" class="pp-ai-list"></div>
      <form id="ppAiForm" class="pp-so-form" autocomplete="off">
        <label>AI on<select name="enabled"><option value="true">On</option><option value="false">Off</option></select></label>
        <label>Main finder<select name="provider"><option value="claude">Claude</option><option value="gemini">Gemini</option></select></label>
        <label>Backup<select name="backup_provider"><option value="gemini">Gemini</option><option value="claude">Claude</option><option value="">Off</option></select></label>
        <label>Claude model<input name="model" maxlength="60"></label>
        <label>Claude bigger model<input name="fallback_model" maxlength="60" placeholder="empty = off"></label>
        <label>Gemini model<input name="gemini_model" maxlength="60"></label>
        <label>Searches per link<input name="max_searches" type="number" min="1" max="8"></label>
        <label>Cache hours<input name="cache_hours" type="number" min="1" max="168"></label>
        <label>Monthly budget ₹<input name="monthly_budget_inr" type="number" min="0" step="100"></label>
        <label>Links per visitor / day<input name="per_ip_daily" type="number" min="1" max="500"></label>
        <label>1 USD in ₹<input name="usd_inr" type="number" min="1" step="0.5"></label>
        <div class="pp-so-act"><button type="submit">Save settings</button><button type="button" class="subtle" id="ppAiClear">Clear cache</button><button type="button" class="subtle" id="ppAiReload">Refresh</button></div>
      </form><p id="ppAiMsg" class="muted" role="status"></p>
      <form id="ppAiTest" class="pp-so-form" autocomplete="off">
        <label class="wide">Test a link (costs like a normal search, not saved in cache)<input name="url" maxlength="1500" placeholder="https://www.flipkart.com/..."></label>
        <label>Category<select name="cat"><option value="">Auto</option><option value="mobiles">Mobiles</option><option value="laptops">Laptops</option><option value="electronics">Electronics</option><option value="appliances">Appliances</option><option value="fashion">Fashion</option><option value="beauty">Beauty</option><option value="home">Home</option></select></label>
        <div class="pp-so-act"><button type="submit" id="ppAiTestBtn">Run test</button></div>
      </form><div id="ppAiTestOut"></div>
      <h3 class="pp-ai-h3">Last links</h3><div id="ppAiList" class="pp-ai-list"></div>`;
    const st=document.createElement('style');
    st.textContent=`.pp-ai-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:10px 0}.pp-ai-stats div{border:1px solid #E1E6E3;border-radius:10px;padding:8px 10px;background:#FFFFFF}.pp-ai-stats b{display:block;font-size:18px}.pp-ai-stats small{color:#5B655F}.pp-ai-bar{height:6px;border-radius:9px;background:#E1E6E3;margin-top:6px;overflow:hidden}.pp-ai-bar i{display:block;height:100%;background:#148362}.pp-ai-bar i.hot{background:#E5484D}.pp-ai-h3{margin:14px 0 6px;font-size:15px}.pp-ai-master{display:flex;gap:12px;align-items:center;flex-wrap:wrap;border:2px solid #148362;border-radius:12px;padding:10px 14px;margin:10px 0;background:#EAFBF6}.pp-ai-master.off{border-color:#E5484D;background:#FDF2F3}.pp-ai-master b{font-size:16px}.pp-ai-master small{color:#5B655F;flex:1;min-width:200px}.pp-ai-master button{padding:9px 18px;border-radius:9px;border:0;font-weight:800;color:#fff;background:#E5484D;cursor:pointer}.pp-ai-master.off button{background:#148362}.pp-ai-list{overflow-x:auto}.pp-ai-list table,#ppAiTestOut table{width:100%;border-collapse:collapse;font-size:12.5px}.pp-ai-list td,.pp-ai-list th,#ppAiTestOut td,#ppAiTestOut th{border-bottom:1px solid #E1E6E3;padding:5px 6px;text-align:left;vertical-align:top}.pp-ai-list .bad{color:#E5484D}.pp-ai-url{max-width:320px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block}#ppAiTestOut{margin:6px 0 4px}#ppAiTestOut pre{white-space:pre-wrap;font-size:11.5px;background:#f6f8f7;padding:8px;border-radius:8px;max-height:220px;overflow:auto}`;
    w.appendChild(st);
    const anchor=$('ppCardRewards')||$('ppStoreOffers');if(anchor)anchor.after(w);else host.prepend(w);
    $('ppAiForm').addEventListener('submit',save);
    $('ppAiReload').addEventListener('click',load);
    $('ppAiClear').addEventListener('click',clearCache);
    $('ppAiTest').addEventListener('submit',runTest);
    document.querySelector('[data-admin-view="growth"]')?.addEventListener('click',()=>setTimeout(load,0));
    [900,2500,6000].forEach(x=>setTimeout(load,x));
    return true;
  }

  async function load(){
    if(!ready()||!$('ppAiStats'))return;
    const {data,error}=await api.rpc('pp_ai_admin_summary');
    if(error){msg('ppAiMsg',notRun(error)?'Run supabase-ai-link-v1.sql first.':error.message,true);return;}
    if(!data?.ok){msg('ppAiMsg','Admin only.',true);return;}
    S=data.settings||{};
    const f=$('ppAiForm');
    ['enabled','provider','backup_provider','model','fallback_model','gemini_model','max_searches','cache_hours','monthly_budget_inr','per_ip_daily','usd_inr'].forEach(k=>{if(f.elements[k]&&document.activeElement!==f.elements[k])f.elements[k].value=S[k]==null?'':String(S[k]);});
    const m=data.month||{},d=data.today||{},cap=Number(S.monthly_budget_inr||0),pct=cap?Math.min(100,Math.round(Number(m.rs||0)/cap*100)):0;
    const per=m.links?Number(m.rs||0)/m.links:0;
    $('ppAiStats').innerHTML=`<div><small>This month</small><b>${rs(m.rs)}</b><small>of ${rs(cap)} budget</small><div class="pp-ai-bar"><i class="${pct>=80?'hot':''}" style="width:${pct}%"></i></div></div>
      <div><small>Links this month</small><b>${m.links||0}</b><small>${m.ok||0} worked · ${m.searches||0} searches</small></div>
      <div><small>Today</small><b>${d.links||0} links</b><small>${rs(d.rs)}</small></div>
      <div><small>Cost per new link</small><b>${rs(per)}</b><small>${S.enabled===false?'AI is OFF':'AI is on'} · ${h(S.provider||'claude')}</small></div>
      <div><small>Stores with a price</small><b>${m.priced_rows||0} / ${m.rows||0}</b><small>rows read from store pages</small></div>
      <div><small>Links in cache</small><b>${data.cache||0}</b><small>re-used free for ${S.cache_hours||12} h</small></div>`;
    const on=S.enabled!==false;
    $('ppAiMaster').className='pp-ai-master'+(on?'':' off');
    $('ppAiMaster').innerHTML=`<b>${on?'AI is ON':'AI is OFF'}</b><small>${on?'Every AI call can spend money: visitors, Telegram bot, admin tests, AI fill, offers, photo search.':'Everything is stopped, admin tests too. No AI money is spent. Prices come only from the extension and our own data.'}</small><button type="button" id="ppAiMasterBtn">${on?'Turn AI OFF':'Turn AI ON'}</button>`;
    $('ppAiMasterBtn').onclick=()=>setEnabled(!on);
    const KN={compare:'Price Check (visitors)',bot:'Telegram bot',test:'Admin test button',fill:'Admin AI fill',offer:'Offer reader'};
    const bk=data.by_kind||[],tot=bk.reduce((a,r)=>({n:a.n+Number(r.all_n||0),rs:a.rs+Number(r.all_rs||0)}),{n:0,rs:0});
    $('ppAiKinds').innerHTML=bk.length?`<table><thead><tr><th>Used for</th><th>Calls (all time)</th><th>Today ₹</th><th>This month ₹</th><th>All time ₹</th></tr></thead><tbody>${bk.map(r=>`<tr><td>${h(KN[r.kind]||r.kind||'other')}</td><td>${r.all_n||0}</td><td>${rs(r.today_rs)}</td><td>${rs(r.month_rs)}</td><td>${rs(r.all_rs)}</td></tr>`).join('')}<tr><td><b>Total</b></td><td><b>${tot.n}</b></td><td><b>${rs(bk.reduce((a,r)=>a+Number(r.today_rs||0),0))}</b></td><td><b>${rs(bk.reduce((a,r)=>a+Number(r.month_rs||0),0))}</b></td><td><b>${rs(tot.rs)}</b></td></tr></tbody></table><p class="muted">This is our own estimate of every call. The real bill is in the Anthropic Console (Usage page); if the two differ a lot, tell me.</p>`:'<p class="muted">No AI calls logged yet.</p>';
    const last=data.last||[];
    $('ppAiList').innerHTML=last.length?`<table><thead><tr><th>Time</th><th>Kind</th><th>Model</th><th>Link</th><th>Stores</th><th>Priced</th><th>₹</th><th>Note</th></tr></thead><tbody>${last.map(r=>`<tr class="${r.ok?'':'bad'}"><td>${h(t(r.created_at))}</td><td>${h(r.kind||'compare')}</td><td>${h(String(r.model||'').replace(/^claude-|^gemini-/,''))}</td><td><a class="pp-ai-url" href="${h(r.url)}" target="_blank" rel="noopener" title="${h(r.url)}">${h(r.url)}</a></td><td>${r.rows||0}</td><td>${r.priced||0}</td><td>${Number(r.cost_inr||0).toFixed(2)}</td><td><small>${h(noteText(r.note))}</small></td></tr>`).join('')}</tbody></table>`:'<p class="muted">No AI links yet.</p>';
    msg('ppAiMsg','');
  }
  function noteText(n){
    if(!n)return '';
    try{const a=JSON.parse(n);if(Array.isArray(a))return a.map(x=>`${String(x.url||'').replace(/^https?:\/\/(www\.)?/,'').split('/')[0]}: ${x.why}`).join(' · ').slice(0,220);}catch(_){}
    return String(n).slice(0,220);
  }
  async function save(e){
    e.preventDefault();if(!ready())return;
    const d=Object.fromEntries(new FormData(e.target).entries());
    const p={...d};delete p.enabled;
    ['max_searches','cache_hours','per_ip_daily'].forEach(k=>{p[k]=d[k]===''?null:parseInt(d[k],10);});
    ['monthly_budget_inr','usd_inr'].forEach(k=>{p[k]=d[k]===''?null:Number(d[k]);});
    const {data,error}=await api.rpc('pp_ai_settings_save',{p});
    if(error||!data?.ok){msg('ppAiMsg',error?(notRun(error)?'Run supabase-ai-link-v1.sql first.':error.message):data?.error||'Not saved',true);return;}
    msg('ppAiMsg','Saved.');load();
  }
  async function setEnabled(v){
    if(!ready())return;
    if(v&&!confirm('Turn AI ON? Calls will start spending money again.'))return;
    const {data,error}=await api.rpc('pp_ai_settings_save',{p:{enabled:v}});
    if(error||!data?.ok){msg('ppAiMsg',error?error.message:(data?.error||'Not saved'),true);return;}
    msg('ppAiMsg',v?'AI is ON.':'AI is OFF. Everything stopped.');load();
  }
  async function clearCache(){
    if(!ready()||!confirm('Clear all saved AI results? The next visit of each link runs the AI again (costs money).'))return;
    const {data,error}=await api.rpc('pp_ai_cache_clear',{p_key:null});
    msg('ppAiMsg',error?error.message:`Cleared ${data?.deleted||0} links.`,!!error);load();
  }
  async function runTest(e){
    e.preventDefault();if(!ready())return;
    const d=Object.fromEntries(new FormData(e.target).entries());
    if(!/^https?:\/\//i.test(d.url||'')){$('ppAiTestOut').innerHTML='<p class="muted">Paste a full product link.</p>';return;}
    if(S&&S.enabled===false){$('ppAiTestOut').innerHTML='<p class="muted" style="color:#E5484D">AI is OFF. Turn it ON first (a test costs about ₹3-5).</p>';return;}
    if(!confirm('This test spends real money (about ₹3-5). Run it?'))return;
    const b=$('ppAiTestBtn');b.disabled=true;b.textContent='Running… (up to 60 s)';
    $('ppAiTestOut').innerHTML='';
    let r;
    try{r=await api.functions.invoke('ai-link-compare',{body:{url:d.url,cat:d.cat,dry:true}});}catch(err){r={error:err};}
    b.disabled=false;b.textContent='Run test';
    const res=r.data||{},err=r.error;
    if(err||!res.ok){$('ppAiTestOut').innerHTML=`<p class="muted" style="color:#E5484D">Failed: ${h(err?(err.message||err):res.error||'no answer')}${/no api key/.test(res.error||'')?' — add ANTHROPIC_API_KEY in Supabase Secrets.':''}</p>`;load();return;}
    const p=res.product||{};
    $('ppAiTestOut').innerHTML=`<p><b>${h(p.title||'')}</b> · ${h([p.brand,p.variant].filter(Boolean).join(' · '))} · ${h((p.category||[]).join(', '))} · page price ${p.price!=null?rs(p.price):'—'} · ${h(res.provider||'')} · ${rs(res.cost_inr)} · ${(res.usages||[]).reduce((a,u)=>a+(u.searches||0),0)} searches</p>
      <table><thead><tr><th>Store</th><th>Price</th><th>MRP</th><th>Link</th></tr></thead><tbody>${(res.rows||[]).map(x=>`<tr><td>${h(x.store)}</td><td>${x.price!=null?rs(x.price):'not read'}</td><td>${x.mrp!=null?rs(x.mrp):''}</td><td><a class="pp-ai-url" href="${h(x.url)}" target="_blank" rel="noopener">${h(x.url)}</a></td></tr>`).join('')||'<tr><td colspan="4">No other store found.</td></tr>'}</tbody></table>
      ${(res.dropped||[]).length?`<p class="muted">Dropped: ${h(noteText(JSON.stringify(res.dropped)))}</p>`:''}`;
    load();
  }

  /* ---------- AI fill (B): "AI fill" button next to "Fill" in the Add / Edit Product dialog ----------
     Fills only EMPTY fields (name, model, identity key, variant, brand, category, photo) and shows specs + highlights to check.
     The admin still checks everything and presses Save. AI never fills a price. */
  function installFill(){
    const box=$('ppXfBox'),go=$('ppXfGo');if(!box||!go)return false;if($('ppAiFillGo'))return true;
    const b=document.createElement('button');b.type='button';b.id='ppAiFillGo';b.textContent='AI fill';b.title='Read the page / web with AI and fill empty fields';b.className='subtle';
    go.after(b);
    const o=document.createElement('div');o.id='ppAiFillOut';o.className='pp-ai-fill';box.appendChild(o);
    b.addEventListener('click',aiFill);
    $('productDialog')?.addEventListener('close',()=>{o.innerHTML='';});
    if(!$('ppAiFillStyle')){const st=document.createElement('style');st.id='ppAiFillStyle';st.textContent='.pp-ai-fill{margin-top:6px}.pp-ai-fill table{width:100%;border-collapse:collapse;font-size:12px;margin-top:4px}.pp-ai-fill td{border-bottom:1px solid #F8E9CA;padding:3px 5px;vertical-align:top}.pp-ai-fill td:first-child{color:#5B655F;width:38%}.pp-ai-fill ul{margin:4px 0 0 18px;font-size:12px}.pp-ai-fill .note{font-size:12px;color:#5B655F}';document.head.appendChild(st);}
    return true;
  }
  async function aiFill(){
    const f=$('productForm'),url=($('ppXfUrl')?.value||'').trim(),o=$('ppAiFillOut'),b=$('ppAiFillGo');
    const say=(t,bad)=>{o.innerHTML=`<p class="note"${bad?' style="color:#E5484D"':''}>${h(t)}</p>`;};
    if(!/^https:\/\//i.test(url)){say('Paste the full product address (starts with https://) in the box first.',true);return;}
    if(!ready()){say('Sign in with an admin account first.',true);return;}
    b.disabled=true;b.textContent='AI reading…';say('Reading the page with AI (10-40 s)…');
    let r;try{r=await api.functions.invoke('ai-link-compare',{body:{url,mode:'fill'}});}catch(e){r={error:e};}
    b.disabled=false;b.textContent='AI fill';
    const res=r.data||{};
    if(r.error||!res.ok){const e=String(r.error?.message||res.error||'no answer');say('AI fill failed: '+e+(/admin/.test(e)?' (sign in as admin)':/no api key/.test(e)?' (add ANTHROPIC_API_KEY or GEMINI_API_KEY in Supabase Secrets)':/budget/.test(e)?' (monthly AI budget used up)':''),true);return;}
    const d=res.fill||{},done=[],skipped=[];
    const put=(name,val,label)=>{const el=f.elements[name];if(!el||val==null||String(val).trim()==='')return;if(String(el.value||'').trim()){if(String(el.value).trim()!==String(val).trim())skipped.push(label);return;}el.value=String(val).trim();el.classList.add('pp-xf-filled');el.dispatchEvent(new Event('input',{bubbles:true}));done.push(label);};
    const pick=(name,want,label)=>{const sel=f.elements[name];if(!sel||!want||sel.dataset.ppUser==='1')return;const w=String(want).toLowerCase().replace(/[^a-z0-9]/g,'');const opt=[...sel.options].find(x=>x.value&&(x.value.toLowerCase().replace(/[^a-z0-9]/g,'')===w||x.textContent.toLowerCase().replace(/[^a-z0-9]/g,'')===w));if(!opt){skipped.push(label+' "'+want+'" (not in the list)');return;}if(sel.value===opt.value)return;sel.value=opt.value;sel.classList.add('pp-xf-filled');sel.dispatchEvent(new Event('change',{bubbles:true}));done.push(label);};
    put('name',d.name,'Name');put('model_code',d.model,'Model / SKU');put('variant',d.variant,'Variant');
    put('identity_key',[d.brand,d.model,d.variant].filter(Boolean).join(' ').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80),'Identity key');
    if(d.image)put('image_url',d.image,'Photo');
    pick('brand_slug',d.brand,'Brand');pick('category',d.category,'Category');
    const specs=Object.entries(d.specs||{});
    o.innerHTML=`<p class="note">AI (${h(res.provider||'')}, from the ${h(res.source||'page')}, ${rs(res.cost_inr)}): ${done.length?'filled '+h(done.join(', ')):'nothing new to fill'}${skipped.length?' · kept yours: '+h(skipped.join(', ')):''}. Check every field before Save. Prices are never filled by AI.</p>
      ${d.mrp?`<p class="note">MRP on the page: ${rs(d.mrp)}</p>`:''}
      ${(d.highlights||[]).length?`<ul>${d.highlights.map(x=>`<li>${h(x)}</li>`).join('')}</ul>`:''}
      ${specs.length?`<details><summary class="note">Specs found (${specs.length})</summary><table>${specs.map(([k,v])=>`<tr><td>${h(k)}</td><td>${h(v)}</td></tr>`).join('')}</table></details>`:''}`;
  }

  /* ---------- AI read offer text (B): above the "Store offers" form ----------
     Paste a bank / coupon offer text -> AI splits it into offers -> "Use" fills the form. Numbers not written in the text are dropped.
     Admin checks and presses "Add offer" (nothing is saved by the AI). */
  let aiOffers=[];
  function installOffer(){
    const f=$('ppSoForm');if(!f)return false;if($('ppAiOffer'))return true;
    const box=document.createElement('div');box.id='ppAiOffer';box.className='pp-ai-offer';
    box.innerHTML=`<label>AI read offer text <span class="muted">(paste from the bank / store page, then check the form)</span><textarea id="ppAiOfferText" rows="3" maxlength="4000" placeholder="e.g. 10% Instant Discount up to ₹1,500 on HDFC Bank Credit Cards, min order ₹5,000. Valid till 30 Nov."></textarea></label><div class="pp-so-act"><button type="button" id="ppAiOfferGo" class="subtle">AI read</button></div><div id="ppAiOfferOut"></div>`;
    f.before(box);
    if(!$('ppAiOfferStyle')){const st=document.createElement('style');st.id='ppAiOfferStyle';st.textContent='.pp-ai-offer{padding:10px 12px;border:1px dashed #E8B954;border-radius:12px;background:#FFF6DF;margin:8px 0}.pp-ai-offer textarea{width:100%;box-sizing:border-box;font:inherit}.pp-ai-offer .row{display:flex;gap:8px;align-items:center;border-bottom:1px solid #F8E9CA;padding:5px 0;font-size:12.5px}.pp-ai-offer .row span{flex:1}';document.head.appendChild(st);}
    $('ppAiOfferGo').addEventListener('click',readOffer);
    $('ppAiOfferOut').addEventListener('click',e=>{const b=e.target.closest('[data-use]');if(b)useOffer(aiOffers[Number(b.dataset.use)]);});
    return true;
  }
  async function readOffer(){
    const text=($('ppAiOfferText').value||'').trim(),o=$('ppAiOfferOut'),b=$('ppAiOfferGo');
    if(text.length<8){o.innerHTML='<p class="muted">Paste the offer text first.</p>';return;}
    if(!ready()){o.innerHTML='<p class="muted" style="color:#E5484D">Sign in with an admin account first.</p>';return;}
    b.disabled=true;b.textContent='AI reading…';o.innerHTML='';
    let r;try{r=await api.functions.invoke('ai-link-compare',{body:{mode:'offer',text}});}catch(e){r={error:e};}
    b.disabled=false;b.textContent='AI read';
    const res=r.data||{};
    if(r.error||!res.ok){o.innerHTML=`<p class="muted" style="color:#E5484D">AI read failed: ${h(r.error?.message||res.error||'no answer')}</p>`;return;}
    aiOffers=res.offers||[];
    if(!aiOffers.length){o.innerHTML='<p class="muted">No offer found in this text.</p>';return;}
    const line=x=>[x.pct?x.pct+'%':'',x.flat?'₹'+x.flat+' off':'',x.cap?'max ₹'+x.cap:'',x.min_order?'min ₹'+x.min_order:'',x.code?'code '+x.code:'',x.bank,x.valid_till?'till '+x.valid_till:'',x.store,x.category].filter(Boolean).join(' · ');
    o.innerHTML=`<p class="muted">AI found ${aiOffers.length} offer${aiOffers.length>1?'s':''} (${rs(res.cost_inr)}). Press Use, check the form, then Add offer.</p>`+aiOffers.map((x,i)=>`<div class="row"><span><b>${h(x.title||x.kind)}</b><br><small>${h(x.kind)} · ${h(line(x))}</small></span><button type="button" class="subtle" data-use="${i}">Use</button></div>`).join('');
    if(aiOffers.length===1)useOffer(aiOffers[0]);
  }
  function useOffer(x){
    const f=$('ppSoForm');if(!f||!x)return;
    const set=(n,v)=>{const el=f.elements[n];if(!el)return;if(el.tagName==='SELECT'){if(v==null||v===''||![...el.options].some(o=>o.value===v))return;el.value=v;}else el.value=v==null?'':String(v);el.classList.add('pp-xf-filled');};
    set('store',x.store);set('kind',x.kind);set('category',x.category||'');
    ['title','bank','code','pct','flat','cap','min_order','valid_till'].forEach(k=>set(k,x[k]));
    f.scrollIntoView({behavior:'smooth',block:'center'});
  }

  /* ---------- G / H / I (4 Dec 2026): "📣 Social posts" (Admin > Growth) — no AI, no cost, only Admin-verified prices ----------
     Linked to: pp_retailer_prices (fresh published in-stock = best store + next store) + pp_retailer_price_history (same rows as the
     product page -> Deal Score + "lowest in N days" + price chart) + product photo (same as the site). Posters = ppKit.poster
     (brand-logo-normalizer.js), the same painter as the site "Share" button, so every format shares one look.
     7 formats, one per weekday (Admin can switch): Mon single, Tue two picks, Wed top 3, Thu price chart, Fri top 5 carousel,
     Sat store battle, Sun store day. A format with too little data today is switched off (never padded).
     Tabs: Instagram (post 4:5 + story 9:16 + caption), WhatsApp (top 5 text), Reel (hooks + script). */
  const SO={list:[],all:[],sel:null,tab:'ig',lang:'english',more:false,cv:{},fmt:null,mir:{},bad:new Set()};
  const SO_SHOW=9;
  const SO_FMT=[['single','Single'],['duo','Two picks'],['trio','Top 3'],['chart','Price chart'],['top5','Top 5'],['battle','Store battle'],['store','Store day']];
  const SO_DAY=['store','single','duo','trio','chart','top5','battle']; /* Sun..Sat (IST) */
  const SO_TT={appliances:'appliance',home:'home',beauty:'beauty',electronics:'gadget',mobiles:'phone',laptops:'laptop',watches:'watch',fashion:'fashion'};
  function installSocial(){
    const host=$('ppGrowthAdmin');if(!host||!window.ppKit)return false;if($('ppSoAdmin'))return true;
    const w=document.createElement('section');w.id='ppSoAdmin';w.className='pp-deals-admin-card pp-growth-card';
    w.innerHTML=`<div class="pp-deals-admin-head"><div><h2>Social posts</h2><p class="muted">Instagram post + story, WhatsApp channel text and Reel hooks from verified prices only. Pick a format and a deal, download, copy, post it yourself.</p><p class="muted pp-sx-link">Linked to: verified store prices + price history (same as the product page) · every poster is the same design as the site "Share" poster · one format per weekday.</p></div><span class="pp-deals-admin-badge">📣 SOCIAL</span></div>
      <div class="pp-sx-top"><div class="pp-sx-tabs" role="tablist"><button type="button" data-sx-tab="ig" class="on">Instagram</button><button type="button" data-sx-tab="wa">WhatsApp</button><button type="button" data-sx-tab="reel">Reel</button></div>
        <div class="pp-sx-tabs pp-sx-lang"><button type="button" data-sx-lang="english" class="on">English</button><button type="button" data-sx-lang="hinglish">Hinglish</button></div></div>
      <div class="pp-sx-fmts" id="ppSxFmts"></div>
      <div class="pp-sx-find"><h3>Today's best deals <small>(verified)</small></h3><input id="ppSxFind" placeholder="Search any product" autocomplete="off"><button type="button" id="ppSxReload" class="subtle">Refresh</button></div>
      <p class="muted pp-sx-hint" id="ppSxHint"></p>
      <div id="ppSxList" class="pp-sx-list"><p class="muted">Loading verified prices…</p></div>
      <div id="ppSxMore"></div>
      <div id="ppSxIg" class="pp-sx-pane" hidden>
        <div class="pp-sx-pics"><figure><figcaption id="ppSxPostCap">Post 4:5</figcaption><div id="ppSxPost" class="pp-sx-pic"></div></figure><figure><figcaption>Story / Status 9:16</figcaption><div id="ppSxStory" class="pp-sx-pic"></div></figure>
          <div class="pp-sx-cap"><label>Caption<textarea id="ppSxCap" rows="11"></textarea></label>
          <div class="pp-sx-btns"><button type="button" class="pp-sx-gold" data-sx-dl="post" id="ppSxDlPost">Download post</button><button type="button" class="pp-sx-gold" data-sx-dl="story">Download story</button><button type="button" class="pp-sx-soft" data-sx-copy="ppSxCap">Copy caption</button></div></div></div>
        <div id="ppSxSlides" class="pp-sx-slides" hidden></div><p class="pp-sx-tip">Click any picture to see it full size.</p>
        <div class="pp-sx-pub"><b>Post now to</b><label><input type="checkbox" data-pub="ig" checked> Instagram</label><label><input type="checkbox" data-pub="fb" checked> Facebook</label><label><input type="checkbox" data-pub="tg" checked> Telegram</label><button type="button" class="pp-sx-gold" data-sx-pub="post">Post now</button><button type="button" class="pp-sx-soft" data-sx-pub="story">Post story now</button></div><p class="muted pp-sx-pubmsg" id="ppSxPubMsg"></p></div>
      <div id="ppSxWa" class="pp-sx-pane" hidden><label>WhatsApp channel · top 5<textarea id="ppSxWaText" rows="16"></textarea></label><div class="pp-sx-btns"><button type="button" class="pp-sx-soft" data-sx-copy="ppSxWaText">Copy text</button></div></div>
      <div id="ppSxReel" class="pp-sx-pane" hidden><label>Reel hooks + script<textarea id="ppSxReelText" rows="16"></textarea></label><div class="pp-sx-btns"><button type="button" class="pp-sx-soft" data-sx-copy="ppSxReelText">Copy text</button></div></div>
      <p id="ppSxMsg" class="muted" role="status"></p>
      <div class="pp-sx-auto"><div class="pp-sx-ahead"><div><h3>⏱ Auto posting</h3><p class="muted">The day's posts are planned when the Admin is opened (any device, once a day). They go out at their times even if the Admin is closed. Before each post the prices are checked again: changed price = not posted.</p></div><label class="pp-sx-sw" id="ppSxSw"><input type="checkbox" id="ppSxAutoOn" role="switch"><span class="pp-sx-track"><i></i></span><b id="ppSxAutoTxt">Auto posting OFF</b></label></div>
        <div class="pp-sx-plats"><label><input type="checkbox" id="ppSxOnIg"> Instagram</label><label><input type="checkbox" id="ppSxOnFb"> Facebook Page</label><label><input type="checkbox" id="ppSxOnTg"> Telegram</label><span class="muted" id="ppSxLink"></span></div>
        <div id="ppSxSched" class="pp-sx-sched"></div>
        <div class="pp-sx-btns"><button type="button" class="pp-sx-soft" id="ppSxAddRow">+ Add a time</button><button type="button" class="pp-sx-gold" id="ppSxSave">Save</button><button type="button" class="pp-sx-soft" id="ppSxPlan">Plan today now</button></div>
        <p class="muted" id="ppSxAutoMsg"></p><h3 class="pp-sx-qh">Today's posts</h3><div id="ppSxQueue" class="pp-sx-queue"></div><div id="ppSxQMore"></div></div>`;
    const st=document.createElement('style');
    st.textContent=`.pp-sx-link{font-size:12px;margin-top:4px}.pp-sx-top{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:12px 0}
.pp-sx-tabs{display:inline-flex;flex-wrap:wrap;gap:4px;background:#EAFBF6;border-radius:999px;padding:4px}.pp-sx-tabs button{border:0;background:transparent;color:#148362;border-radius:999px;padding:8px 16px;font:800 14px Manrope,system-ui,sans-serif;cursor:pointer;box-shadow:none}.pp-sx-tabs button.on{background:#148362;color:#fff}
.pp-sx-fmts{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}.pp-sx-fmts button{border:1px solid #E1E6E3;background:#fff;color:#10211B;border-radius:999px;padding:7px 14px;font:800 13px Manrope,system-ui,sans-serif;cursor:pointer;box-shadow:none}.pp-sx-fmts button.on{background:#EAFBF6;border-color:#18D49D;color:#148362}.pp-sx-fmts button:disabled{opacity:.45;cursor:not-allowed}.pp-sx-fmts small{color:#8A6514;font-weight:800;margin-left:4px}
.pp-sx-find{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:6px 0 4px}.pp-sx-find h3{margin:0 auto 0 0;font:800 15px Manrope,system-ui,sans-serif}.pp-sx-find h3 small{color:#5B655F;font-weight:700}.pp-sx-find input{flex:0 1 260px;min-width:160px}.pp-sx-hint{font-size:12px;margin:0 0 8px}
.pp-sx-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:8px}.pp-sx-it{display:flex;gap:10px;align-items:center;text-align:left;border:1px solid #E1E6E3;border-radius:14px;padding:8px;background:#fff;cursor:pointer;font:inherit;color:#10211B;box-shadow:none}.pp-sx-it:hover{border-color:#18D49D}.pp-sx-it.on{background:#EAFBF6;border-color:#18D49D}
.pp-sx-it img,.pp-sx-it i{width:44px;height:44px;flex:none;object-fit:contain;background:#fff;border-radius:8px}.pp-sx-it b{display:block;font-size:13px;line-height:1.25;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.pp-sx-it small{display:block;color:#5B655F;font-size:12px;margin-top:2px}.pp-sx-it em{font-style:normal;color:#148362;font-weight:800}
#ppSxMore{text-align:center;margin:8px 0}.pp-sx-pane{margin-top:14px;border-top:1px solid #E1E6E3;padding-top:14px}.pp-sx-pane label{display:block;font:800 13px Manrope,system-ui,sans-serif}.pp-sx-pane textarea{display:block;width:100%;box-sizing:border-box;margin-top:6px;border:1px solid #E1E6E3;border-radius:14px;padding:10px;font:13px/1.5 Manrope,system-ui,sans-serif;resize:vertical}
.pp-sx-pics{display:grid;grid-template-columns:auto auto minmax(240px,1fr);gap:16px;align-items:start}.pp-sx-pics figure{margin:0}.pp-sx-pics figcaption{font:800 13px Manrope,system-ui,sans-serif;margin-bottom:6px}.pp-sx-pic{height:300px;display:flex;align-items:center}.pp-sx-pic canvas{height:300px;width:auto;display:block;border-radius:10px}
.pp-sx-slides{display:flex;gap:8px;overflow-x:auto;margin-top:12px;padding-bottom:4px}.pp-sx-slides canvas{height:160px;width:auto;border-radius:8px;flex:none}
.pp-sx-pic canvas,.pp-sx-slides canvas{cursor:zoom-in;transition:transform .15s}.pp-sx-pic canvas:hover,.pp-sx-slides canvas:hover{transform:scale(1.02)}.pp-sx-tip{font:700 12px Manrope,system-ui,sans-serif;color:#5B655F;margin:8px 0 0}
.pp-sx-view{position:fixed;inset:0;z-index:9999;background:rgba(16,33,27,.9);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:16px}.pp-sx-view canvas{max-height:calc(100vh - 110px);max-width:calc(100vw - 140px);width:auto;height:auto;border-radius:14px;box-shadow:0 20px 60px rgba(0,0,0,.5)}
.pp-sx-vrow{display:flex;align-items:center;gap:16px}.pp-sx-vnav{width:52px;height:52px;border-radius:50%;border:0;background:#fff;color:#10211B;font:900 24px Manrope,system-ui,sans-serif;cursor:pointer;flex:none}.pp-sx-vnav:disabled{opacity:.3;cursor:default}.pp-sx-vbar{display:flex;align-items:center;gap:10px;color:#fff;font:800 14px Manrope,system-ui,sans-serif}.pp-sx-vbar button{border:0;border-radius:999px;padding:10px 16px;font:800 14px Manrope,system-ui,sans-serif;cursor:pointer}.pp-sx-vx{position:fixed;top:14px;right:18px;width:44px;height:44px;border-radius:50%;border:0;background:rgba(255,255,255,.14);color:#fff;font:900 24px system-ui;cursor:pointer}
.pp-sx-btns{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.pp-sx-btns button{border:0;border-radius:999px;padding:10px 16px;font:800 14px Manrope,system-ui,sans-serif;cursor:pointer}.pp-sx-gold{background:linear-gradient(90deg,#E8B954,#E8B954);color:#2A1E05}.pp-sx-soft{background:#EAFBF6;color:#148362}
.pp-sx-pub{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-top:12px;padding:10px 12px;border:1px solid #E1E6E3;border-radius:14px;background:#FFFFFF;font:700 13px Manrope,system-ui,sans-serif}.pp-sx-pub label{display:flex;gap:5px;align-items:center}.pp-sx-pub button{border:0;border-radius:999px;padding:9px 14px;font:800 13px Manrope,system-ui,sans-serif;cursor:pointer}.pp-sx-pubmsg{font-size:12px;margin:6px 0 0}
.pp-sx-auto{margin-top:16px;border-top:1px solid #E1E6E3;padding-top:14px}.pp-sx-ahead{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}.pp-sx-ahead h3,.pp-sx-qh{margin:0;font:800 15px Manrope,system-ui,sans-serif}.pp-sx-qh{margin-top:14px}.pp-sx-ahead p{font-size:12px;margin:4px 0 0;max-width:640px}.pp-sx-sw{position:relative;display:flex;gap:10px;align-items:center;padding:8px 16px 8px 8px;border:1px solid #E1E6E3;border-radius:999px;background:#F6F8F7;cursor:pointer;white-space:nowrap;transition:background .2s,border-color .2s}.pp-sx-sw input{position:absolute;opacity:0;pointer-events:none}.pp-sx-track{position:relative;width:56px;height:32px;border-radius:999px;background:#B8C5BE;transition:background .2s;flex:none}.pp-sx-track i{position:absolute;top:4px;left:4px;width:24px;height:24px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.25);transition:left .2s}.pp-sx-sw b{font:800 15px Manrope,system-ui,sans-serif;color:#5B655F}.pp-sx-sw.is-on{background:#EAFBF6;border-color:#18D49D}.pp-sx-sw.is-on .pp-sx-track{background:#148362}.pp-sx-sw.is-on .pp-sx-track i{left:28px}.pp-sx-sw.is-on b{color:#148362}.pp-sx-sw input:focus-visible+.pp-sx-track{outline:2px solid #148362;outline-offset:2px}
.pp-sx-plats{display:flex;flex-wrap:wrap;gap:14px;align-items:center;margin:10px 0;font:700 13px Manrope,system-ui,sans-serif}.pp-sx-plats label{display:flex;gap:5px;align-items:center}.pp-sx-sched{display:grid;gap:6px}.pp-sx-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;border:1px solid #E1E6E3;border-radius:12px;padding:8px 10px;font:700 13px Manrope,system-ui,sans-serif}.pp-sx-row input[type=time],.pp-sx-row select{font:inherit}.pp-sx-row label{display:flex;gap:4px;align-items:center}.pp-sx-row .pp-sx-x{margin-left:auto;border:0;background:none;color:#E5484D;font-size:18px;cursor:pointer}
.pp-sx-queue{display:grid;gap:6px;margin-top:8px}.pp-sx-q{display:flex;flex-wrap:wrap;gap:10px;align-items:center;border:1px solid #E1E6E3;border-radius:12px;padding:8px 10px;font:600 13px Manrope,system-ui,sans-serif}.pp-sx-q b{min-width:52px}.pp-sx-q img{width:34px;height:42px;object-fit:cover;border-radius:6px}.pp-sx-q em{font-style:normal;font-weight:800}.pp-sx-q .is-done{color:#148362}.pp-sx-q .is-failed,.pp-sx-q .is-skipped{color:#E5484D}.pp-sx-q small{color:#5B655F;flex-basis:100%}
@media(max-width:820px){.pp-sx-pics{grid-template-columns:1fr 1fr}.pp-sx-cap{grid-column:1/-1}.pp-sx-pic,.pp-sx-pic canvas{height:auto;width:100%}}`;
    w.appendChild(st);
    const anchor=$('ppAiAdmin');if(anchor)anchor.after(w);else host.appendChild(w);
    w.addEventListener('click',e=>{
      const pv=e.target.closest('.pp-sx-pic canvas,.pp-sx-slides canvas');if(pv)return soView(pv);
      const t=e.target.closest('[data-sx-tab]');if(t)return soTab(t.dataset.sxTab);
      const l=e.target.closest('[data-sx-lang]');if(l){SO.lang=l.dataset.sxLang;w.querySelectorAll('[data-sx-lang]').forEach(b=>b.classList.toggle('on',b===l));return soText();}
      const f=e.target.closest('[data-sx-fmt]');if(f&&!f.disabled){SO.fmt=f.dataset.sxFmt;SO.sel=null;soFmts();soList();return;}
      const it=e.target.closest('[data-sx]');if(it)return soPick(SO.list[Number(it.dataset.sx)]);
      if(e.target.closest('#ppSxMoreBtn')){SO.more=!SO.more;return soList();}
      const d=e.target.closest('[data-sx-dl]');if(d)return soDownload(d.dataset.sxDl);
      const c=e.target.closest('[data-sx-copy]');if(c)return soCopy(c.dataset.sxCopy);
      const pb=e.target.closest('[data-sx-pub]');if(pb)return soPostNow(pb.dataset.sxPub,pb);
      const rx=e.target.closest('.pp-sx-x');if(rx){rx.closest('.pp-sx-row').remove();return;}
      const cq=e.target.closest('[data-sx-cancel]');if(cq)return soCancel(cq.dataset.sxCancel);
      if(e.target.closest('#ppSxQMoreBtn')){SO.qmore=!SO.qmore;return soQueue();}
    });
    $('ppSxReload').addEventListener('click',()=>soLoad(true));
    $('ppSxAddRow').addEventListener('click',()=>$('ppSxSched').insertAdjacentHTML('beforeend',soRowHTML({time:'12:00',fmt:'day',kind:'post',platforms:['ig','fb','tg']})));
    $('ppSxSave').addEventListener('click',soSaveSettings);
    $('ppSxAutoOn').addEventListener('change',async()=>{soSwPaint();await soSaveSettings();if($('ppSxAutoOn').checked){msg('ppSxAutoMsg','Auto posting is ON. Planning today…');soAutoPlan(false);}else msg('ppSxAutoMsg','Auto posting is OFF. Planned posts will not go out.');});
    $('ppSxPlan').addEventListener('click',()=>soAutoPlan(true));
    let ft=0;$('ppSxFind').addEventListener('input',()=>{clearTimeout(ft);ft=setTimeout(soList,250);});
    document.querySelector('[data-admin-view="growth"]')?.addEventListener('click',()=>soLoad());
    setTimeout(()=>soLoad(),1500);
    return true;
  }
  const soSay=(t,bad)=>msg('ppSxMsg',t,bad);
  const soDay=()=>new Date().toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short'});
  const soTag=s=>String(s||'').replace(/[^A-Za-z0-9]/g,'');
  const soGood=()=>SO.all.filter(x=>x.gap||x.days||x.score>=60);
  const soMulti=()=>SO.all.filter(x=>x.priced>=2);
  /* 6 Dec 2026: ALL verified rows of the last 30 days, page by page (max 1000 per call) - same history the site and the extension use, so the
     Deal Score on a post equals the product page (before: only the newest 2000 rows of all products, older checks were cut) */
  async function soHistory(since){let data=[];for(let f=0;f<20000;f+=1000){const r=await api.from('pp_retailer_price_history').select('product_id,retailer,price,availability,checked_at,source').eq('display_permitted',true).gte('checked_at',since).order('checked_at',{ascending:false}).order('id',{ascending:false}).range(f,f+999);if(r.error)return data.length?{data}:r;data=data.concat(r.data||[]);if(!r.data||r.data.length<1000)break;}return {data};}
  let soBusy=null;
  async function soLoad(force){
    if(!ready())return;if(SO.all.length&&!force)return;if(soBusy)return soBusy;
    soBusy=(async()=>{
      const now=new Date().toISOString(),since=new Date(Date.now()-30*864e5).toISOString();
      /* same reads as the site: catalog photo fields, fresh published prices, 30-day history (display_permitted, newest 2000), photo copies */
      const [P,R,Hh,Mi]=await Promise.all([
        api.from('pp_catalog_products').select('product_id,name,category,image_url,live_image_url,metadata,status').in('status',['active','tracking']).limit(1000),
        api.from('pp_retailer_prices').select('product_id,retailer,price,availability,published,expires_at').eq('published',true).gt('expires_at',now).limit(5000),
        soHistory(since),
        api.rpc('pp_image_mirror_map')]);
      const err=P.error||R.error||Hh.error;if(err){$('ppSxList').innerHTML=`<p class="muted" style="color:#E5484D">${h(err.message)}</p>`;return;}
      SO.mir=(!Mi.error&&Mi.data&&Mi.data.m)||{};SO.bad=new Set((!Mi.error&&Mi.data&&Mi.data.x)||[]);
      const cur={};for(const r of R.data||[]){if(r.availability!=='in_stock'||!(Number(r.price)>0))continue;const m=cur[r.product_id]||(cur[r.product_id]={});const p=Number(r.price);if(!(m[r.retailer]<=p))m[r.retailer]=p;}
      const hist={};for(const x of Hh.data||[]){if(!(Number(x.price)>0))continue;(hist[x.product_id]||(hist[x.product_id]=[])).push({retailer:x.retailer,price:Number(x.price),availability:x.availability,checkedAt:x.checked_at,source:x.source});}
      SO.all=(P.data||[]).filter(p=>cur[p.product_id]).map(p=>{
        const st=Object.entries(cur[p.product_id]).sort((a,b)=>a[1]-b[1]),[store,price]=st[0],nx=st.find(([,v])=>v>price);
        const series=ppKit.lowest(ppKit.snapshots(hist[p.product_id]||[])),da=ppKit.deal(series,price,st.length);
        const d={id:p.product_id,name:p.name,cat:p.category||'',store,price,priced:st.length,next:nx?nx[1]:0,nextStore:nx?nx[0]:'',series,
          score:da?da.score:0,scoreLabel:da?da.label:'',tint:ppKit.colorOf(store),photo:soPhoto(p)};
        d.gap=ppKit.poster.gapOf(d);d.days=ppKit.lowDays(series,price);
        const first=series[0]?.price||price;d.drop=d.days&&series.length>=3?Math.max(0,Math.round(first-price)):0;
        d.rank=(d.score||0)+(d.gap?20+Math.min(30,d.gap/price*100):0)+(d.days?15:0);return d;
      }).sort((a,b)=>b.rank-a.rank);
      if(!SO.fmt){const day=SO_DAY[new Date(Date.now()+5.5*36e5).getUTCDay()];SO.fmt=soCan(day)?day:'single';}
      soFmts();soList();soText();
      soStatus().then(()=>soAutoPlan(false));
    })().finally(()=>{soBusy=null;});
    return soBusy;
  }
  /* product photo = the site's main photo: curated primary > live photo > catalog photo, then our own copy (pp_image_mirror) */
  function soPhoto(p){const si=p.metadata&&p.metadata.site_images||{};const u=String((si.mode==='curated'&&si.primary&&si.primary.url)||p.live_image_url||p.image_url||'').trim();return u?(SO.mir[u]||u):'';}
  async function soPhotoFor(x){
    if(x.photo)return x.photo;if(x.photo2!==undefined)return x.photo2;
    /* no catalog photo: first good store photo from the product details (same list as the gallery) */
    const r=await api.rpc('pp_ext_details_public',{p_product_id:x.id}).then(v=>v,e=>({error:e}));
    const imgs=(r.data&&Array.isArray(r.data.images)?r.data.images:[]).filter(u=>/^https:\/\//.test(u)&&!SO.bad.has(u)).map(u=>SO.mir[u]||u);
    x.photo2=imgs[0]||'';return x.photo2;
  }
  /* ---- which products each format uses (only real deals; a format without enough data is off today) ---- */
  const soChartOk=x=>x.drop>=Math.max(500,x.price*.02);
  function soPlan(fmt,anchor){
    const good=soGood(),multi=soMulti();
    if(fmt==='single'){const x=anchor||good[0];return x?{items:[x]}:null;}
    if(fmt==='chart'){const ok=SO.all.filter(soChartOk).sort((a,b)=>b.drop/b.price-a.drop/a.price);const x=anchor&&soChartOk(anchor)?anchor:ok[0];return x?{items:[x]}:null;}
    if(fmt==='duo'){
      const near=(a,pool)=>pool.filter(b=>b!==a&&Math.max(a.price,b.price)/Math.min(a.price,b.price)<1.6).sort((p,q)=>Math.abs(p.price-a.price)-Math.abs(q.price-a.price))[0];
      if(anchor){const b=near(anchor,good.filter(x=>x.cat===anchor.cat))||near(anchor,good);return b?{items:[anchor,b]}:null;}
      for(const a of good){const b=near(a,good.filter(x=>x.cat===a.cat));if(b)return {items:[a,b]};}return null;}
    if(fmt==='trio'){const cats={};good.forEach(x=>(cats[x.cat]||(cats[x.cat]=[])).push(x));
      const cat=anchor&&(cats[anchor.cat]||[]).length>=3?anchor.cat:Object.keys(cats).sort((a,b)=>cats[b].length-cats[a].length)[0];
      const l=cat?cats[cat]:[];if(l.length<3)return null;const items=anchor&&anchor.cat===cat?[anchor,...l.filter(x=>x!==anchor)].slice(0,3):l.slice(0,3);
      return {items,title:SO_TT[cat]||'top'};}
    if(fmt==='top5'){const l=good.slice(0,5);return l.length>=3?{items:l}:null;}
    if(fmt==='battle'){const wns={};multi.forEach(x=>wns[x.store]=(wns[x.store]||0)+1);const rows=Object.entries(wns).map(([store,wins])=>({store,wins})).sort((a,b)=>b.wins-a.wins);
      return multi.length>=5&&rows.length>=2?{items:[],stats:{total:multi.length,rows}}:null;}
    if(fmt==='store'){const wns={};multi.forEach(x=>wns[x.store]=(wns[x.store]||0)+1);
      const s=anchor&&wns[anchor.store]>=2?anchor.store:Object.keys(wns).sort((a,b)=>wns[b]-wns[a])[0];
      const l=multi.filter(x=>x.store===s).sort((a,b)=>b.gap/b.price-a.gap/a.price);return l.length>=2?{items:l,store:s}:null;}
    return null;
  }
  const soCan=f=>!!soPlan(f);
  function soFmts(){
    const day=SO_DAY[new Date(Date.now()+5.5*36e5).getUTCDay()];
    $('ppSxFmts').innerHTML=SO_FMT.map(([k,t])=>`<button type="button" data-sx-fmt="${k}" class="${SO.fmt===k?'on':''}"${SO.all.length&&!soCan(k)?' disabled title="Not enough verified data today"':''}>${t}${k===day?'<small>today</small>':''}</button>`).join('');
    const HINT={single:'Pick the deal for the poster.',duo:'Pick one deal; the closest-price deal in the same category joins it.',trio:'Pick a deal to use its category (3 deals needed).',chart:'Only deals whose price fell 2% or ₹500+ to a new low can make a chart.',top5:'The 5 best verified deals of today, as a carousel (cover + one slide each).',battle:'All products with 2+ store prices today. Nothing to pick.',store:"Pick a deal to use its store; default = today's top store."};
    $('ppSxHint').textContent=HINT[SO.fmt]||'';
  }
  function soList(){
    const q=String($('ppSxFind')?.value||'').trim().toLowerCase();
    const base=SO.fmt==='chart'?SO.all.filter(soChartOk):soGood();
    SO.list=q?SO.all.filter(x=>x.name.toLowerCase().includes(q)):base;
    const show=q||SO.more?SO.list:SO.list.slice(0,SO_SHOW);
    $('ppSxList').innerHTML=show.length?show.map((x,i)=>`<button type="button" class="pp-sx-it${SO.sel===x?' on':''}" data-sx="${i}">${x.photo?`<img src="${h(x.photo)}" alt="" loading="lazy">`:'<i></i>'}<span><b>${h(x.name)}</b><small>${rs(x.price)} · ${h(x.store)} · <em>${SO.fmt==='chart'?'down '+rs(x.drop):x.gap?rs(x.gap)+' less':x.days?'lowest in '+x.days+' days':'Deal Score '+x.score}</em></small></span></button>`).join('')
      :`<p class="muted">${q?'No product with a verified price matches.':'No verified deal for this format today. Try another format or search a product.'}</p>`;
    $('ppSxMore').innerHTML=!q&&SO.list.length>SO_SHOW?`<button type="button" class="subtle" id="ppSxMoreBtn">${SO.more?'View less':`View more (${SO.list.length-SO_SHOW})`}</button>`:'';
    if(!SO.sel)soRender();
  }
  function soTab(k){
    SO.tab=k;document.querySelectorAll('#ppSoAdmin [data-sx-tab]').forEach(b=>b.classList.toggle('on',b.dataset.sxTab===k));
    $('ppSxIg').hidden=!(k==='ig'&&SO.plan);$('ppSxWa').hidden=k!=='wa';$('ppSxReel').hidden=!(k==='reel'&&SO.plan);soText();
  }
  function soPick(x){if(!x)return;SO.sel=x;soRender();}
  async function soRender(){
    const plan=soPlan(SO.fmt,SO.sel);SO.plan=plan;
    if(SO.sel&&plan&&!plan.items.includes(SO.sel)&&['single','chart','duo'].includes(SO.fmt))soSay('This deal cannot make this format today, so another one is used.',true);else soSay('');
    document.querySelectorAll('#ppSoAdmin .pp-sx-it').forEach(b=>b.classList.toggle('on',!!plan&&plan.items.includes(SO.list[Number(b.dataset.sx)])));
    soTab(SO.tab);if(!plan){soSay('Not enough verified data today for this format.',true);return;}
    const key=SO.fmt+'|'+plan.items.map(x=>x.id).join(','),K=ppKit.poster;SO.key=key;
    const imgs=await Promise.all(plan.items.map(soPhotoFor));if(SO.key!==key)return;
    const it=plan.items.map((x,i)=>({...x,img:imgs[i]}));
    const {post,story,slides}=await soDraw(SO.fmt,plan,it);
    if(SO.key!==key)return;
    SO.cv={post,story,slides};$('ppSxPost').replaceChildren(post);$('ppSxStory').replaceChildren(story);
    $('ppSxSlides').hidden=!slides.length;$('ppSxSlides').replaceChildren(...slides);
    $('ppSxPostCap').textContent=slides.length?`Carousel cover 4:5 (+ ${slides.length} slides below)`:'Post 4:5';
    $('ppSxDlPost').textContent=slides.length?`Download carousel (${slides.length+1})`:'Download post';
    const miss=it.filter((x,i)=>!imgs[i]).map(x=>x.name);if(miss.length)soSay(`No photo on the site for: ${miss.join(', ')}. Add one in Catalog first.`,true);
    soText();
  }
  /* one format -> its pictures (also used by the auto plan) */
  async function soDraw(fmt,plan,it){
    const K=ppKit.poster;let post,story,slides=[];
    if(fmt==='single')[post,story]=await Promise.all([K.draw(it[0],'post'),K.draw(it[0],'story')]);
    else if(fmt==='chart')[post,story]=await Promise.all([K.chart(it[0],'post'),K.chart(it[0],'story')]);
    else if(fmt==='duo')[post,story]=await Promise.all([K.duo(it,'post'),K.duo(it,'story')]);
    else if(fmt==='trio')[post,story]=await Promise.all([K.trio(it,plan.title,'post'),K.trio(it,plan.title,'story')]);
    else if(fmt==='battle')[post,story]=await Promise.all([K.battle(plan.stats,'post'),K.battle(plan.stats,'story')]);
    else if(fmt==='store')[post,story]=await Promise.all([K.storeDay(plan.store,it,'post'),K.storeDay(plan.store,it,'story')]);
    else if(fmt==='top5')[post,story,...slides]=await Promise.all([K.cover(it,'post'),K.cover(it,'story'),...it.map((x,i)=>K.slide(x,i+1,it.length,'post'))]);
    return {post,story,slides};
  }
  /* ---- texts: only our numbers (prices, next store price, gap, days, Deal Score, store wins) ---- */
  const soFact=(x,hi)=>x.gap?(hi?`${x.nextStore} se ${rs(x.gap)} kam`:`${rs(x.gap)} less than ${x.nextStore}`):x.days?(hi?`${x.days} din me sabse kam`:`lowest in ${x.days} days`):(x.score?`Deal Score ${x.score}/100`:(hi?'verified price':'verified price'));
  const soLine=(x,i,hi)=>`${i+1}. ${x.name}: ${hi?`${x.store} par ${rs(x.price)}`:`${rs(x.price)} on ${x.store}`} (${soFact(x,hi)})`;
  function soCaption(hi,fmt=SO.fmt,p=SO.plan){
    if(!p)return '';const it=p.items,x=it[0],w=x?ppKit.poster.wordOf(x):'',M=rs;let top='';const tags=new Set(['#ad','#PricePulse']);
    if(fmt==='single'){
      if(x.gap)top=hi?`Same ${w}, ${M(x.gap)} kam. 📉\n${x.name}: ${x.store} par ${M(x.price)}, ${x.nextStore} par ${M(x.next)}.`:`Same ${w}. ${M(x.gap)} less. 📉\n${x.name} is ${M(x.price)} on ${x.store} today, vs ${M(x.next)} on ${x.nextStore}.`;
      else if(x.days)top=hi?`${x.days} din me sabse kam price. 📉\n${x.name}: ${x.store} par ${M(x.price)}.`:`Lowest price in ${x.days} days. 📉\n${x.name} is ${M(x.price)} on ${x.store} today.`;
      else top=hi?`Best price, verified. ✅\n${x.name}: ${x.store} par ${M(x.price)}${x.priced>1?` (${x.priced} stores me sabse kam)`:''}.`:`Best price, verified. ✅\n${x.name} is ${M(x.price)} on ${x.store} today${x.priced>1?`, the lowest of ${x.priced} stores`:''}.`;
      if(x.gap&&x.days)top+=hi?`\n${x.days} din me sabse kam price.`:`\nLowest verified price in ${x.days} days.`;
      if(x.score)top+=`\nDeal Score ${x.score}/100 (${x.scoreLabel}).`;
    }else if(fmt==='chart'){
      top=hi?`${x.days} din me ${M(x.drop)} sasta. 📉\n${x.name}: ab ${x.store} par ${M(x.price)}, ${x.days} din me sabse kam.`:`Down ${M(x.drop)} in ${x.days} days. 📉\n${x.name} is now ${M(x.price)} on ${x.store}, the lowest in ${x.days} days.`;
    }else if(fmt==='duo'){
      const cap=ppKit.poster.priceCap(Math.max(...it.map(y=>y.price))),same=it.every(y=>ppKit.poster.wordOf(y)===w)&&w!=='product';
      top=(hi?`${M(cap)} ke andar 2 smart ${same?w+'s':'buys'}. ⚖️\n`:`2 smart ${same?w+'s':'buys'} under ${M(cap)}. ⚖️\n`)+it.map((y,i)=>soLine(y,i,hi)).join('\n')+(hi?'\nAap kaunsa loge? 👇':'\nWhich one would you pick? 👇');
    }else if(fmt==='trio'){
      top=(hi?`Aaj ke 3 ${p.title} deals. 🔥\n`:`3 ${p.title} deals today. 🔥\n`)+it.map((y,i)=>soLine(y,i,hi)).join('\n');
    }else if(fmt==='top5'){
      top=(hi?`Aaj ke top ${it.length} verified deals. 🔥\n`:`Top ${it.length} verified deals today. 🔥\n`)+it.map((y,i)=>soLine(y,i,hi)).join('\n')+(hi?'\nHar deal ke liye swipe karo. 👉':'\nSwipe to see each one. 👉');
    }else if(fmt==='battle'){
      const r=p.stats.rows;top=(hi?`Store battle: aaj ${r[0].store} ${p.stats.total} me se ${r[0].wins} products par sabse sasta raha. 🏆\n`:`Store battle today: ${r[0].store} was cheapest on ${r[0].wins} of ${p.stats.total} products. 🏆\n`)
        +r.slice(0,5).map((y,i)=>`${i+1}. ${y.store}: ${y.wins}`).join('\n')+(hi?'\nHum price check karte hain, aap bas sahi store chuno.':'\nWe check the prices, you pick the right store.');
      r.slice(0,3).forEach(y=>tags.add('#'+soTag(y.store)));
    }else if(fmt==='store'){
      top=(hi?`Aaj ${it.length} products par ${p.store} sabse sasta. 🛒\n`:`${it.length} deals where ${p.store} wins today. 🛒\n`)+it.slice(0,4).map((y,i)=>soLine(y,i,hi)).join('\n');tags.add('#'+soTag(p.store));
    }
    if(x){tags.add('#'+x.name.split(/\s+/).slice(0,3).join('').replace(/[^A-Za-z0-9]/g,''));it.slice(0,3).forEach(y=>tags.add('#'+soTag(y.store)));if(x.cat)tags.add('#'+soTag(x.cat));}
    ['#DealsIndia','#PriceDrop','#SmartBuy'].forEach(t=>tags.add(t));
    return top+(hi?`\nPricePulse ne ${soDay()} ko check kiya. Price kabhi bhi badal sakta hai.\n🔗 Link bio me → price-pulse.in`:`\nChecked by PricePulse on ${soDay()}. Prices change fast.\n🔗 Link in bio → price-pulse.in`)+'\n\n'+[...tags].join(' ');
  }
  function soWa(hi){
    const top=soGood().slice(0,5);
    if(!top.length)return '';
    return (hi?`*PricePulse deals · ${soDay()}* 🔥\nVerified store prices, aaj check kiye.\n\n`:`*PricePulse deals · ${soDay()}* 🔥\nVerified store prices, checked today.\n\n`)
      +top.map((x,i)=>`${i+1}. *${x.name}*\n${hi?`${x.store} par ${rs(x.price)}`:`${rs(x.price)} on ${x.store}`} · ${soFact(x,hi)}\nhttps://price-pulse.in/p/${encodeURIComponent(x.id)}/`).join('\n\n')
      +(hi?`\n\n_Price kabhi bhi badal sakta hai. Links se humein commission mil sakta hai, aapko extra kuch nahi lagta._`:`\n\n_Prices change often. Links may earn us a commission at no cost to you._`);
  }
  /* reel: built on the first deal of the chosen format (battle = the winning store) */
  function soReel(hi){
    const p=SO.plan;if(!p)return '';
    if(SO.fmt==='battle'){const r=p.stats.rows,M=rs;
      return (hi?'HOOKS (ek chuno)\n':'HOOKS (pick one)\n')+[hi?`${p.stats.total} products, ek sawal: sabse sasta kaun?`:`${p.stats.total} products. One question: who is cheapest?`,hi?`${r[0].store} vs ${r[1].store}: aaj ka score ${r[0].wins}-${r[1].wins}.`:`${r[0].store} vs ${r[1].store}: today's score ${r[0].wins}-${r[1].wins}.`].map((t,i)=>`${i+1}. ${t}`).join('\n')
        +(hi?`\n\nSCRIPT (~20 s)\n0-3 s: Hook.\n3-12 s: ${r.slice(0,3).map(y=>`${y.store} ${y.wins}`).join(', ')} — bars screen par.\n12-20 s: "Har product ka sahi store PricePulse par. Link bio me."`:`\n\nSCRIPT (~20 s)\n0-3 s: Hook.\n3-12 s: ${r.slice(0,3).map(y=>`${y.store} ${y.wins}`).join(', ')} — bars on screen.\n12-20 s: "The right store for every product is on PricePulse. Link in bio."`);}
    const x=p.items[0],w=ppKit.poster.wordOf(x),M=rs,H=[];
    if(x.gap){H.push(hi?`Same ${x.name}, ${M(x.gap)} ka fark. Kaun sa store?`:`Same ${x.name}. ${M(x.gap)} difference. Which store?`);
      H.push(hi?`${x.nextStore} par ${M(x.next)}, ${x.store} par ${M(x.price)}. Same ${w}!`:`${x.nextStore}: ${M(x.next)}. ${x.store}: ${M(x.price)}. Same ${w}!`);}
    if(x.days)H.push(hi?`Ye ${w} ${x.days} din me sabse sasta abhi hai.`:`This ${w} is at its lowest price in ${x.days} days.`);
    if(x.score)H.push(hi?`Deal Score ${x.score}/100: kharidne ka sahi time?`:`Deal Score ${x.score}/100: is now the right time to buy?`);
    if(!H.length)H.push(hi?`${x.name} ka asli best price: ${M(x.price)}.`:`${x.name}: the real best price is ${M(x.price)}.`);
    const fact=x.gap?(hi?`${x.store} ${M(x.price)} vs ${x.nextStore} ${M(x.next)}, dono screen par.`:`${x.store} ${M(x.price)} vs ${x.nextStore} ${M(x.next)}, both on screen.`):(hi?`${x.store} par ${M(x.price)}${x.days?`, ${x.days} din me sabse kam`:''}.`:`${x.store} at ${M(x.price)}${x.days?`, lowest in ${x.days} days`:''}.`);
    const on=x.gap?(hi?`Same ${w}. ${M(x.gap)} kam.`:`Same ${w}. ${M(x.gap)} less.`):x.days?(hi?`${x.days} din me sabse kam price.`:`Lowest price in ${x.days} days.`):(hi?'Best price, verified.':'Best price. Verified.');
    return (hi?'HOOKS (ek chuno)\n':'HOOKS (pick one)\n')+H.map((t,i)=>`${i+1}. ${t}`).join('\n')
      +(hi?`\n\nSCRIPT (~25 s)\n0-3 s: Hook line + ${w} screen par.\n3-10 s: ${fact}\n10-18 s: "PricePulse ne ${x.priced} store${x.priced>1?'s':''} check kiye, ye sabse kam hai."\n18-25 s: "Link bio me. Price kabhi bhi badal sakta hai."`
        :`\n\nSCRIPT (~25 s)\n0-3 s: Hook line + the ${w} on screen.\n3-10 s: ${fact}\n10-18 s: "PricePulse checked ${x.priced} store${x.priced>1?'s':''}, this is the lowest."\n18-25 s: "Link in bio. Prices can change any time."`)
      +`\n\nOn-screen text: ${on}`;
  }
  function soText(){
    const hi=SO.lang==='hinglish';
    if(SO.plan){$('ppSxCap').value=soCaption(hi);$('ppSxReelText').value=soReel(hi);}
    if(SO.tab==='wa'){const t=soWa(hi);$('ppSxWaText').value=t;if(!t)soSay('No verified deal today for the WhatsApp list.',true);}
  }
  function soSave(cv,name){return new Promise(res=>{try{cv.toBlob(b=>{if(!b){soSay('Could not make the picture.',true);return res();}const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);res();},'image/png');}
    catch(_){soSay('The photo blocks downloads here. Open the Admin on price-pulse.in and try again.',true);res();}});}
  async function soDownload(kind){
    const cv=SO.cv[kind];if(!cv||!SO.plan)return;const tag=`pricepulse-${SO.fmt}-${new Date().toISOString().slice(0,10)}`;
    await soSave(cv,`${tag}-${kind==='post'&&SO.cv.slides.length?'1-cover':kind}.png`);
    if(kind==='post')for(const [i,s] of SO.cv.slides.entries()){await new Promise(r=>setTimeout(r,350));await soSave(s,`${tag}-${i+2}.png`);}
  }
  /* full-size viewer: every picture of the current format (post, story, carousel slides), arrows / Esc / download this one */
  function soView(cv){
    const all=[SO.cv.post,SO.cv.story,...(SO.cv.slides||[])].filter(Boolean),names=all.map((c,i)=>i===0?(SO.cv.slides?.length?'Carousel cover 4:5':'Post 4:5'):i===1?'Story / Status 9:16':`Slide ${i-1} of ${all.length-2}`);
    let i=Math.max(0,all.indexOf(cv));document.querySelector('.pp-sx-view')?.remove();
    const v=document.createElement('div');v.className='pp-sx-view';v.setAttribute('role','dialog');v.setAttribute('aria-modal','true');
    v.innerHTML='<button type="button" class="pp-sx-vx" data-v="x" aria-label="Close">×</button><div class="pp-sx-vrow"><button type="button" class="pp-sx-vnav" data-v="p" aria-label="Previous">‹</button><div class="pp-sx-vpic"></div><button type="button" class="pp-sx-vnav" data-v="n" aria-label="Next">›</button></div><div class="pp-sx-vbar"><span></span><button type="button" class="pp-sx-gold" data-v="d">Download this</button></div>';
    const show=()=>{const src=all[i],c=document.createElement('canvas');c.width=src.width;c.height=src.height;c.getContext('2d').drawImage(src,0,0);
      v.querySelector('.pp-sx-vpic').replaceChildren(c);v.querySelector('.pp-sx-vbar span').textContent=`${names[i]} · ${i+1} of ${all.length}`;
      v.querySelector('[data-v=p]').disabled=i===0;v.querySelector('[data-v=n]').disabled=i===all.length-1;};
    const close=()=>{v.remove();document.removeEventListener('keydown',key);};
    const key=e=>{if(e.key==='Escape')close();else if(e.key==='ArrowLeft'&&i>0){i--;show();}else if(e.key==='ArrowRight'&&i<all.length-1){i++;show();}};
    v.addEventListener('click',e=>{const k=e.target.closest('[data-v]')?.dataset.v;
      if(k==='x'||e.target===v)close();else if(k==='p'&&i>0){i--;show();}else if(k==='n'&&i<all.length-1){i++;show();}
      else if(k==='d')soSave(all[i],`pricepulse-${SO.fmt}-${new Date().toISOString().slice(0,10)}-${i+1}.png`);});
    document.addEventListener('keydown',key);document.body.appendChild(v);show();
  }
  /* ---------- posting (Edge Function "social-post": Instagram + Facebook Page + Telegram) ---------- */
  const soApi=async(action,extra)=>{let r;try{r=await api.functions.invoke('social-post',{body:{action,...(extra||{})}});}catch(e){r={error:e};}
    const d=r.data||{};if(r.error&&!d.error){let m=r.error.message||String(r.error);try{const j=await r.error.context?.json?.();if(j?.error)m=j.error;}catch(_){}return {ok:false,error:m};}return d;};
  const soJpeg=cv=>cv.toDataURL('image/jpeg',.92);
  const soToday=()=>new Date(Date.now()+5.5*36e5).toISOString().slice(0,10);
  /* captions per platform: Instagram has no clickable links ("Link in bio"), Facebook / Telegram get the real link */
  function soCaps(fmt,plan,hi){
    const ig=soCaption(hi,fmt,plan),one=['single','chart'].includes(fmt)&&plan.items[0];
    const link='https://price-pulse.in'+(one?`/p/${encodeURIComponent(one.id)}/`:'/');
    const fb=ig.replace(/🔗 Link (in bio|bio me) → price-pulse\.in/,'🔗 '+link);
    return {ig,fb,tg:fb.slice(0,1024)};
  }
  const soChecks=plan=>(plan.items||[]).map(x=>({id:x.id,price:x.price}));
  async function soUpload(cvs){const r=await soApi('upload',{images:cvs.map(soJpeg)});if(!r.ok)throw new Error(r.error||'upload failed');return r.urls;}
  async function soPostNow(kind,btn){
    if(!SO.plan||!SO.cv.post)return;
    const platforms=[...document.querySelectorAll('#ppSoAdmin [data-pub]')].filter(x=>x.checked).map(x=>x.dataset.pub);
    if(!platforms.length){msg('ppSxPubMsg','Pick at least one place.',true);return;}
    const story=kind==='story',car=!story&&SO.cv.slides.length;
    const cvs=story?[SO.cv.story]:car?[SO.cv.post,...SO.cv.slides]:[SO.cv.post];
    btn.disabled=true;const t=btn.textContent;btn.textContent='Posting…';msg('ppSxPubMsg','Uploading the picture…');
    try{
      const images=await soUpload(cvs);msg('ppSxPubMsg','Posting…');
      const r=await soApi('post',{item:{kind:story?'story':car?'carousel':'post',images,captions:soCaps(SO.fmt,SO.plan,SO.lang==='hinglish'),platforms,fmt:SO.fmt,checks:soChecks(SO.plan)}});
      msg('ppSxPubMsg',soResText(r.result||r),!r.ok);soStatus();
    }catch(e){msg('ppSxPubMsg','Could not post: '+(e.message||e),true);}
    btn.disabled=false;btn.textContent=t;
  }
  const SO_PN={ig:'Instagram',fb:'Facebook',tg:'Telegram'};
  function soResText(r){if(!r)return '';if(r.error)return 'Not posted: '+r.error;return Object.entries(r).map(([k,v])=>`${SO_PN[k]||k}: ${v&&v.ok?(String(v.id).startsWith('skip')?'skipped (no stories)':'posted ✓'):'failed – '+(v&&v.error||'')}`).join(' · ');}
  /* settings + schedule */
  function soRowHTML(r){
    const f=[['day','Format of the day'],...SO_FMT].map(([k,t])=>`<option value="${k}"${r.fmt===k?' selected':''}>${t}</option>`).join('');
    const pl=['ig','fb','tg'].map(p=>`<label><input type="checkbox" data-rp="${p}"${(r.platforms||[]).includes(p)?' checked':''}> ${SO_PN[p]}</label>`).join('');
    return `<div class="pp-sx-row"><input type="time" value="${h(r.time)}" data-rt><select data-rf>${f}</select><select data-rk><option value="post"${r.kind!=='story'?' selected':''}>Post</option><option value="story"${r.kind==='story'?' selected':''}>Story</option></select>${pl}<button type="button" class="pp-sx-x" aria-label="Remove">×</button></div>`;
  }
  async function soStatus(){
    const r=await soApi('status');if(!r.ok){msg('ppSxAutoMsg','Auto posting is not set up yet: '+(r.error||'')+' (deploy the "social-post" function and run supabase-social-v1.sql).',true);return;}
    const st=r.settings||{};SO.set=st;SO.q=r.queue||[];
    $('ppSxAutoOn').checked=!!st.auto_on;soSwPaint();$('ppSxOnIg').checked=st.ig_on!==false;$('ppSxOnFb').checked=st.fb_on!==false;$('ppSxOnTg').checked=st.tg_on!==false;
    $('ppSxLink').textContent=`Meta token: ${r.secrets?.meta?'✓':'missing'} · Telegram bot: ${r.secrets?.tg?'✓':'missing'}`;
    $('ppSxSched').innerHTML=(st.schedule||[]).map(soRowHTML).join('');soQueue();
  }
  function soSwPaint(){const on=$('ppSxAutoOn').checked;$('ppSxSw').classList.toggle('is-on',on);$('ppSxAutoTxt').textContent=on?'Auto posting ON':'Auto posting OFF';}
  async function soSaveSettings(){
    const rows=[...document.querySelectorAll('#ppSxSched .pp-sx-row')].map(rw=>({time:rw.querySelector('[data-rt]').value,fmt:rw.querySelector('[data-rf]').value,kind:rw.querySelector('[data-rk]').value,platforms:[...rw.querySelectorAll('[data-rp]')].filter(x=>x.checked).map(x=>x.dataset.rp)})).sort((a,b)=>a.time.localeCompare(b.time));
    const r=await soApi('save',{settings:{auto_on:$('ppSxAutoOn').checked,ig_on:$('ppSxOnIg').checked,fb_on:$('ppSxOnFb').checked,tg_on:$('ppSxOnTg').checked,schedule:rows}});
    msg('ppSxAutoMsg',r.ok?'Saved.':'Could not save: '+(r.error||''),!r.ok);if(r.ok)await soStatus();
  }
  function soQueue(){
    const day=soToday(),q=(SO.q||[]).filter(x=>new Date(Date.parse(x.run_at)+5.5*36e5).toISOString().slice(0,10)===day).sort((a,b)=>a.run_at.localeCompare(b.run_at));
    const show=SO.qmore?q:q.slice(0,8),tm=t=>new Date(t).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit'});
    $('ppSxQueue').innerHTML=show.length?show.map(x=>`<div class="pp-sx-q"><b>${tm(x.run_at)}</b>${x.images?.[0]?`<img src="${h(x.images[0])}" alt="">`:''}<span>${h((SO_FMT.find(f=>f[0]===x.fmt)||[0,x.fmt])[1])} · ${x.kind} · ${(x.platforms||[]).map(p=>SO_PN[p]).join(', ')} · ${x.source}</span><em class="is-${x.status}">${x.status}</em>${x.status==='queued'?`<button type="button" class="subtle" data-sx-cancel="${x.id}">Cancel</button>`:''}${x.error||x.result?`<small>${h(x.error||soResText(x.result))}</small>`:''}</div>`).join(''):'<p class="muted">Nothing planned for today yet.</p>';
    $('ppSxQMore').innerHTML=q.length>8?`<button type="button" class="subtle" id="ppSxQMoreBtn">${SO.qmore?'View less':`View more (${q.length-8})`}</button>`:'';
  }
  async function soCancel(id){const r=await soApi('cancel',{id});msg('ppSxAutoMsg',r.ok?'Cancelled.':'Could not cancel: '+(r.error||''),!r.ok);soStatus();}
  /* the day's plan: one picture set per schedule row still ahead, different deals in each, captions in English (site language) */
  let soPlanning=false;
  async function soAutoPlan(force){
    const st=SO.set;if(soPlanning||!st||!SO.all.length)return;
    if(!force&&!st.auto_on)return;
    const day=soToday();if(!force&&(SO.q||[]).some(x=>x.source==='auto'&&String(x.plan_day||'')===day))return;
    soPlanning=true;msg('ppSxAutoMsg','Planning today…');
    try{
      const dayFmt=SO_DAY[new Date(Date.now()+5.5*36e5).getUTCDay()],used=new Set(),items=[];
      for(const row of st.schedule||[]){
        const runAt=new Date(`${day}T${row.time}:00+05:30`);if(runAt.getTime()<Date.now()+5*6e4||!row.platforms?.length)continue;
        let fmt=row.fmt==='day'?dayFmt:row.fmt;if(!soCan(fmt))fmt='single';
        let plan=null;
        for(const a of [...soGood().filter(x=>!used.has(x.id)),null]){const p=soPlan(fmt,a);if(p&&(!p.items.length||p.items.some(x=>!used.has(x.id))||['top5','battle'].includes(fmt))){plan=p;break;}}
        if(!plan)continue;plan.items.forEach(x=>used.add(x.id));
        const imgs=await Promise.all(plan.items.map(soPhotoFor)),it=plan.items.map((x,i)=>({...x,img:imgs[i]}));
        const d=await soDraw(fmt,plan,it),story=row.kind==='story',car=!story&&d.slides.length;
        const images=await soUpload(story?[d.story]:car?[d.post,...d.slides]:[d.post]);
        items.push({run_at:runAt.toISOString(),plan_day:day,fmt,kind:story?'story':car?'carousel':'post',platforms:row.platforms,images,captions:soCaps(fmt,plan,false),checks:soChecks(plan)});
      }
      if(!items.length){msg('ppSxAutoMsg','No times left today to plan.');return;}
      const r=await soApi('queue',{items});msg('ppSxAutoMsg',r.ok?`Planned ${items.length} post${items.length>1?'s':''} for today.`:'Could not plan: '+(r.error||''),!r.ok);await soStatus();
    }catch(e){msg('ppSxAutoMsg','Could not plan: '+(e.message||e),true);}
    finally{soPlanning=false;}
  }
  async function soCopy(id){const el=$(id);if(!el)return;try{await navigator.clipboard.writeText(el.value);soSay('Copied.');}catch(_){el.select();soSay('Press Cmd+C to copy.');}}

  /* P5 + P6 + Q7: Admin > Growth "Today's checks": shopper "wrong price" reports + prices that look wrong next to their own
     30-day history or the other stores (needs supabase-trust-v1.sql). Nothing changes by itself: Admin opens and fixes. */
  function installTrust(){
    const host=$('ppGrowthAdmin');if(!host||!$('ppAiAdmin'))return false;if($('ppTrustAdmin'))return true;
    const w=document.createElement('section');w.id='ppTrustAdmin';w.className='pp-deals-admin-card pp-growth-card';
    w.innerHTML=`<div class="pp-deals-admin-head"><div><h2>Today's checks</h2><p class="muted">Wrong-price reports from shoppers + verified prices that look wrong (far from their own 30-day price or from the other stores). Check them first.</p></div><span class="pp-deals-admin-badge">✅ CHECK</span></div>
      <div class="pp-so-act"><button type="button" id="ppTrLoad" class="subtle">Refresh</button></div><p id="ppTrMsg" class="muted"></p>
      <h3 class="pp-ai-h3">Prices that look wrong</h3><div id="ppTrSan" class="pp-ai-list"></div>
      <h3 class="pp-ai-h3">Reports from shoppers</h3><div id="ppTrRep" class="pp-ai-list"></div>`;
    ($('ppSoAdmin')||$('ppAiAdmin')).after(w);
    $('ppTrLoad').addEventListener('click',trustLoad);
    $('ppTrRep').addEventListener('click',async e=>{const b=e.target.closest('[data-tr]');if(!b)return;await api.rpc('pp_price_report_set',{p_id:Number(b.dataset.id),p_status:b.dataset.tr});trustLoad();});
    [1200,4000].forEach(x=>setTimeout(trustLoad,x));
    return true;
  }
  async function trustLoad(){
    if(!ready()||!$('ppTrSan'))return;
    const [S,R]=await Promise.all([api.rpc('pp_price_sanity_admin'),api.rpc('pp_price_reports_admin')]);
    if(S.error||R.error){msg('ppTrMsg',notRun(S.error||R.error)?'Run supabase-trust-v1.sql first.':(S.error||R.error).message,true);return;}
    const s=S.data?.rows||[],r=R.data?.rows||[];
    msg('ppTrMsg',`${s.length} price${s.length===1?'':'s'} to check · ${r.length} new report${r.length===1?'':'s'}`);
    const link=id=>`<a href="index.html#/product/${encodeURIComponent(id)}" target="_blank" rel="noopener">${h(id)}</a>`;
    $('ppTrSan').innerHTML=s.length?`<table><thead><tr><th>Product</th><th>Store</th><th>Price</th><th>30-day usual</th><th>Other stores</th><th>Why</th></tr></thead><tbody>${s.map(x=>`<tr><td>${h(x.name||'')}<br><small>${link(x.product_id)}</small></td><td>${h(x.retailer)}</td><td><b>${rs(x.price)}</b></td><td>${x.median30?rs(x.median30):'—'}</td><td>${x.others_median?rs(x.others_median):'—'}</td><td><small>${h(x.why)}</small></td></tr>`).join('')}</tbody></table>`:'<p class="muted">Nothing looks wrong. 👍</p>';
    $('ppTrRep').innerHTML=r.length?`<table><thead><tr><th>When</th><th>Product</th><th>Store</th><th>Shopper saw</th><th>Note</th><th></th></tr></thead><tbody>${r.map(x=>`<tr><td>${h(t(x.created_at))}</td><td>${h(x.name||'')}<br><small>${link(x.product_id)}</small></td><td>${h(x.store||'')}</td><td>${x.seen_price?rs(x.seen_price):''}</td><td><small>${h(x.note||'')}</small></td><td><button type="button" class="subtle" data-tr="fixed" data-id="${x.id}">Fixed</button> <button type="button" class="subtle" data-tr="ok" data-id="${x.id}">Price was OK</button> <button type="button" class="subtle" data-tr="spam" data-id="${x.id}">Spam</button></td></tr>`).join('')}</tbody></table>`:'<p class="muted">No new reports.</p>';
  }

  /* ---------- R4 (6 Dec 2026): "📊 Monthly price report" (Admin > Growth) - public report for posts ----------
     pp_public_report(from,to) (supabase-monthly-report-v1.sql): every catalog product's best verified price at the start vs the end
     of the period -> biggest drops, biggest price hikes, cheapest store count. Poster 4:5 + Instagram caption + WhatsApp/Telegram text. */
  const MR={d:null,lbl:''};
  function mrPeriods(){const ist=new Date(Date.now()+5.5*36e5),y=ist.getUTCFullYear(),m=ist.getUTCMonth(),at=(yy,mm)=>new Date(Date.UTC(yy,mm,1)-5.5*36e5).toISOString(),out=[];
    for(let i=1;i<=6;i++){const s=new Date(Date.UTC(y,m-i,1));out.push({v:at(s.getUTCFullYear(),s.getUTCMonth())+'|'+at(y,m-i+1),t:s.toLocaleDateString('en-IN',{month:'long',year:'numeric',timeZone:'UTC'})});}
    out.unshift({v:at(y,m)+'|now',t:new Date(Date.UTC(y,m,1)).toLocaleDateString('en-IN',{month:'long',timeZone:'UTC'})+' so far'});
    out.push({v:at(y-1,0)+'|'+at(y,0),t:'Year '+(y-1)});if(m>0)out.push({v:at(y,0)+'|now',t:'Year '+y+' so far'});return out;}
  function installReport(){
    const host=$('ppGrowthAdmin');if(!host)return false;if($('ppMrAdmin'))return true;
    const w=document.createElement('section');w.id='ppMrAdmin';w.className='pp-deals-admin-card pp-growth-card';
    w.innerHTML=`<div class="pp-deals-admin-head"><div><h2>📊 Monthly price report</h2><p class="muted">Public report for Instagram, Telegram and WhatsApp: biggest price drops, biggest price hikes and the store that was cheapest most often. Verified prices only (start vs end of the period).</p></div></div>
      <div class="pp-mr-bar"><select id="ppMrPer">${mrPeriods().map((p,i)=>`<option value="${p.v}"${i===1?' selected':''}>${h(p.t)}</option>`).join('')}</select><button type="button" id="ppMrGo" class="pp-sx-gold">Make report</button></div>
      <p id="ppMrMsg" class="muted" role="status"></p><div id="ppMrOut" hidden>
      <div class="pp-mr-grid"><figure><figcaption>Post 4:5</figcaption><div id="ppMrPic" class="pp-sx-pic"></div><div class="pp-sx-btns"><button type="button" class="pp-sx-gold" id="ppMrDl">Download post</button></div></figure>
      <div><label>Instagram caption<textarea id="ppMrCap" rows="9"></textarea></label><div class="pp-sx-btns"><button type="button" class="pp-sx-soft" data-mr-copy="ppMrCap">Copy caption</button></div>
      <label>WhatsApp channel / Telegram<textarea id="ppMrWa" rows="11"></textarea></label><div class="pp-sx-btns"><button type="button" class="pp-sx-soft" data-mr-copy="ppMrWa">Copy text</button></div></div></div>
      <div id="ppMrTbl" class="pp-mr-tbl"></div></div>`;
    const st=document.createElement('style');st.textContent=`.pp-mr-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:10px 0}.pp-mr-bar select{min-width:200px}.pp-mr-bar button{border:0;border-radius:999px;padding:10px 16px;font:800 14px Manrope,system-ui,sans-serif;cursor:pointer}
.pp-mr-grid{display:grid;grid-template-columns:auto minmax(260px,1fr);gap:16px;align-items:start}.pp-mr-grid figure{margin:0}.pp-mr-grid figcaption,.pp-mr-grid label{font:800 13px Manrope,system-ui,sans-serif}.pp-mr-grid textarea{display:block;width:100%;box-sizing:border-box;margin-top:6px}
#ppMrPic canvas{height:340px;width:auto;border-radius:10px}.pp-mr-tbl table{width:100%;border-collapse:collapse;margin-top:14px;font-size:13px}.pp-mr-tbl th,.pp-mr-tbl td{text-align:left;padding:6px 8px;border-bottom:1px solid #E1E6E3}
@media(max-width:820px){.pp-mr-grid{grid-template-columns:1fr}#ppMrPic canvas{width:100%;height:auto}}`;w.appendChild(st);
    const anchor=$('ppSoAdmin')||$('ppAiAdmin');if(anchor)anchor.after(w);else host.appendChild(w);
    $('ppMrGo').addEventListener('click',mrLoad);$('ppMrDl').addEventListener('click',mrDownload);
    w.addEventListener('click',async e=>{const c=e.target.closest('[data-mr-copy]');if(!c)return;try{await navigator.clipboard.writeText($(c.dataset.mrCopy).value);msg('ppMrMsg','Copied.');}catch(_){msg('ppMrMsg','Could not copy - select the text and copy it.',true);}});
    return true;
  }
  const mrInr=n=>'₹'+Math.round(Number(n)||0).toLocaleString('en-IN');
  const mrShort=s=>{s=String(s||'').replace(/\s*\(.*?\)\s*/g,' ').trim();return s.length>38?s.slice(0,36).trim()+'…':s;};
  async function mrLoad(){
    if(!ready())return msg('ppMrMsg','Sign in to the Admin first.',true);
    const sel=$('ppMrPer'),[f,t]=sel.value.split('|');MR.lbl=sel.options[sel.selectedIndex].text;msg('ppMrMsg','Making the report…');
    const r=await api.rpc('pp_public_report',{p_from:f,p_to:t==='now'?new Date().toISOString():t});
    if(r.error||!r.data||!r.data.ok){$('ppMrOut').hidden=true;return msg('ppMrMsg',r.error?r.error.message+' (run supabase-monthly-report-v1.sql?)':'Not allowed.',true);}
    MR.d=r.data;const d=MR.d;
    if(!d.compared){$('ppMrOut').hidden=true;return msg('ppMrMsg',`Not enough verified price history for ${MR.lbl} yet (${d.tracked} products tracked).`,true);}
    msg('ppMrMsg',`${d.compared} products compared · ${d.drop_n} got cheaper · ${d.up_n} got costlier.`);$('ppMrOut').hidden=false;
    const drops=d.drops||[],hikes=d.hikes||[],stores=d.stores||[];
    const cap=[`📉 PricePulse price report · ${MR.lbl}`,'',`We tracked verified prices on ${d.compared} products. ${d.drop_n} got cheaper, ${d.up_n} got costlier.`,'',
      drops.length?'Biggest price drops:':'',...drops.slice(0,5).map((x,i)=>`${i+1}. ${mrShort(x.name)} - ${mrInr(x.p0)} → ${mrInr(x.p1)} at ${x.store} (-${x.pct}%)`),'',
      hikes.length?'Watch out - price went UP (don\'t trust every "sale" tag):':'',...hikes.slice(0,3).map(x=>`▲ ${mrShort(x.name)} - ${mrInr(x.p0)} → ${mrInr(x.p1)} (+${x.pct}%)`),'',
      stores[0]?`Cheapest store most often: ${stores[0].store} (${stores[0].n} products)`:'','','Compare before you buy 👉 price-pulse.in','#PricePulse #PriceDrop #DealsIndia #OnlineShopping #SaveMoney'].filter((x,i,a)=>x!==''||a[i-1]!=='');
    $('ppMrCap').value=cap.join('\n').trim();
    $('ppMrWa').value=[`*PricePulse price report · ${MR.lbl}*`,`Verified prices on ${d.compared} products: ${d.drop_n} cheaper, ${d.up_n} costlier.`,'','*Biggest drops*',...drops.slice(0,7).map(x=>`📉 ${mrShort(x.name)}: ${mrInr(x.p0)} → *${mrInr(x.p1)}* at ${x.store} (-${x.pct}%)\nprice-pulse.in/#/product/${x.product_id}`),
      hikes.length?'\n*Price went up* (wait before buying)':'',...hikes.slice(0,3).map(x=>`▲ ${mrShort(x.name)}: ${mrInr(x.p0)} → ${mrInr(x.p1)} (+${x.pct}%)`),'',stores[0]?`🏆 Cheapest most often: *${stores[0].store}*`:'','Compare every store before you buy: price-pulse.in'].filter(Boolean).join('\n');
    $('ppMrTbl').innerHTML=`<table><thead><tr><th>Product</th><th>Start</th><th>End</th><th>Store</th><th>Change</th></tr></thead><tbody>${drops.map(x=>`<tr><td>${h(x.name)}</td><td>${mrInr(x.p0)}</td><td>${mrInr(x.p1)}</td><td>${h(x.store)}</td><td style="color:#148362">-${x.pct}%</td></tr>`).join('')}${hikes.map(x=>`<tr><td>${h(x.name)}</td><td>${mrInr(x.p0)}</td><td>${mrInr(x.p1)}</td><td>${h(x.store)}</td><td style="color:#E5484D">+${x.pct}%</td></tr>`).join('')}</tbody></table>`;
    const c=await mrPoster(d);$('ppMrPic').innerHTML='';$('ppMrPic').appendChild(c);
  }
  function mrPoster(d){return new Promise(res=>{const W=1080,H=1350,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
    const bg=g.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#10211B');bg.addColorStop(1,'#10211B');g.fillStyle=bg;g.fillRect(0,0,W,H);g.fillStyle='#E8B954';g.fillRect(0,H-14,W,14);
    const T=(t,x,y,font,col,al)=>{g.font=font;g.fillStyle=col;g.textAlign=al||'left';g.fillText(t,x,y);};
    const fin=()=>{T('Price',210,128,'800 56px Sora,Manrope,sans-serif','#FFFFFF');T('Pulse',210+g.measureText('Price').width,128,'800 56px Sora,Manrope,sans-serif','#18D49D');T('PRICE REPORT · '+MR.lbl.toUpperCase(),212,172,'800 26px Manrope,sans-serif','#E8B954');
      T('Biggest price drops',80,280,'800 58px Sora,Manrope,sans-serif','#18D49D');T(`${d.compared} products tracked · ${d.drop_n} got cheaper`,82,330,'700 28px Manrope,sans-serif','#98C9BA');
      (d.drops||[]).slice(0,5).forEach((x,i)=>{const y=380+i*150;g.fillStyle='rgba(255,255,255,.06)';g.strokeStyle='rgba(24,212,157,.3)';g.lineWidth=2;g.beginPath();g.roundRect(80,y,920,130,22);g.fill();g.stroke();
        T(mrShort(x.name),110,y+52,'800 34px Manrope,sans-serif','#FFFFFF');T(`${mrInr(x.p0)}  →  ${mrInr(x.p1)}  at ${x.store}`,110,y+100,'700 30px Manrope,sans-serif','#E1E6E3');
        g.fillStyle='#18D49D';g.beginPath();g.roundRect(830,y+38,140,56,28);g.fill();T(`-${x.pct}%`,900,y+77,'800 32px Sora,Manrope,sans-serif','#10211B','center');});
      const st=(d.stores||[])[0];T(st?`🏆 Cheapest most often: ${st.store}`:'Compare before you buy',80,1170,'800 34px Manrope,sans-serif','#FFFFFF');
      T('Compare every store before you buy → price-pulse.in',80,1240,'700 30px Manrope,sans-serif','#E8B954');res(c);};
    const im=new Image();im.onload=()=>{g.drawImage(im,80,66,110,110);fin();};im.onerror=fin;im.src='logo-icon.png?v=22';});}
  function mrDownload(){const c=$('ppMrPic').querySelector('canvas');if(!c)return;try{c.toBlob(b=>{const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='pricepulse-report-'+MR.lbl.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);},'image/png');}catch(_){msg('ppMrMsg','Could not save the picture here - right-click it and choose Save image.',true);}}

  let tries=0;const iv=setInterval(()=>{if(install()||++tries>40)clearInterval(iv);},500);
  let ttries=0;const tv=setInterval(()=>{if(installTrust()||++ttries>60)clearInterval(tv);},800);
  let gtries=0;const gv=setInterval(()=>{if(installSocial()||++gtries>60)clearInterval(gv);},700);
  let mtries=0;const mv=setInterval(()=>{if((installReport()&&$('ppSoAdmin'))||++mtries>60)clearInterval(mv);},900);
  let otries=0;const ov=setInterval(()=>{if(installOffer()||++otries>60)clearInterval(ov);},600);
  let ftries=0;const fv=setInterval(()=>{if(installFill()||++ftries>120)clearInterval(fv);},700);
  window.ppAdminAi={load,aiFill};
})();
