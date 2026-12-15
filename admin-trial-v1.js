/* PricePulse Admin: Gift Pro offers + free month control + payments / AutoPay + Test tools (12 Dec 2026; AutoPay + gifts 15 Dec).
   Needs supabase-trial-admin-v1.sql + supabase-gift-pro-v1.sql + supabase-autopay-v1.sql. Works on the account in "User UUID" above (or find one by email here).
   Free month setting = keys trial_on / trial_for / trial_days of the plan data "membership" (the same data the site reads). */
(function(){
  const $=id=>document.getElementById(id);
  const card=$('proAdminCard');if(!card)return;
  const ok=()=>typeof api!=='undefined'&&!!api;
  const say=(id,t,bad)=>{const e=$(id);if(!e)return;e.textContent=t;e.className=bad?'bad':'muted';};
  const needSql=e=>/function .* does not exist|Could not find the function|PGRST202/i.test(String(e&&e.message||e))?'Run supabase-trial-admin-v1.sql once in Supabase first.':String(e&&e.message||e);
  const uid=()=>String(($('proUserId')||{}).value||'').trim();
  const fmt=t=>t?new Date(t).toLocaleString('en-IN',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'—';
  const WHO={all:'Everyone (once per account)',invited:'Only friends who joined with an invite code',list:'Only accounts on my free month list'};
  const KIND={trial:'new AutoPay = 1 free month first',bonus:'new AutoPay = pay now + 1 extra month',plain:'new AutoPay = pay now (free month used / off)'};
  const WHY={ok:'Can get the free / extra month',off:'Free month is off',used:'Already used the free / extra month','not-invited':'Not invited, so no free month','not-listed':'Not on the free month list',signin:'—'};

  const AUD={all:'Everyone',free:'Only Free accounts',pro:'Only Pro members (paid)',one:'One account (email)',list:'Accounts on my free month list'};
  const AUDS={all:'everyone',free:'Free accounts only',pro:'Pro members only',list:'free month list'};
  const box=document.createElement('div');
  box.innerHTML=`
  <div class="pro-master-box" id="ppGiftBox">
    <div class="pro-master-head"><div><strong>Gift Pro offers</strong><small>A named gift of Pro ("Diwali gift"). Each account it is for sees a popup with this name and claims it once: not Pro = Pro for these days; a paid member gets his own "+days" popup and mail, added to his Pro. A welcome card and a mail with the name go out; Pro ends by itself after the days. Does not use up the AutoPay free month.</small></div><span id="ppGiftPill" class="pro-master-pill individual">—</span></div>
    <div class="pp-gift-grid">
      <label>Gift name (shown to shoppers)<input id="ppGiftName" type="text" maxlength="40" placeholder="Diwali gift" autocomplete="off"></label>
      <label>Days of Pro<input id="ppGiftDays" type="number" min="1" max="365" step="1" value="30"></label>
      <label>Who gets it<select id="ppGiftAud">${Object.entries(AUD).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label>
      <label>Claim within<select id="ppGiftClaim"><option value="3">3 days</option><option value="7" selected>7 days</option><option value="15">15 days</option><option value="30">30 days</option></select></label>
      <button id="ppGiftMake" class="activate-pro" type="button">Create gift</button>
      <label id="ppGiftEmailL" hidden style="grid-column:1/-1">Account email<input id="ppGiftEmail" type="email" placeholder="shopper@email.com" autocomplete="off"></label>
    </div>
    <p id="ppGiftMsg" role="status" aria-live="polite" class="muted"></p>
    <details class="pp-tr-list" id="ppGiftDetails" open><summary>Gifts</summary><div id="ppGiftList" class="muted">—</div></details>
  </div>
  <div class="pro-master-box" id="ppTrialBox">
    <div class="pro-master-head"><div><strong>Free month (with AutoPay)</strong><small>A shopper who switches AutoPay on gets these days of Pro free first; a member who paid before gets 1 extra month instead. Once per account. Off = AutoPay still works, without the free month.</small></div><span id="ppTrialPill" class="pro-master-pill individual">—</span></div>
    <div class="pp-tr-grid">
      <label>Free month<select id="ppTrialOn"><option value="1">On</option><option value="0">Off</option></select></label>
      <label>Who gets it<select id="ppTrialFor">${Object.entries(WHO).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label>
      <label>Days<input id="ppTrialDays" type="number" min="1" max="90" step="1" value="30"></label>
      <button id="ppTrialSave" class="activate-pro" type="button">Save</button>
    </div>
    <p id="ppTrialMsg" role="status" aria-live="polite" class="muted"></p>
    <details class="pp-tr-list"><summary>Free month list <span id="ppTrialListN"></span></summary><div id="ppTrialList" class="muted">—</div></details>
  </div>
  <div class="pro-master-box" id="ppPayBox">
    <div class="pro-master-head"><div><strong>Payments (Cashfree)</strong><small>OFF = checkout shows "launching soon" (admins can still pay to test). Test = Cashfree test money. Live = real money: switch only after testing. AutoPay Off = the checkout offers Pay once only (keep it Off on Live until Cashfree has approved Subscriptions).</small></div><span id="ppPayPill" class="pro-master-pill individual">—</span></div>
    <div class="pp-tr-grid">
      <label>Payments<select id="ppPayOn"><option value="0">Off</option><option value="1">On</option></select></label>
      <label>Money<select id="ppPayEnv"><option value="sandbox">Test (Cashfree sandbox)</option><option value="production">Live (real money)</option></select></label>
      <label>AutoPay<select id="ppPayAuto"><option value="1">On</option><option value="0">Off</option></select></label>
      <button id="ppPaySave" class="activate-pro" type="button">Save</button>
    </div>
    <p id="ppPayMsg" role="status" aria-live="polite" class="muted"></p>
    <details class="pp-tr-list"><summary>Last payments</summary><div id="ppPayList" class="muted">—</div></details>
    <details class="pp-tr-list" id="ppApDetails"><summary>AutoPay mandates</summary><div id="ppApList" class="muted">—</div></details>
    <details class="pp-tr-list" id="ppProbeDetails"><summary>Check AutoPay with Cashfree (test, nothing is charged)</summary><div class="muted"><button id="ppProbeRun" class="ghost" type="button">Run the check</button> <span id="ppProbeMsg"></span><div id="ppProbeOut"></div></div></details>
  </div>
  <details class="pro-master-box pp-tools" id="ppTestBox">
    <summary class="pro-master-head"><div><strong>Test tools</strong><small>Try any Pro flow on one account, without payment: gift, free month, Pay once, AutoPay, time, mails. Every step runs the real code. Open to use.</small></div><span class="pro-master-pill individual">TEST</span></summary>
    <div class="pp-tr-find"><input id="ppTestEmail" type="email" placeholder="Find an account by email" autocomplete="off"><button id="ppTestFind" class="ghost" type="button">Find</button><button id="ppTestLoad" class="subtle" type="button">Check this account</button></div>
    <div class="pp-tr-state" id="ppTestState">No account checked yet.</div>
    <div class="pp-tr-steps">
      <div><b>1 · Free month</b><button type="button" class="ghost" data-tt="list-on">Add to free month list</button><button type="button" class="ghost" data-tt="list-off">Remove from list</button></div>
      <div><b>1b · Gift</b><button type="button" class="activate-pro" data-tt="gift">Send a test gift (7 days)</button></div>
      <div><b>2 · Pay once (test)</b><span id="ppTestPay"></span></div>
      <div><b>2b · AutoPay (test)</b><span id="ppTestAp"></span><button type="button" class="ghost" data-tt="ap_soon">Next charge in 2 days</button><button type="button" class="ghost" data-tt="ap_charge">Charge went through</button><button type="button" class="ghost" data-tt="ap_fail">Charge failed</button><button type="button" class="ghost" data-tt="ap_off">Shopper turns AutoPay off</button><button type="button" class="ghost" data-tt="ap_lapse">Renewal never came</button></div>
      <div><b>3 · Time</b><button type="button" class="ghost" data-tt="trial_soon">Free month ends in 2 days</button><button type="button" class="ghost" data-tt="pro_soon">Pro ends in 2 days</button><button type="button" class="ghost" data-tt="end">End Pro now</button><button type="button" class="ghost" data-tt="daily">Run daily job (mails)</button></div>
      <div><b>4 · Start again</b><button type="button" class="danger-soft" data-tt="reset">Back to a new Free account</button></div>
    </div>
    <p class="pro-admin-note">Gift test: 1b Send a test gift → open the site with that account → the gift popup → Claim (welcome card + mail) → 3 Pro ends in 2 days + Run daily job (reminder mail with the gift's name) → End Pro now. AutoPay test (no Cashfree, no money): 2b Start AutoPay (new account = free month starts, mail) → open the site with that account → Next charge in 2 days + Run daily job (reminder mail) → Charge went through (receipt, member number) → Charge failed (mail) → Shopper turns AutoPay off (mail). Pay once test: 2 Pay → 3 Pro ends in 2 days (Renew, AutoPay shows the extra month) → 4 Start again.</p>
    <p id="ppTestMsg" role="status" aria-live="polite" class="muted"></p>
  </details>`;
  /* the boxes go right after the account check (Master Pro Control was there till 15 Dec 2026) */
  ($('proAdminMsg')||card.lastElementChild).after(...box.children);

  /* ---- Gift Pro offers ---- */
  const escH=t=>String(t==null?'':t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const day=t=>t?new Date(t).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):'—';
  async function loadGifts(){
    if(!ok())return;
    const q=await api.rpc('pp_admin_gift_list',{p_limit:30});
    if(q.error){$('ppGiftList').textContent=/does not exist|PGRST202/.test(q.error.message||'')?'Run supabase-gift-pro-v1.sql once in Supabase first.':q.error.message;return;}
    const rows=q.data||[],live=rows.filter(r=>r.active);
    const pill=$('ppGiftPill');pill.textContent=live.length?`${live.length} LIVE`:'NONE LIVE';pill.className='pro-master-pill '+(live.length?'active':'individual');
    $('ppGiftList').innerHTML=rows.length?rows.map(r=>`<div class="pp-tr-row pp-gift-row"><span><b>${escH(r.name)}</b> · ${r.days} days · ${r.audience==='one'?escH(r.email||'one account'):AUDS[r.audience]||'everyone'}</span><small>${r.active?`open till ${day(r.claim_until)}`:'ended'} · claimed ${Number(r.claims)||0}${r.active?` <button type="button" class="danger-soft" data-gift-end="${r.id}">End now</button>`:''}</small></div>`).join(''):'No gifts yet.';
  }
  async function makeGift(){
    if(!ok())return;
    const name=$('ppGiftName').value.trim(),days=Math.round(Number($('ppGiftDays').value)),aud=$('ppGiftAud').value,email=$('ppGiftEmail').value.trim();
    if(name.length<2){say('ppGiftMsg','Give the gift a name, like "Diwali gift". Shoppers see it in the popup and the mail.',true);return;}
    if(!(days>=1&&days<=365)){say('ppGiftMsg','Days must be 1-365.',true);return;}
    if(aud==='one'&&!email){say('ppGiftMsg','Put the account email.',true);return;}
    const b=$('ppGiftMake');b.disabled=true;
    const q=await api.rpc('pp_admin_gift_create',{p_name:name,p_days:days,p_audience:aud,p_email:aud==='one'?email:null,p_claim_days:Number($('ppGiftClaim').value)||7});
    b.disabled=false;
    if(q.error){say('ppGiftMsg',/does not exist|PGRST202/.test(q.error.message||'')?'Run supabase-gift-pro-v1.sql once in Supabase first.':q.error.message,true);return;}
    say('ppGiftMsg',`"${name}" is live: ${aud==='all'?'every signed-in shopper':aud==='free'?'every signed-in Free account':aud==='pro'?'every paid Pro member':aud==='list'?'accounts on the list':email} will see the popup on the next visit.`);
    $('ppGiftName').value='';void loadGifts();
  }
  let endArm=0,endId='';
  async function endGift(id,btn){
    if(endId!==id||Date.now()-endArm>4000){endId=id;endArm=Date.now();btn.textContent='Press again to end';return;}
    btn.disabled=true;
    const q=await api.rpc('pp_admin_gift_end',{p_id:Number(id)});
    if(q.error){say('ppGiftMsg',q.error.message,true);btn.disabled=false;return;}
    say('ppGiftMsg','Gift ended: the popup is gone. Pro already claimed keeps its days.');void loadGifts();
  }
  $('ppGiftAud').addEventListener('change',()=>{$('ppGiftEmailL').hidden=$('ppGiftAud').value!=='one';});
  $('ppGiftMake').addEventListener('click',makeGift);
  $('ppGiftList').addEventListener('click',e=>{const b=e.target.closest('[data-gift-end]');if(b&&!b.disabled)endGift(b.dataset.giftEnd,b);});

  let mem=null;
  async function loadSetting(){
    if(!ok())return;
    const q=await api.rpc('pp_public_settings');
    mem=!q.error&&q.data&&q.data.membership||null;
    if(!mem){say('ppTrialMsg','Plan data "membership" is missing: run supabase-plans-v3.sql first.',true);return;}
    const on=mem.trial_on!==false&&Number(mem.trial_days)>0;
    $('ppTrialOn').value=on?'1':'0';$('ppTrialFor').value=WHO[mem.trial_for]?mem.trial_for:'all';$('ppTrialDays').value=Number(mem.trial_days)>0?Number(mem.trial_days):30;
    const pill=$('ppTrialPill');pill.textContent=on?'ON':'OFF';pill.className='pro-master-pill '+(on?'active':'inactive');
    const offers=mem.offers||{};
    const keys=Object.keys(offers).sort((a,b)=>(offers[a].months||0)-(offers[b].months||0));
    $('ppTestPay').innerHTML=keys.map(k=>`<button type="button" class="activate-pro" data-tt="pay" data-offer="${k}">Pay ₹${Number(offers[k].price)||0} · ${offers[k].months} months (test)</button>`).join('');
    $('ppTestAp').innerHTML=keys.map(k=>`<button type="button" class="activate-pro" data-tt="ap_start" data-offer="${k}">Start AutoPay · ₹${Number(offers[k].price)||0} / ${offers[k].months} months</button>`).join('');
  }
  async function saveSetting(){
    if(!ok()||!mem)return;
    const days=Math.round(Number($('ppTrialDays').value));
    if(!(days>=1&&days<=90)){say('ppTrialMsg','Days must be 1-90.',true);return;}
    const v=JSON.parse(JSON.stringify(mem));v.trial_on=$('ppTrialOn').value==='1';v.trial_for=$('ppTrialFor').value;v.trial_days=days;
    const b=$('ppTrialSave');b.disabled=true;
    const q=await api.rpc('pp_admin_save_setting',{set_key:'membership',set_value:v,set_public:true});
    b.disabled=false;
    if(q.error){say('ppTrialMsg',q.error.message,true);return;}
    say('ppTrialMsg',`Saved. Free month ${v.trial_on?'ON':'OFF'}${v.trial_on?` · ${days} days · ${WHO[v.trial_for]}`:''}. Shoppers see it on their next page load.`);
    await loadSetting();
  }
  async function loadList(){
    if(!ok())return;
    const q=await api.rpc('pp_admin_trial_list');
    if(q.error){$('ppTrialList').textContent=needSql(q.error);return;}
    const r=q.data||[];$('ppTrialListN').textContent=`(${r.length})`;
    $('ppTrialList').innerHTML=r.length?r.map(x=>`<div class="pp-tr-row"><span>${String(x.email||x.user_id).replace(/[<>&]/g,'')}</span><small>${x.used?'used':'not used yet'} · added ${fmt(x.added_at)}</small></div>`).join(''):'Nobody on the list yet. Pick an account in Test below and press "Add to free month list".';
  }
  function show(s){
    if(!s){$('ppTestState').textContent='No account checked yet.';return;}
    const plan=s.plan==='pro'?(s.source==='trial'?'Pro (free month)':'Pro (paid)'):'Free';
    const a=s.autopay;
    $('ppTestState').innerHTML=`<b>${String(s.email||uid()).replace(/[<>&]/g,'')}</b> · ${plan}${s.expires_at?` · ends ${fmt(s.expires_at)}`:''}<br><small>AutoPay: ${a?`${a.status} · ₹${Number(a.amount)||0} · next ${fmt(a.next)} · ${a.env==='sim'?'test (no Cashfree)':a.env==='production'?'LIVE':'Cashfree test'}`:`off · ${KIND[s.autopay_kind]||''}`}</small><br><small>${WHY[s.trial_check]||s.trial_check} · on list: ${s.on_list?'yes':'no'} · invited: ${s.invited?'yes':'no'} · alerts on: ${s.alerts} · paused: ${s.paused}</small>`;
  }
  async function check(){
    const u=uid();if(!u){say('ppTestMsg','Put a User UUID above, or find an account by email.',true);return;}
    const q=await api.rpc('pp_admin_trial_status',{p_uid:u});
    if(q.error){say('ppTestMsg',needSql(q.error),true);return;}
    show(q.data);say('ppTestMsg','');
  }
  async function find(){
    const e=String($('ppTestEmail').value||'').trim();if(!e)return;
    const q=await api.rpc('pp_admin_find_user',{p_email:e});
    if(q.error){say('ppTestMsg',needSql(q.error),true);return;}
    if(!q.data){say('ppTestMsg','No account with this email.',true);return;}
    $('proUserId').value=q.data;$('proUserId').dispatchEvent(new Event('input'));
    await check();if(typeof ppAdminProLoad==='function')void ppAdminProLoad();
  }
  let pay=null;
  async function loadPay(){
    if(!ok())return;
    const q=await api.rpc('pp_public_settings');
    pay=!q.error&&q.data&&q.data.payments||null;
    if(!pay){say('ppPayMsg','Run supabase-pay-v1.sql once in Supabase first.',true);return;}
    $('ppPayOn').value=pay.on?'1':'0';$('ppPayEnv').value=pay.env==='production'?'production':'sandbox';$('ppPayAuto').value=pay.autopay===false?'0':'1';
    const pill=$('ppPayPill');pill.textContent=(pay.on?(pay.env==='production'?'LIVE':'ON · TEST'):'OFF')+(pay.autopay===false?' · NO AUTOPAY':'');pill.className='pro-master-pill '+(pay.on?'active':'inactive');
  }
  async function savePay(){
    if(!ok())return;
    const v={on:$('ppPayOn').value==='1',env:$('ppPayEnv').value==='production'?'production':'sandbox',autopay:$('ppPayAuto').value==='1'};
    if(v.env==='production'&&(!pay||pay.env!=='production')&&!confirmLive){confirmLive=Date.now();say('ppPayMsg','Live = REAL money. Press Save once more to confirm (Live keys must be in Supabase secrets).',true);return;}
    confirmLive=0;
    const q=await api.rpc('pp_admin_save_setting',{set_key:'payments',set_value:v,set_public:true});
    if(q.error){say('ppPayMsg',q.error.message,true);return;}
    say('ppPayMsg',`Saved. Payments ${v.on?'ON':'OFF'} · ${v.env==='production'?'Live (real money)':'Test money'} · AutoPay ${v.autopay?'ON':'OFF'}. Shoppers see it on their next page load.`);
    await loadPay();
  }
  let confirmLive=0;
  async function loadPayList(){
    if(!ok())return;
    const q=await api.rpc('pp_admin_pay_orders',{p_limit:30});
    if(q.error){$('ppPayList').textContent=needSql(q.error).replace('supabase-trial-admin-v1.sql','supabase-pay-v1.sql');return;}
    const r=q.data||[];
    $('ppPayList').innerHTML=r.length?r.map(x=>`<div class="pp-tr-row"><span>${String(x.email||'—').replace(/[<>&]/g,'')} · ₹${Number(x.amount)||0} · ${x.offer==='pro_12m'?'12 months':x.offer==='pro_3m'?'3 months':String(x.offer).replace(/[<>&]/g,'')}</span><small>${x.status}${x.applied?' · Pro added':''} · ${x.env==='production'?'LIVE':'test'} · ${fmt(x.created_at)}</small></div>`).join(''):'No payments yet.';
  }
  async function loadApList(){
    if(!ok())return;
    const q=await api.rpc('pp_admin_autopay_list',{p_limit:30});
    if(q.error){$('ppApList').textContent=needSql(q.error).replace('supabase-trial-admin-v1.sql','supabase-autopay-v1.sql');return;}
    const r=q.data||[],K2={trial:'free month first',bonus:'paid + extra month',plain:'paid'};
    $('ppApList').innerHTML=r.length?r.map(x=>`<div class="pp-tr-row"><span>${String(x.email||'—').replace(/[<>&]/g,'')} · ₹${Number(x.amount)||0} / ${x.offer==='pro_12m'?'12 months':x.offer==='pro_3m'?'3 months':String(x.offer).replace(/[<>&]/g,'')} · ${K2[x.kind]||''}</span><small>${String(x.status).replace(/[<>&]/g,'')}${x.end_reason?' ('+String(x.end_reason).replace(/[<>&]/g,'')+')':''}${x.next_charge_at?' · next '+fmt(x.next_charge_at):''} · ${x.env==='production'?'LIVE':x.env==='sim'?'admin test':'test'} · ${fmt(x.created_at)}</small></div>`).join(''):'No AutoPay yet.';
  }
  /* asks the Cashfree TEST environment whether it takes our mandates (free month first / pay now + extra month, UPI + card, each offer) */
  async function probe(){
    const b=$('ppProbeRun');b.disabled=true;$('ppProbeMsg').textContent='Asking Cashfree…';$('ppProbeOut').innerHTML='';
    try{
      const ss=await api.auth.getSession(),tok=ss.data&&ss.data.session&&ss.data.session.access_token;
      const url=(typeof SUPABASE_URL!=='undefined'?SUPABASE_URL:api.supabaseUrl)+'/functions/v1/pp-pay';
      const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+tok,apikey:typeof SUPABASE_KEY!=='undefined'?SUPABASE_KEY:api.supabaseKey},body:JSON.stringify({action:'sub_probe'})}).then(x=>x.json());
      if(!r||!r.ok){$('ppProbeMsg').textContent='Not run: '+String(r&&(r.detail||r.error)||'no answer')+(r&&r.error==='unknown action'?' (deploy the new pp-pay function first)':'');return;}
      const rows=r.results||[],bad=rows.filter(x=>!x.ok).length;
      $('ppProbeMsg').textContent=bad?`${bad} of ${rows.length} not accepted`:`All ${rows.length} accepted by Cashfree`;
      $('ppProbeOut').innerHTML=rows.map(x=>`<div class="pp-tr-row"><span>${x.ok?'✓':'✗'} ${String(x.offer).replace(/[<>&]/g,'')} · ${x.kind} · ${x.method}</span><small>${x.ok?`status ${x.status} · every ${x.plan} · check ₹${x.auth} · first charge ${String(x.first_charge||'—').slice(0,10)}`:String(x.error).replace(/[<>&]/g,'')}</small></div>`).join('');
    }catch(e){$('ppProbeMsg').textContent='Not run: '+String(e&&e.message||e);}
    finally{b.disabled=false;}
  }
  let resetArm=0;
  async function act(btn){
    const u=uid();if(!u){say('ppTestMsg','Put a User UUID above, or find an account by email.',true);return;}
    const t=btn.dataset.tt;
    if(t==='reset'&&Date.now()-resetArm>4000){resetArm=Date.now();say('ppTestMsg','Press "Back to a new Free account" once more to confirm (membership and free month of this account are removed).',true);return;}
    let q;btn.disabled=true;
    if(t==='list-on'||t==='list-off')q=await api.rpc('pp_admin_trial_list_set',{p_uid:u,p_on:t==='list-on'});
    else if(t==='gift')q=await api.rpc('pp_admin_gift_create',{p_name:'Test gift',p_days:7,p_audience:'one',p_email:null,p_claim_days:1,p_uid:u});
    else q=await api.rpc('pp_admin_test',{p_uid:u,p_action:t,p_offer:btn.dataset.offer||null});
    btn.disabled=false;    if(q.error){say('ppTestMsg',needSql(q.error),true);return;}
    if(t==='gift'){say('ppTestMsg','Test gift (7 days) made for this account, open for 1 day. Open the site with this account: the gift popup shows.');void loadGifts();return;}
    show(q.data);
    const done={'list-on':'Added to the free month list.','list-off':'Removed from the list.',pay:'Test payment done: Pro is on, receipt mail queued, paused alerts are back on.',trial_soon:'Free month now ends in 2 days. Run the daily job to queue the reminder mail.',pro_soon:'Pro now ends in 2 days: the site shows Renew. Run the daily job for the mail.',ap_start:'AutoPay is on (test, no Cashfree): the same steps a real approval runs, mail included.',ap_soon:'Next AutoPay charge is in 2 days. Run the daily job to queue the reminder mail.',ap_charge:'AutoPay charge done: months added, receipt mail queued.',ap_fail:'AutoPay charge failed: mail goes in 30 minutes (not if the charge goes through before).',ap_off:'AutoPay is off for this account: mail sent, Pro stays till its end date.',ap_lapse:'The renewal never came: Pro ended, AutoPay closed as failed, mail sent.',end:'Pro ended. Alerts over the Free limit are paused.',daily:'Daily job done: plans checked and reminder / ended mails queued.',reset:'Back to a new Free account. The free month can be started again.'}[t]||'Done.';
    say('ppTestMsg',done+' Reload the site with this account to see it.');
    if(t.startsWith('list'))void loadList();
    if(typeof ppAdminProLoad==='function')void ppAdminProLoad();
  }
  $('ppTrialSave').addEventListener('click',saveSetting);
  $('ppPaySave').addEventListener('click',savePay);
  $('ppPayBox').querySelector('details').addEventListener('toggle',e=>{if(e.target.open)loadPayList();});
  $('ppApDetails').addEventListener('toggle',e=>{if(e.target.open)loadApList();});
  $('ppProbeRun').addEventListener('click',probe);
  $('ppTestFind').addEventListener('click',find);
  $('ppTestEmail').addEventListener('keydown',e=>{if(e.key==='Enter')find();});
  $('ppTestLoad').addEventListener('click',check);
  $('ppTestBox').addEventListener('click',e=>{const b=e.target.closest('[data-tt]');if(b&&!b.disabled)act(b);});
  $('ppTrialBox').querySelector('details').addEventListener('toggle',e=>{if(e.target.open)loadList();});
  let tries=0;(function boot(){if(ok()){loadSetting();loadPay();loadGifts();return;}if(++tries<40)setTimeout(boot,250);})();
})();
