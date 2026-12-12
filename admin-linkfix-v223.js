/* PricePulse V223 — Admin: "Links to fix".
   One list of store links that still need you: missing exact link (switched off / store search link)
   and exact links nobody has checked yet. Open → paste the right link → Save.
   Uses the catalog already loaded by admin-prices.js (products, stores, catalogListings, api).
   P3 (30 Nov 2026) "Auto audit" tab: the nightly check from supabase-link-audit-v1.sql (other model, price far off, out of stock,
   dead page, no price for 14 days) + the weekly auto test (the extension opens up to 60 links in Admin mode; a page with no price = dead link?). */
(function(){
  const $=id=>document.getElementById(id);
  const h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const ready=()=>typeof api!=='undefined'&&api&&typeof permitted!=='undefined'&&permitted&&typeof catalogListings!=='undefined';
  const SEARCH_RE=/amazon\.[a-z.]+\/s\?|[?&](q|k|text|searchQuery|search_query)=|\/search(\/|\?|-listing|$)|\/searchB\?/i;
  const AFF_HOST=/(^|\.)(fktr\.in|ekaro\.in|earnkaro\.com|linksredirect\.com|amzn\.(to|in)|link\.amazon|clnk\.in|bitli\.in)$/i;
  const SEARCH={amazon:q=>`https://www.amazon.in/s?k=${encodeURIComponent(q)}`,flipkart:q=>`https://www.flipkart.com/search?q=${encodeURIComponent(q)}`,croma:q=>`https://www.croma.com/searchB?q=${encodeURIComponent(q)}`,'reliance-digital':q=>`https://www.reliancedigital.in/search?q=${encodeURIComponent(q)}`,reliance:q=>`https://www.reliancedigital.in/search?q=${encodeURIComponent(q)}`,'vijay-sales':q=>`https://www.vijaysales.com/search-listing?q=${encodeURIComponent(q)}`,'tata-cliq':q=>`https://www.tatacliq.com/search/?searchCategory=all&text=${encodeURIComponent(q)}`,myntra:q=>`https://www.myntra.com/${encodeURIComponent(q.toLowerCase().replace(/\s+/g,'-'))}`,ajio:q=>`https://www.ajio.com/search/?text=${encodeURIComponent(q)}`,nykaa:q=>`https://www.nykaa.com/search/result/?q=${encodeURIComponent(q)}`,purplle:q=>`https://www.purplle.com/search?q=${encodeURIComponent(q)}`,jiomart:q=>`https://www.jiomart.com/search/${encodeURIComponent(q)}`,meesho:q=>`https://www.meesho.com/search?q=${encodeURIComponent(q)}`};
  let tab='missing',q='';
  const msg=(t,bad)=>{const el=$('ppLfMsg');if(el){el.textContent=t||'';el.style.color=bad?'#E5484D':'#5B655F'}};
  const linkOf=l=>String(l.affiliate_url||l.direct_url||'');
  const isSearch=u=>SEARCH_RE.test(u);
  const groupOf=l=>{const u=linkOf(l);if(l.active===false||l.match_status==='needs_review'||!u||isSearch(u))return 'missing';if(l.match_status==='match')return 'done';return 'check';};
  const storeName=slug=>(typeof stores!=='undefined'&&stores.find(s=>s.slug===slug)?.name)||slug;
  const storeDomain=slug=>(typeof stores!=='undefined'&&stores.find(s=>s.slug===slug)?.domain)||'';
  const prod=id=>(typeof products!=='undefined'&&products.find(p=>p.id===id))||null;

  function install(){
    const host=$('ppGrowthAdmin');if(!host||$('ppLinkFixAdmin'))return !!$('ppLinkFixAdmin');
    const wrap=document.createElement('section');wrap.id='ppLinkFixAdmin';wrap.className='pp-deals-admin-card pp-growth-card';
    wrap.innerHTML=`
      <div class="pp-deals-admin-head"><div><h2>Links to fix</h2><p class="muted">Store links that still need you. <b>Missing</b>: no exact product page yet, so it is hidden on the website or shows "Search on store". <b>Check once</b>: an exact link was added for you. Open it once and confirm it is the same model, RAM/storage, size and colour.</p></div><span class="pp-deals-admin-badge">🔗 LINKS</span></div>
      <div class="pp-growth-tabs" id="ppLfTabs"></div>
      <p id="ppLaStat" class="muted" role="status"></p>
      <div class="pp-dl-tools"><input id="ppLfSearch" type="search" placeholder="Search product or store…"><span id="ppLfCount" class="muted"></span></div>
      <p id="ppLfMsg" class="muted" role="status"></p>
      <div id="ppLfList" class="pp-deals-list"></div>
      <div class="pp-deals-guidance"><b>How:</b> press <b>Find on store</b> (or <b>Open</b>) to go to the product, copy the product page address, paste it and press <b>Save</b>. EarnKaro / fktr.in links go in as affiliate links automatically. A saved link counts as checked by you.</div>`;
    const anchor=$('ppLinksAdmin');
    if(anchor&&anchor.parentNode===host)anchor.after(wrap);else host.prepend(wrap);
    if(!$('ppLfStyle')){const st=document.createElement('style');st.id='ppLfStyle';st.textContent=`.pp-lf-row{flex-wrap:wrap;gap:10px}.pp-lf-row h3{font-size:15px}.pp-lf-url{display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;color:#5B655F}.pp-lf-edit{flex:1 1 100%;display:flex;gap:8px;align-items:center;flex-wrap:wrap}.pp-lf-edit input{flex:1 1 260px;min-width:0;height:36px;padding:0 10px;border:1px solid #E1E6E3;border-radius:9px}.pp-lf-chip{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:800;background:#fff3d6;color:#8A6514;margin-left:6px}.pp-lf-chip.off{background:#FCE9EA;color:#E5484D}.pp-lf-chip.ok{background:#EAFBF6;color:#148362}.pp-lf-actions{display:flex;gap:8px;flex-wrap:wrap}.pp-lf-actions a{font-weight:700;color:#148362;text-decoration:none;align-self:center}.pp-la-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:4px 0 10px}.pp-la-bar .muted{flex:1 1 260px}.pp-la-due{background:#EAFBF6;border:1px solid #18D49D;border-radius:14px;padding:10px 12px;margin:0 0 10px;color:#148362;font-weight:700}.pp-la-why{font-size:13px;color:#3d4b45;margin:4px 0 0}.pp-la-why q{color:#10211B}`;document.head.appendChild(st);}
    $('ppLfSearch').addEventListener('input',e=>{q=e.target.value.trim().toLowerCase();render();});
    wrap.addEventListener('click',onClick);
    document.querySelector('[data-admin-view="growth"]')?.addEventListener('click',()=>setTimeout(render,0));
    [0,1200,3000,6000].forEach(t=>setTimeout(render,t));
    setTimeout(()=>loadAudit(false),1500);
    window.addEventListener('message',onExtMsg);
    return true;
  }
  function rows(){
    if(!ready())return [];
    return (catalogListings||[]).filter(l=>l&&l.product_id&&!['not_listed','track_only'].includes(l.listing_status)).map(l=>({l,p:prod(l.product_id),g:groupOf(l)})).filter(x=>x.p&&x.p.status!=='archived');
  }
  function render(){
    const list=$('ppLfList');if(!list)return;
    if(!ready()){list.innerHTML='<div class="pp-deals-row"><div><h3>Sign in with an admin account</h3><p>The list loads with your catalog.</p></div></div>';return;}
    const all=rows();const n={missing:0,check:0,done:0};all.forEach(x=>n[x.g]++);
    const aOpen=AUD?AUD.rows.filter(r=>r.status==='open').length:0;n.audit=aOpen;
    $('ppLaStat').textContent=AUD?(aOpen?`Auto audit: ${aOpen} to fix`:'Auto audit: all links look fine'):'';
    $('ppLfTabs').innerHTML=[['missing','Missing link'],['check','Check once'],['audit','Auto audit'],['done','Done ✓']].map(([k,l])=>`<button type="button" data-lf-tab="${k}" class="${tab===k?'is-on':''}">${l} <b class="pp-dem-n">${n[k]}</b></button>`).join('');
    if(tab==='audit'){renderAudit(list);return;}
    const shown=all.filter(x=>x.g===tab&&(!q||`${x.p.name} ${x.p.variant} ${storeName(x.l.store_slug)}`.toLowerCase().includes(q))).sort((a,b)=>a.p.name.localeCompare(b.p.name)||storeName(a.l.store_slug).localeCompare(storeName(b.l.store_slug)));
    $('ppLfCount').textContent=`${shown.length} shown`;
    list.innerHTML=shown.length?shown.map(({l,p,g})=>{
      const u=linkOf(l),sName=storeName(l.store_slug),query=`${p.name} ${String(p.variant||'').split('·')[0]}`.trim();
      const openUrl=g==='missing'?(SEARCH[l.store_slug]?.(query)||u):u;
      const chip=g==='missing'?(l.active===false?'<span class="pp-lf-chip off">Hidden on site</span>':'<span class="pp-lf-chip">Shows "Search on store"</span>'):g==='done'?'<span class="pp-lf-chip ok">Checked</span>':'<span class="pp-lf-chip">Not checked</span>';
      return `<article class="pp-deals-row pp-lf-row" data-lf-pid="${h(l.product_id)}" data-lf-store="${h(l.store_slug)}">
        <div style="flex:1 1 280px;min-width:0"><h3>${h(p.name)} · ${h(sName)}${chip}</h3><p>${h(p.variant||'')}</p>${u?`<span class="pp-lf-url" title="${h(u)}">${h(u)}</span>`:''}</div>
        <div class="pp-lf-actions">${openUrl?`<a href="${h(openUrl)}" target="_blank" rel="noopener noreferrer">${g==='missing'?`Find on ${h(sName)} ↗`:'Open ↗'}</a>`:''}${g==='check'?`<button type="button" data-lf-ok>✓ Looks right</button><button type="button" class="subtle" data-lf-bad>Wrong product</button>`:''}</div>
        <div class="pp-lf-edit"><input type="url" data-lf-input placeholder="Paste the exact ${h(sName)} product link…" value="${g==='missing'?'':''}"><button type="button" data-lf-save>Save link</button></div></article>`;}).join(''):`<div class="pp-deals-row"><div><h3>${tab==='missing'?'No missing links':'Nothing here'}</h3><p>${tab==='missing'?'Every store link points to an exact product page.':'Good, nothing waiting in this list.'}</p></div></div>`;
  }
  async function update(pid,store,patch){
    const value={...patch,updated_at:new Date().toISOString()};if(typeof user!=='undefined'&&user?.id)value.updated_by=user.id;
    const {error}=await api.from('pp_product_store_listings').update(value).eq('product_id',pid).eq('store_slug',store);
    if(error){msg(error.message,true);return false;}
    const l=(catalogListings||[]).find(x=>x.product_id===pid&&x.store_slug===store);if(l)Object.assign(l,value);
    return true;
  }
  async function onClick(e){
    const t=e.target.closest('[data-lf-tab]');if(t){tab=t.dataset.lfTab;render();if(tab==='audit')loadAudit(false);return;}
    const fb=e.target.closest('[data-la-f]');if(fb){aFilter=fb.dataset.laF;render();return;}
    if(e.target.closest('[data-la-run]')){msg('Running the audit…');await loadAudit(true);msg('Audit done.');return;}
    if(e.target.closest('[data-la-test]')){startTest();return;}
    const row=e.target.closest('[data-lf-pid]');if(!row)return;
    const pid=row.dataset.lfPid,store=row.dataset.lfStore,sName=storeName(store);
    const ig=e.target.closest('[data-la-ignore]');
    if(ig){const {error}=await api.rpc('pp_admin_link_audit_set',{p_product:pid,p_store:store,p_issue:ig.dataset.laIgnore,p_status:ig.dataset.laTo});if(error){msg(error.message,true);return;}const r=AUD.rows.find(x=>x.product_id===pid&&x.store_slug===store&&x.issue===ig.dataset.laIgnore);if(r)r.status=ig.dataset.laTo;msg(ig.dataset.laTo==='ignored'?'Ignored. It stays hidden while nothing changes.':'Back in the list.');render();return;}
    if(e.target.closest('[data-lf-ok]')){if(await update(pid,store,{match_status:'match'})){msg(`${sName} link marked as checked.`);render();}return;}
    if(e.target.closest('[data-lf-bad]')){if(await update(pid,store,{match_status:'needs_review',active:false})){msg(`${sName} link hidden on the website until you paste the right one.`);if(tab==='audit')loadAudit(true);else{tab='missing';render();}}return;}
    if(e.target.closest('[data-lf-save]')){
      const raw=row.querySelector('[data-lf-input]').value.trim();let u;
      try{u=new URL(raw);if(!/^https?:$/.test(u.protocol))throw 0;}catch(_){msg('Paste a full link that starts with https://',true);return;}
      if(SEARCH_RE.test(u.href)){msg('That is a search page. Open the product itself and copy its address.',true);return;}
      const host=u.hostname.toLowerCase().replace(/^www\.|^m\./,''),aff=AFF_HOST.test(host),dom=String(storeDomain(store)).toLowerCase().replace(/^www\./,'');
      if(!aff&&dom&&!(host===dom||host.endsWith('.'+dom))&&!confirmDomain(row,host,dom))return;
      const patch=aff?{affiliate_url:u.href,match_status:'match',active:true,listing_status:'active'}:{direct_url:u.href,match_status:'match',active:true,listing_status:'active'};
      if(await update(pid,store,patch)){msg(`${sName} link saved${aff?' as affiliate link':''}. It is live on the website on the next page load.`);render();if(tab==='audit')loadAudit(true);}
    }
  }
  /* ===== P3 Auto audit ===== */
  let AUD=null,aFilter='all',TEST=null;
  const LA={mismatch:['Other model','#FCE9EA','#E5484D'],dead:['Dead link?','#FCE9EA','#E5484D'],price:['Price far off','#fff3d6','#8A6514'],oos:['Out of stock','#fff3d6','#8A6514'],stale:['No price 14+ days','#E1E6E3','#3d4b45']};
  const ago=t=>{if(!t)return 'never';const m=Math.round((Date.now()-new Date(t))/60000);return m<60?`${Math.max(1,m)} min ago`:m<2880?`${Math.round(m/60)} h ago`:`${Math.round(m/1440)} days ago`;};
  const rs=v=>'₹'+Number(v||0).toLocaleString('en-IN');
  async function loadAudit(run){
    if(!ready())return;
    const {data,error}=await api.rpc('pp_admin_link_audit',{p_run:!!run});
    if(error){AUD=null;if(tab==='audit')msg(/function|does not exist/i.test(error.message)?'Run supabase-link-audit-v1.sql once in Supabase first.':error.message,true);render();return;}
    AUD={rows:data.rows||[],audit_at:data.audit_at,test_at:data.test_at,runs:data.runs||[]};render();
  }
  function whyText(r){
    const d=r.detail||{};
    if(r.issue==='mismatch')return `Store page: <q>${h(d.title||'')}</q> · ${d.why==='pack'?'other pack code (like /15 vs /65)':d.why==='word'?'other model word (Pro / Ultra / Plus…)':'other model number'}`;
    if(r.issue==='price')return `${rs(d.price)} here · middle price ${rs(d.median)} across ${h(d.stores)} stores`;
    if(r.issue==='oos')return 'The store page says out of stock'+(d.seen_at?` (${ago(d.seen_at)})`:'');
    if(r.issue==='dead')return d.src==='test'?'The weekly auto test opened it and found no price':`Page title: <q>${h(d.title||'')}</q>`;
    return d.last?`Last price ${ago(d.last)}`:'Never got a price from this link';
  }
  function renderAudit(list){
    if(!AUD){list.innerHTML='<div class="pp-deals-row"><div><h3>Loading the audit…</h3><p>If this stays, run supabase-link-audit-v1.sql once in Supabase.</p></div></div>';$('ppLfCount').textContent='';return;}
    const open=AUD.rows.filter(r=>r.status==='open'),ign=AUD.rows.filter(r=>r.status==='ignored');
    const c={};open.forEach(r=>c[r.issue]=(c[r.issue]||0)+1);
    const lastTest=AUD.runs.find(x=>x.kind==='test');
    const due=!AUD.test_at||Date.now()-new Date(AUD.test_at)>7*864e5;
    const head=`${due&&!TEST?'<div class="pp-la-due">Weekly auto test is due. Press "Run auto test" (needs the extension in Admin mode; keep this tab open ~30 min).</div>':''}
      <div class="pp-la-bar"><span class="muted">Audit runs every night. Last audit ${ago(AUD.audit_at)} · last auto test ${ago(AUD.test_at)}${lastTest?` (${lastTest.counts.checked||0} links: ${lastTest.counts.ok||0} fine, ${lastTest.counts.noprice||0} no price, ${lastTest.counts.oos||0} out of stock)`:''}</span>
      <button type="button" class="subtle" data-la-run>Run audit now</button><button type="button" data-la-test ${TEST?'disabled':''}>${TEST?'Auto test running…':'Run auto test (60 links)'}</button></div>
      <div class="pp-growth-tabs">${[['all','All',open.length],...Object.keys(LA).map(k=>[k,LA[k][0],c[k]||0]),['ignored','Ignored',ign.length]].filter(x=>x[0]==='all'||x[2]).map(([k,l,nn])=>`<button type="button" data-la-f="${k}" class="${aFilter===k?'is-on':''}">${l} <b class="pp-dem-n">${nn}</b></button>`).join('')}</div>`;
    let rowsA=(aFilter==='ignored'?ign:open).filter(r=>aFilter==='all'||aFilter==='ignored'||r.issue===aFilter);
    rowsA=rowsA.map(r=>({r,p:prod(r.product_id)})).filter(x=>x.p&&(!q||`${x.p.name} ${x.p.variant} ${storeName(x.r.store_slug)}`.toLowerCase().includes(q)));
    const ord=Object.keys(LA);rowsA.sort((a,b)=>ord.indexOf(a.r.issue)-ord.indexOf(b.r.issue)||a.p.name.localeCompare(b.p.name));
    $('ppLfCount').textContent=`${rowsA.length} shown`;
    list.innerHTML=head+(rowsA.length?rowsA.slice(0,aShow).map(({r,p})=>{
      const l=(catalogListings||[]).find(x=>x.product_id===r.product_id&&x.store_slug===r.store_slug)||{};const u=linkOf(l)||r.detail?.url||'',sName=storeName(r.store_slug),[lab,bg,fg]=LA[r.issue];
      return `<article class="pp-deals-row pp-lf-row" data-lf-pid="${h(r.product_id)}" data-lf-store="${h(r.store_slug)}">
        <div style="flex:1 1 280px;min-width:0"><h3>${h(p.name)} · ${h(sName)}<span class="pp-lf-chip" style="background:${bg};color:${fg}">${lab}</span></h3><p>${h(p.variant||'')}</p><p class="pp-la-why">${whyText(r)}</p>${u?`<span class="pp-lf-url" title="${h(u)}">${h(u)}</span>`:''}</div>
        <div class="pp-lf-actions">${u?`<a href="${h(u)}" target="_blank" rel="noopener noreferrer">Open ↗</a>`:''}${SEARCH[r.store_slug]?`<a href="${h(SEARCH[r.store_slug](`${p.name} ${String(p.variant||'').split('·')[0]}`.trim()))}" target="_blank" rel="noopener noreferrer">Find on ${h(sName)} ↗</a>`:''}${l.active!==false?'<button type="button" class="subtle" data-lf-bad>Hide on site</button>':''}<button type="button" class="subtle" data-la-ignore="${h(r.issue)}" data-la-to="${r.status==='ignored'?'open':'ignored'}">${r.status==='ignored'?'Show again':'Ignore'}</button></div>
        <div class="pp-lf-edit"><input type="url" data-lf-input placeholder="Paste the right ${h(sName)} product link…"><button type="button" data-lf-save>Save link</button></div></article>`;}).join('')+(rowsA.length>aShow?`<div class="pp-deals-row"><button type="button" class="subtle" data-la-more>View more (${rowsA.length-aShow})</button></div>`:''):`<div class="pp-deals-row"><div><h3>Nothing here</h3><p>${aFilter==='ignored'?'No ignored links.':'The audit found no problem.'}</p></div></div>`);
  }
  let aShow=10;
  document.addEventListener('click',e=>{if(e.target.closest('[data-la-more]')){aShow+=10;render();}else if(e.target.closest('[data-la-f]'))aShow=10;});
  /* weekly auto test: the extension (Admin mode) opens each link in a background tab; its check log says what it found */
  const normU=u=>{try{const x=new URL(u);return (x.hostname.replace(/^www\./,'')+x.pathname.replace(/\/+$/,'')).toLowerCase();}catch(_){return '';}};
  let chkLog=null;
  function startTest(){
    if(!document.documentElement.getAttribute('data-pp-ext')){msg('PricePulse extension not found in this browser. Install / reload it, then refresh this page.',true);return;}
    if(TEST)return;
    chkLog=null;window.postMessage({pp:'site',type:'pp-chk-log'},'*');
    setTimeout(()=>{
      const flagged=new Set((AUD?AUD.rows:[]).filter(r=>r.status==='open').map(r=>r.product_id+'|'+r.store_slug));
      const pick=rows().filter(x=>x.l.active!==false).map(x=>({pid:x.l.product_id,store:x.l.store_slug,url:String(x.l.direct_url||x.l.affiliate_url||'')})).filter(x=>/^https:\/\//.test(x.url)&&!/price-pulse\.in/.test(x.url));
      pick.forEach(x=>{const k=chkLog&&chkLog[normU(x.url)];x.t=k?k.t:0;x.f=flagged.has(x.pid+'|'+x.store)?0:1;});
      pick.sort((a,b)=>a.f-b.f||a.t-b.t);
      const list=pick.slice(0,60);if(!list.length){msg('No links to test.',true);return;}
      TEST={start:Date.now(),list};render();msg(`Auto test started: ${list.length} links, about ${Math.ceil(list.length*30/60)} min. Keep this tab open.`);
      window.postMessage({pp:'site',type:'pp-bulk-start',urls:list.map(x=>x.url)},'*');
    },800);
  }
  async function finishTest(log){
    const t=TEST;TEST=null;if(!t)return;
    const out=t.list.map(x=>{const k=log[normU(x.url)];if(!k||k.t<t.start)return null;const s=k.s==='oos'?'oos':k.s==='noprice'?'noprice':'ok';return {product_id:x.pid,store_slug:x.store,url:x.url,s};}).filter(Boolean);
    const {data,error}=await api.rpc('pp_admin_link_audit_report',{p_rows:out});
    if(error){msg(error.message,true);render();return;}
    msg(`Auto test done: ${data.checked} links, ${data.ok} fine, ${data.noprice} no price, ${data.oos} out of stock.`);
    loadAudit(true);
  }
  function onExtMsg(e){
    if(e.source!==window||!e.data||e.data.pp!=='ext')return;
    if(e.data.type==='pp-chk-log-result'){if(TEST&&TEST.waitLog){TEST.waitLog=false;finishTest(e.data.log||{});}else chkLog=e.data.log||{};}
    if(e.data.type==='pp-bulk-progress'&&TEST&&e.data.s){
      if(e.data.s.error){msg(/origin/.test(e.data.s.error)?'The auto test runs only on the live Admin page (price-pulse.in/admin-prices), not on a local file.':e.data.s.error,true);TEST=null;render();return;}
      if(e.data.s.running)TEST.seen=true;
      if(TEST.seen&&e.data.s.running===false&&!TEST.waitLog){TEST.waitLog=true;window.postMessage({pp:'site',type:'pp-chk-log'},'*');}
    }
  }
  function confirmDomain(row,host,dom){
    if(row.dataset.lfWarned===host){return true;}
    row.dataset.lfWarned=host;msg(`This link is from ${host}, not ${dom}. Press Save link again if it is right.`,true);return false;
  }
  let tries=0;const iv=setInterval(()=>{if(install()||++tries>40)clearInterval(iv)},250);
})();
