/* PricePulse Admin: free month control + test the whole Pro flow without payment (12 Dec 2026).
   Needs supabase-trial-admin-v1.sql. Works on the account in "User UUID" above (or find one by email here).
   Free month setting = keys trial_on / trial_for / trial_days of the plan data "membership" (the same data the site reads). */
(function(){
  const $=id=>document.getElementById(id);
  const card=$('proAdminCard');if(!card)return;
  const ok=()=>typeof api!=='undefined'&&!!api;
  const say=(id,t,bad)=>{const e=$(id);if(!e)return;e.textContent=t;e.className=bad?'bad':'muted';};
  const needSql=e=>/function .* does not exist|Could not find the function|PGRST202/i.test(String(e&&e.message||e))?'Run supabase-trial-admin-v1.sql once in Supabase first.':String(e&&e.message||e);
  const uid=()=>String(($('proUserId')||{}).value||'').trim();
  const fmt=t=>t?new Date(t).toLocaleString('en-IN',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'—';
  const WHO={all:'Everyone (once per account and device)',invited:'Only friends who joined with an invite code',list:'Only accounts on my free month list'};
  const WHY={ok:'Can get the free month',off:'Free month is off',used:'Already used the free month / had Pro','not-invited':'Not invited, so no free month','not-listed':'Not on the free month list',signin:'—'};

  const box=document.createElement('div');
  box.innerHTML=`
  <div class="pro-master-box" id="ppTrialBox">
    <div class="pro-master-head"><div><strong>Free month</strong><small>30 days of Pro, free. For a shopper it starts by itself at the first price alert or compare. Turn it off any time.</small></div><span id="ppTrialPill" class="pro-master-pill individual">—</span></div>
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
    <div class="pro-master-head"><div><strong>Payments (Cashfree)</strong><small>OFF = checkout shows "launching soon" (admins can still pay to test). Test = Cashfree test money. Live = real money: switch only after testing.</small></div><span id="ppPayPill" class="pro-master-pill individual">—</span></div>
    <div class="pp-tr-grid">
      <label>Payments<select id="ppPayOn"><option value="0">Off</option><option value="1">On</option></select></label>
      <label>Money<select id="ppPayEnv"><option value="sandbox">Test (Cashfree sandbox)</option><option value="production">Live (real money)</option></select></label>
      <span></span>
      <button id="ppPaySave" class="activate-pro" type="button">Save</button>
    </div>
    <p id="ppPayMsg" role="status" aria-live="polite" class="muted"></p>
    <details class="pp-tr-list"><summary>Last payments</summary><div id="ppPayList" class="muted">—</div></details>
  </div>
  <div class="pro-master-box" id="ppTestBox">
    <div class="pro-master-head"><div><strong>Test the whole Pro flow (no payment)</strong><small>Works on the account in User UUID above. Every step runs the real code: plan, alerts, member page, mails. Nothing is charged.</small></div><span class="pro-master-pill individual">TEST</span></div>
    <div class="pp-tr-find"><input id="ppTestEmail" type="email" placeholder="Find an account by email" autocomplete="off"><button id="ppTestFind" class="ghost" type="button">Find</button><button id="ppTestLoad" class="subtle" type="button">Check this account</button></div>
    <div class="pp-tr-state" id="ppTestState">No account checked yet.</div>
    <div class="pp-tr-steps">
      <div><b>1 · Free month</b><button type="button" class="ghost" data-tt="list-on">Add to free month list</button><button type="button" class="ghost" data-tt="list-off">Remove from list</button><button type="button" class="activate-pro" data-tt="give">Give free month now</button></div>
      <div><b>2 · Payment (test)</b><span id="ppTestPay"></span></div>
      <div><b>3 · Time</b><button type="button" class="ghost" data-tt="trial_soon">Free month ends in 2 days</button><button type="button" class="ghost" data-tt="pro_soon">Pro ends in 2 days</button><button type="button" class="ghost" data-tt="end">End Pro now</button><button type="button" class="ghost" data-tt="daily">Run daily job (mails)</button></div>
      <div><b>4 · Start again</b><button type="button" class="danger-soft" data-tt="reset">Back to a new Free account</button></div>
    </div>
    <p class="pro-admin-note">Order to test: 1 Give free month → open the site with that account → 3 Free month ends in 2 days (renew mail, "Keep Pro") → End Pro now (alerts over 12 pause) → 2 Payment (receipt mail, member page, alerts back on) → 3 Pro ends in 2 days (Renew) → 4 Start again. Mails go out on the next mailer run.</p>
    <p id="ppTestMsg" role="status" aria-live="polite" class="muted"></p>
  </div>`;
  const after=card.querySelector('.pro-master-box');
  (after||card.lastElementChild).after(...box.children);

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
    $('ppTestPay').innerHTML=Object.keys(offers).sort((a,b)=>(offers[a].months||0)-(offers[b].months||0)).map(k=>`<button type="button" class="activate-pro" data-tt="pay" data-offer="${k}">Pay ₹${Number(offers[k].price)||0} · ${offers[k].months} months (test)</button>`).join('');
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
    $('ppTestState').innerHTML=`<b>${String(s.email||uid()).replace(/[<>&]/g,'')}</b> · ${plan}${s.expires_at?` · ends ${fmt(s.expires_at)}`:''}<br><small>${WHY[s.trial_check]||s.trial_check} · on list: ${s.on_list?'yes':'no'} · invited: ${s.invited?'yes':'no'} · alerts on: ${s.alerts} · paused: ${s.paused}</small>`;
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
    $('ppPayOn').value=pay.on?'1':'0';$('ppPayEnv').value=pay.env==='production'?'production':'sandbox';
    const pill=$('ppPayPill');pill.textContent=pay.on?(pay.env==='production'?'LIVE':'ON · TEST'):'OFF';pill.className='pro-master-pill '+(pay.on?'active':'inactive');
  }
  async function savePay(){
    if(!ok())return;
    const v={on:$('ppPayOn').value==='1',env:$('ppPayEnv').value==='production'?'production':'sandbox'};
    if(v.env==='production'&&(!pay||pay.env!=='production')&&!confirmLive){confirmLive=Date.now();say('ppPayMsg','Live = REAL money. Press Save once more to confirm (Live keys must be in Supabase secrets).',true);return;}
    confirmLive=0;
    const q=await api.rpc('pp_admin_save_setting',{set_key:'payments',set_value:v,set_public:true});
    if(q.error){say('ppPayMsg',q.error.message,true);return;}
    say('ppPayMsg',`Saved. Payments ${v.on?'ON':'OFF'} · ${v.env==='production'?'Live (real money)':'Test money'}. Shoppers see it on their next page load.`);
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
  let resetArm=0;
  async function act(btn){
    const u=uid();if(!u){say('ppTestMsg','Put a User UUID above, or find an account by email.',true);return;}
    const t=btn.dataset.tt;
    if(t==='reset'&&Date.now()-resetArm>4000){resetArm=Date.now();say('ppTestMsg','Press "Back to a new Free account" once more to confirm (membership and free month of this account are removed).',true);return;}
    let q;btn.disabled=true;
    if(t==='list-on'||t==='list-off')q=await api.rpc('pp_admin_trial_list_set',{p_uid:u,p_on:t==='list-on'});
    else if(t==='give')q=await api.rpc('pp_admin_give_trial',{p_uid:u,p_days:Number($('ppTrialDays').value)||null});
    else q=await api.rpc('pp_admin_test',{p_uid:u,p_action:t,p_offer:btn.dataset.offer||null});
    btn.disabled=false;
    if(q.error){say('ppTestMsg',needSql(q.error),true);return;}
    show(q.data);
    const done={'list-on':'Added to the free month list.','list-off':'Removed from the list.',give:'Free month started for this account.',pay:'Test payment done: Pro is on, receipt mail queued, paused alerts are back on.',trial_soon:'Free month now ends in 2 days. Run the daily job to queue the reminder mail.',pro_soon:'Pro now ends in 2 days: the site shows Renew. Run the daily job for the mail.',end:'Pro ended. Alerts over the Free limit are paused.',daily:'Daily job done: plans checked and reminder / ended mails queued.',reset:'Back to a new Free account. The free month can be started again.'}[t]||'Done.';
    say('ppTestMsg',done+' Reload the site with this account to see it.');
    if(t.startsWith('list'))void loadList();
    if(typeof ppAdminProLoad==='function')void ppAdminProLoad();
  }
  $('ppTrialSave').addEventListener('click',saveSetting);
  $('ppPaySave').addEventListener('click',savePay);
  $('ppPayBox').querySelector('details').addEventListener('toggle',e=>{if(e.target.open)loadPayList();});
  $('ppTestFind').addEventListener('click',find);
  $('ppTestEmail').addEventListener('keydown',e=>{if(e.key==='Enter')find();});
  $('ppTestLoad').addEventListener('click',check);
  $('ppTestBox').addEventListener('click',e=>{const b=e.target.closest('[data-tt]');if(b&&!b.disabled)act(b);});
  $('ppTrialBox').querySelector('details').addEventListener('toggle',e=>{if(e.target.open)loadList();});
  let tries=0;(function boot(){if(ok()){loadSetting();loadPay();return;}if(++tries<40)setTimeout(boot,250);})();
})();
