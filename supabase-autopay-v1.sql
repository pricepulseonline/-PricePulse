-- PricePulse Pro AutoPay (14 Dec 2026). Run in Supabase SQL Editor AFTER supabase-plans-v3.sql, supabase-emails-v1.sql,
-- supabase-trial-admin-v1.sql, supabase-member-card-v1.sql, supabase-pay-v1.sql and supabase-gift-pro-v1.sql. Safe to run again.
--
-- WHAT A SHOPPER GETS (owner, 14 Dec 2026)
--   AutoPay, first time      : 1 month of Pro FREE first, then the plan price is taken by itself, then every 3 / 12 months.
--   AutoPay, has paid before : the plan price is taken now + 1 EXTRA month (3 -> 4 months, 12 -> 13), then every 3 / 12 months.
--   AutoPay, free already used: the plan price is taken now, then every 3 / 12 months.
--   Pay once                 : no free month, Pro starts at once (supabase-pay-v1.sql, unchanged).
--   The free month / extra month is given ONCE per account (pp_pro_memberships.trial_at).
--   AutoPay off (My Account, or in the UPI app / bank) = nothing is taken again; Pro stays till its end date.
--   A renewal that did not go through = AutoPay is switched off, so nothing is taken months later by surprise.
--   The old free month WITHOUT a card (started by itself at the first alert / compare) is GONE: pp_start_trial + pp_trial_devices.
--
-- HOW IT WORKS (a shopper can never "make" an AutoPay from the browser)
--   1) site -> Edge Function pp-pay {action:"sub_create", offer, method}: pp_autopay_new decides what this account gets
--      (kind trial / bonus / plain), price + months from the plan data "membership" -> Cashfree subscription (mandate).
--   2) shopper approves the mandate in the Cashfree window (UPI AutoPay or card).
--   3) Cashfree webhook -> pp-pay/webhook, and the site asks pp-pay {action:"sub_status"}: the function asks Cashfree for the
--      subscription again, checks the amount, then calls pp_autopay_activate (once).
--   4) every later charge: webhook -> the function reads the payments from Cashfree -> pp_autopay_charge (once per payment).
--   Each charge is saved in pp_pay_orders too (order id PPA-...), so Admin "Last payments" and the receipt mail stay one system.
--
-- Settings (Admin > PricePulse Pro):
--   "payments".autopay                 true / false   AutoPay is offered at all (false = Pay once only; use it while Cashfree
--                                                     Subscriptions is not approved for Live)
--   "membership".trial_on/_for/_days   the free month / extra month switch (who gets it, how many days)
--   "membership".autopay_bonus_months  extra months for a member who paid before (1)
--   "membership".autopay_grace_days    Pro stays on this many days after a charge date, so a late debit never cuts Pro (2)

update public.pp_site_settings set value = jsonb_build_object('autopay', true) || value, updated_at = now() where key = 'payments';
update public.pp_site_settings set value = jsonb_build_object('autopay_bonus_months', 1, 'autopay_grace_days', 2) || value, updated_at = now() where key = 'membership';

-- ---------------------------------------------------------------------------------------------------------------
-- 1) the old free month without a card is gone
-- ---------------------------------------------------------------------------------------------------------------
drop function if exists public.pp_start_trial(text);
drop table if exists public.pp_trial_devices;

-- ---------------------------------------------------------------------------------------------------------------
-- 2) one row per mandate
-- ---------------------------------------------------------------------------------------------------------------
create table if not exists public.pp_autopay (
  sub_id          text primary key,                 -- our id, also used at Cashfree (PPS-...; SIM-... = Admin test, no Cashfree)
  user_id         uuid not null references auth.users(id) on delete cascade,
  offer           text not null,                    -- pro_3m / pro_12m
  amount          numeric(10,2) not null,           -- taken at every charge
  months          integer not null,                 -- Pro months per charge
  bonus_months    integer not null default 0,       -- extra months with the first payment (kind 'bonus')
  kind            text not null check (kind in ('trial','bonus','plain')),
  env             text not null,                    -- sandbox / production / sim
  method          text,                             -- upi / card
  status          text not null default 'created' check (status in ('created','active','paused','cancelled','failed','expired')),
  cf_sub_id       text,
  first_charge_at timestamptz not null,             -- first charge by itself (trial: the day the free month ends)
  next_charge_at  timestamptz,
  activated_at    timestamptz,
  ended_at        timestamptz,
  end_reason      text,                             -- user / upi-app / failed / replaced / duplicate / card / admin / never-approved
  last_fail_at    timestamptz,
  info            jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists pp_autopay_user_idx on public.pp_autopay(user_id, created_at desc);
create unique index if not exists pp_autopay_one_live on public.pp_autopay(user_id) where status in ('active','paused');
alter table public.pp_autopay enable row level security;   -- no policies: only the functions below and the Edge Function (service role) touch it

-- ---------------------------------------------------------------------------------------------------------------
-- 3) add months to Pro (one place: pay once, AutoPay, Admin test). New months go after the current end date.
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.pp_pro_add_months(p_uid uuid, p_months integer, p_ref text)
returns public.pp_pro_memberships language plpgsql security definer set search_path = public as $$
declare
  mem public.pp_pro_memberships;
  v_now timestamptz := now();
  v_on boolean;
begin
  if p_uid is null or coalesce(p_months, 0) <= 0 then raise exception 'user and months required'; end if;
  insert into public.pp_pro_memberships(user_id, status, claimed_at, updated_at)
  values (p_uid, 'pending', v_now, v_now) on conflict (user_id) do nothing;
  select * into mem from public.pp_pro_memberships where user_id = p_uid for update;
  v_on := mem.status = 'active' and (mem.expires_at is null or mem.expires_at > v_now);
  update public.pp_pro_memberships
     set status = 'active',
         activated_at = coalesce(activated_at, v_now),
         expires_at = (case when v_on and expires_at is not null then expires_at else v_now end) + make_interval(months => p_months),
         activation_source = 'plan-offer',
         activation_ref = p_ref,
         updated_at = v_now
   where user_id = p_uid
   returning * into mem;
  perform public.pp_plan_fit_alerts(p_uid);   -- paused alerts come back
  return mem;
end;
$$;
revoke all on function public.pp_pro_add_months(uuid, integer, text) from public, anon, authenticated;

-- apply an offer of the plan data (pay once + Admin test). NOT callable by shoppers.
create or replace function public.pp_apply_plan_offer(p_uid uuid, p_offer text, p_ref text default null)
returns public.pp_pro_memberships language plpgsql security definer set search_path = public as $$
declare
  off jsonb := public.pp_plan_cfg() -> 'offers' -> p_offer;
  v_months integer;
begin
  if p_uid is null or p_offer is null then raise exception 'user and offer required'; end if;
  if off is null then raise exception 'unknown offer %', p_offer; end if;
  v_months := greatest(0, coalesce((off ->> 'months')::integer, 0));
  if v_months = 0 then raise exception 'offer % gives nothing', p_offer; end if;
  return public.pp_pro_add_months(p_uid, v_months, coalesce(p_ref, p_offer));
end;
$$;
revoke all on function public.pp_apply_plan_offer(uuid, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 4) who still gets the free month / extra month with AutoPay
-- ---------------------------------------------------------------------------------------------------------------
-- 'ok' or the reason (off / used / not-invited / not-listed). used = this account already had its free or extra month.
create or replace function public.pp_trial_check(p_uid uuid)
returns text language plpgsql security definer stable set search_path = public as $$
declare
  cfg jsonb := public.pp_plan_cfg();
  v_days integer := coalesce((cfg ->> 'trial_days')::integer, 30);
  v_for text := coalesce(cfg ->> 'trial_for', 'all');
begin
  if p_uid is null then return 'signin'; end if;
  if coalesce((select (value ->> 'autopay')::boolean from public.pp_site_settings where key = 'payments'), true) = false then return 'off'; end if;
  if coalesce((cfg ->> 'trial_on')::boolean, true) = false or v_days <= 0 then return 'off'; end if;
  if exists (select 1 from public.pp_pro_memberships m where m.user_id = p_uid and m.trial_at is not null) then return 'used'; end if;
  if v_for = 'invited' and not exists (select 1 from public.pp_referrals r where r.referred_user_id = p_uid) then return 'not-invited'; end if;
  if v_for = 'list' and not exists (select 1 from public.pp_trial_list l where l.user_id = p_uid) then return 'not-listed'; end if;
  return 'ok';
end;
$$;
revoke all on function public.pp_trial_check(uuid) from public, anon, authenticated;

-- what a new AutoPay gives this account: 'trial' (free month first) / 'bonus' (pay now + extra month) / 'plain' (pay now)
create or replace function public.pp_autopay_kind(p_uid uuid)
returns text language sql security definer stable set search_path = public as $$
  select case
    when public.pp_trial_check(p_uid) <> 'ok' then 'plain'
    when exists (select 1 from public.pp_pro_memberships m where m.user_id = p_uid and m.member_no is not null) then 'bonus'   -- has paid before
    else 'trial' end;
$$;
revoke all on function public.pp_autopay_kind(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 5) a new mandate (Edge Function only). Decides kind, price, months and the first charge date.
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.pp_autopay_new(p_uid uuid, p_sub text, p_offer text, p_method text, p_env text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  cfg jsonb := public.pp_plan_cfg();
  off jsonb := cfg -> 'offers' -> p_offer;
  mem public.pp_pro_memberships;
  v_kind text;
  v_months integer;
  v_amount numeric;
  v_bonus integer := 0;
  v_grace integer := greatest(0, coalesce((cfg ->> 'autopay_grace_days')::integer, 2));
  v_days integer := coalesce((cfg ->> 'trial_days')::integer, 30);
  v_base timestamptz := now();
  v_first timestamptz;
begin
  if p_uid is null or p_sub is null then return jsonb_build_object('ok', false, 'why', 'user'); end if;
  v_months := coalesce((off ->> 'months')::integer, 0);
  v_amount := coalesce((off ->> 'price')::numeric, 0);
  if off is null or v_months <= 0 or v_amount <= 0 then return jsonb_build_object('ok', false, 'why', 'offer'); end if;
  perform pg_advisory_xact_lock(hashtext('pp_autopay:' || p_uid::text));
  if exists (select 1 from public.pp_autopay where user_id = p_uid and status in ('active','paused')) then
    return jsonb_build_object('ok', false, 'why', 'has');   -- one mandate per account
  end if;
  -- an earlier window that was never approved is closed (the Edge Function cancels it at Cashfree too)
  update public.pp_autopay set status = 'expired', ended_at = now(), end_reason = 'replaced', updated_at = now()
   where user_id = p_uid and status = 'created';
  v_kind := public.pp_autopay_kind(p_uid);
  if v_kind = 'bonus' then v_bonus := greatest(0, coalesce((cfg ->> 'autopay_bonus_months')::integer, 1)); end if;
  select * into mem from public.pp_pro_memberships where user_id = p_uid;
  if found and mem.status = 'active' and mem.expires_at is not null and mem.expires_at > now() then v_base := mem.expires_at; end if;
  if v_kind = 'trial' then
    v_first := v_base + make_interval(days => v_days);                                   -- the free month ends = first charge
  else
    v_first := v_base + make_interval(months => v_months + v_bonus) - make_interval(days => v_grace);   -- paid now; next charge just before Pro ends
  end if;
  -- 10:00 India time on that day (a charge is never due in the middle of the night)
  v_first := date_trunc('day', v_first at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata' + interval '10 hours';
  insert into public.pp_autopay(sub_id, user_id, offer, amount, months, bonus_months, kind, env, method, first_charge_at)
  values (p_sub, p_uid, p_offer, v_amount, v_months, v_bonus, v_kind, p_env, p_method, v_first);
  return jsonb_build_object('ok', true, 'kind', v_kind, 'amount', v_amount, 'months', v_months, 'bonus_months', v_bonus,
    'auth_amount', case when v_kind = 'trial' then 1 else v_amount end,     -- trial: Re 1 check, returned by the bank
    'auth_refund', v_kind = 'trial',
    'first_charge_at', v_first, 'trial_days', v_days);
end;
$$;
revoke all on function public.pp_autopay_new(uuid, text, text, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 6) the mandate was approved (Edge Function only, after Cashfree confirmed it and the amount). Runs ONCE per mandate.
--    trial        -> the free month starts (Pro till the first charge date + grace)
--    bonus / plain-> the first payment is saved (pp_pay_orders, id <sub>-A), months are added, receipt mail
--    Answer live=false = the mandate must be cancelled at Cashfree (the account already has another one / free month used).
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.pp_autopay_activate(p_sub text, p_method text default null, p_next timestamptz default null, p_info jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  a public.pp_autopay;
  mem public.pp_pro_memberships;
  cfg jsonb := public.pp_plan_cfg();
  v_grace integer := greatest(0, coalesce((cfg ->> 'autopay_grace_days')::integer, 2));
  v_live boolean;
  v_first boolean;
  v_order text;
  v_bonus integer := 0;
  n integer;
begin
  select * into a from public.pp_autopay where sub_id = p_sub for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'no sub'); end if;
  if a.status in ('active','paused') then return jsonb_build_object('ok', true, 'already', true, 'live', true, 'kind', a.kind); end if;
  if a.activated_at is not null or not (a.status = 'created' or (a.status = 'expired' and a.end_reason = 'replaced')) then
    return jsonb_build_object('ok', false, 'why', a.status, 'live', false);
  end if;
  perform pg_advisory_xact_lock(hashtext('pp_autopay:' || a.user_id::text));
  v_live := not exists (select 1 from public.pp_autopay where user_id = a.user_id and status in ('active','paused') and sub_id <> p_sub);
  select * into mem from public.pp_pro_memberships where user_id = a.user_id;

  if a.kind = 'trial' then
    -- nothing was paid: a second mandate or a second free month is simply refused (Re 1 goes back by itself)
    if not v_live or (found and mem.trial_at is not null) then
      update public.pp_autopay set status = 'cancelled', ended_at = now(), end_reason = case when v_live then 'free-used' else 'duplicate' end,
             info = info || coalesce(p_info, '{}'::jsonb), updated_at = now() where sub_id = p_sub;
      return jsonb_build_object('ok', false, 'why', case when v_live then 'used' else 'other' end, 'live', false);
    end if;
    insert into public.pp_pro_memberships(user_id, status, claimed_at, activated_at, expires_at, activation_source, activation_ref, trial_at, updated_at)
    values (a.user_id, 'active', now(), now(), a.first_charge_at + make_interval(days => v_grace), 'trial', p_sub, now(), now())
    on conflict (user_id) do update
      set status = 'active', activated_at = coalesce(public.pp_pro_memberships.activated_at, now()),
          expires_at = a.first_charge_at + make_interval(days => v_grace),
          activation_source = 'trial', activation_ref = p_sub, trial_at = now(), updated_at = now()
    returning * into mem;
    perform public.pp_plan_fit_alerts(a.user_id);
    perform public.pp_email_trial(a.user_id, a.first_charge_at,
      jsonb_build_object('amount', a.amount, 'months', a.months, 'charge_at', a.first_charge_at, 'method', coalesce(p_method, a.method)));
  else
    -- the first payment was taken with the approval: it is never lost, even when this mandate itself must be closed
    v_order := p_sub || '-A';
    if a.bonus_months > 0 and not (found and mem.trial_at is not null) then v_bonus := a.bonus_months; end if;   -- the extra month is given once
    insert into public.pp_pay_orders(order_id, user_id, offer, amount, months, env, status, applied, paid_at, cf_payment_id, info)
    values (v_order, a.user_id, a.offer, a.amount, a.months + v_bonus, a.env, 'paid', true, now(), p_info ->> 'payment_id',
            jsonb_build_object('autopay', p_sub, 'method', coalesce(p_method, a.method), 'kind', a.kind))
    on conflict (order_id) do nothing;
    get diagnostics n = row_count;
    if n > 0 then
      v_first := not exists (select 1 from public.pp_pro_memberships where user_id = a.user_id and member_no is not null);
      mem := public.pp_pro_add_months(a.user_id, a.months + v_bonus, v_order);
      if v_bonus > 0 then
        update public.pp_pro_memberships set trial_at = coalesce(trial_at, now()) where user_id = a.user_id;   -- extra month used
      end if;
      update public.pp_email_queue set status = 'skipped', error_message = 'paid after' where type = 'pay_failed' and user_id = a.user_id and status = 'pending';
      perform public.pp_email_receipt(a.user_id,
        'Pro · ' || a.months || ' months' || case when v_bonus > 0 then ' + ' || v_bonus || ' free' else '' end,
        a.amount, v_order, mem.expires_at, v_first,
        case when v_live then jsonb_build_object('autopay', true, 'next_charge', coalesce(p_next, a.first_charge_at), 'bonus_months', v_bonus)
             else jsonb_build_object('bonus_months', v_bonus) end);
    end if;
  end if;

  update public.pp_autopay
     set status = case when v_live then 'active' else 'cancelled' end,
         method = coalesce(p_method, method), activated_at = now(),
         next_charge_at = case when v_live then coalesce(p_next, first_charge_at) end,
         ended_at = case when v_live then null else now() end,
         end_reason = case when v_live then null else 'duplicate' end,
         info = info || coalesce(p_info, '{}'::jsonb), updated_at = now()
   where sub_id = p_sub;
  return jsonb_build_object('ok', true, 'live', v_live, 'kind', a.kind, 'expires_at', mem.expires_at);
end;
$$;
revoke all on function public.pp_autopay_activate(text, text, timestamptz, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 7) a charge by itself went through (Edge Function only, read from Cashfree). ONCE per payment (order id PPA-<payment>).
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.pp_autopay_charge(p_sub text, p_pay_id text, p_amount numeric, p_next timestamptz default null, p_info jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  a public.pp_autopay;
  mem public.pp_pro_memberships;
  v_order text := 'PPA-' || p_pay_id;
  v_first boolean;
  n integer;
begin
  if coalesce(p_pay_id, '') = '' then return jsonb_build_object('ok', false, 'why', 'no payment id'); end if;
  select * into a from public.pp_autopay where sub_id = p_sub for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'no sub'); end if;
  if a.activated_at is null then return jsonb_build_object('ok', false, 'why', 'not approved'); end if;
  if p_amount is distinct from a.amount then   -- never add Pro for a different amount; Admin sees it
    update public.pp_autopay set info = info || jsonb_build_object('mismatch', jsonb_build_object('payment', p_pay_id, 'amount', p_amount)), updated_at = now() where sub_id = p_sub;
    return jsonb_build_object('ok', false, 'why', 'amount');
  end if;
  insert into public.pp_pay_orders(order_id, user_id, offer, amount, months, env, status, applied, paid_at, cf_payment_id, info)
  values (v_order, a.user_id, a.offer, a.amount, a.months, a.env, 'paid', true, now(), p_pay_id,
          jsonb_build_object('autopay', p_sub, 'method', a.method) || coalesce(p_info, '{}'::jsonb))
  on conflict (order_id) do nothing;
  get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('ok', true, 'already', true); end if;
  v_first := not exists (select 1 from public.pp_pro_memberships where user_id = a.user_id and member_no is not null);
  mem := public.pp_pro_add_months(a.user_id, a.months, v_order);
  update public.pp_autopay
     set next_charge_at = case when status in ('active','paused')
                               then coalesce(p_next, greatest(coalesce(next_charge_at, first_charge_at), now() - interval '3 days') + make_interval(months => months)) end,
         last_fail_at = null, info = (info - 'fail_reason') || jsonb_build_object('charges', coalesce((info ->> 'charges')::integer, 0) + 1), updated_at = now()
   where sub_id = p_sub returning * into a;
  update public.pp_email_queue set status = 'skipped', error_message = 'paid after' where type = 'autopay_failed' and user_id = a.user_id and status = 'pending';
  perform public.pp_email_receipt(a.user_id, 'Pro · ' || a.months || ' months', a.amount, v_order, mem.expires_at, v_first,
    case when a.status = 'active' then jsonb_build_object('autopay', true, 'next_charge', a.next_charge_at) else '{}'::jsonb end);
  return jsonb_build_object('ok', true, 'expires_at', mem.expires_at, 'next_charge_at', a.next_charge_at);
end;
$$;
revoke all on function public.pp_autopay_charge(text, text, numeric, timestamptz, jsonb) from public, anon, authenticated;

-- a charge by itself failed (the bank may still retry the same day). ONE mail per mandate per day, 30 minutes later
-- (a retry that goes through in between cancels it). Pro and the mandate stay as they are: see pp_autopay_lapsed.
create or replace function public.pp_autopay_failed(p_sub text, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  a public.pp_autopay;
  v_id bigint;
begin
  select * into a from public.pp_autopay where sub_id = p_sub for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'no sub'); end if;
  if a.status not in ('active','paused') then return jsonb_build_object('ok', true, 'status', a.status); end if;
  update public.pp_autopay set last_fail_at = now(), info = info || jsonb_build_object('fail_reason', left(coalesce(p_reason, ''), 200)), updated_at = now() where sub_id = p_sub;
  v_id := public.pp_email_enqueue('autopay_failed', a.user_id, (select email from auth.users where id = a.user_id),
    jsonb_build_object('amount', a.amount, 'plan', 'Pro · ' || a.months || ' months', 'offer', a.offer, 'method', a.method,
      'pro_till', (select expires_at from public.pp_pro_memberships where user_id = a.user_id),
      'name', (select nullif(trim(full_name), '') from public.profiles where id = a.user_id)),
    'apfail:' || p_sub || ':' || (now() at time zone 'Asia/Kolkata')::date);
  if v_id is not null then update public.pp_email_queue set send_after = now() + interval '30 minutes' where id = v_id; end if;
  return jsonb_build_object('ok', true, 'mail', v_id is not null);
end;
$$;
revoke all on function public.pp_autopay_failed(text, text) from public, anon, authenticated;

-- the mandate ended (Edge Function only): p_status cancelled / failed / expired. A mandate that was live -> "AutoPay is off" mail, once.
create or replace function public.pp_autopay_end(p_sub text, p_status text, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  a public.pp_autopay;
  mem public.pp_pro_memberships;
  v_was text;
begin
  if p_status not in ('cancelled','failed','expired') then raise exception 'bad status %', p_status; end if;
  select * into a from public.pp_autopay where sub_id = p_sub for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'no sub'); end if;
  if a.status in ('cancelled','failed','expired') then return jsonb_build_object('ok', true, 'already', true, 'status', a.status); end if;
  v_was := a.status;
  update public.pp_autopay set status = p_status, ended_at = now(), end_reason = coalesce(p_reason, end_reason), next_charge_at = null, updated_at = now() where sub_id = p_sub;
  if v_was in ('active','paused') then
    select * into mem from public.pp_pro_memberships where user_id = a.user_id;
    perform public.pp_email_enqueue('autopay_off', a.user_id, (select email from auth.users where id = a.user_id),
      jsonb_build_object('reason', coalesce(p_reason, p_status), 'amount', a.amount, 'offer', a.offer,
        'pro_till', case when mem.status = 'active' and mem.expires_at > now() then mem.expires_at end,
        'trial', coalesce(mem.activation_source = 'trial', false),
        'name', (select nullif(trim(full_name), '') from public.profiles where id = a.user_id)),
      'apoff:' || p_sub);
    perform public.pp_email_kick();
  end if;
  return jsonb_build_object('ok', true, 'status', p_status, 'was', v_was);
end;
$$;
revoke all on function public.pp_autopay_end(text, text, text) from public, anon, authenticated;

-- paused / resumed by the shopper in the UPI app
create or replace function public.pp_autopay_pause(p_sub text, p_paused boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  update public.pp_autopay set status = case when p_paused then 'paused' else 'active' end, updated_at = now()
   where sub_id = p_sub and status = case when p_paused then 'active' else 'paused' end;
  return jsonb_build_object('ok', true, 'changed', found);
end;
$$;
revoke all on function public.pp_autopay_pause(text, boolean) from public, anon, authenticated;

-- mandates whose renewal did not come: the charge day passed and Pro has ended. The Edge Function cancels them at Cashfree
-- and ends them here ('failed'), so nothing is taken months later. An hourly job wakes the function only when there is one.
create or replace function public.pp_autopay_lapsed()
returns table(sub_id text, env text) language sql security definer stable set search_path = public as $$
  select a.sub_id, a.env from public.pp_autopay a
   where a.status in ('active','paused')
     and coalesce(a.next_charge_at, a.first_charge_at) < now() - interval '1 day'
     and not exists (select 1 from public.pp_pro_memberships m where m.user_id = a.user_id and m.status = 'active' and m.expires_at > now());
$$;
revoke all on function public.pp_autopay_lapsed() from public, anon, authenticated;

create or replace function public.pp_autopay_sweep_kick()
returns void language plpgsql security definer set search_path = public as $$
begin
  begin
    if exists (select 1 from public.pp_autopay_lapsed()) and exists (select 1 from pg_extension where extname = 'pg_net') then
      perform net.http_post(url := 'https://akdrydxbvdtadmcphhxj.supabase.co/functions/v1/pp-pay',
        headers := '{"Content-Type":"application/json"}'::jsonb, body := '{"action":"sweep"}'::jsonb, timeout_milliseconds := 20000);
    end if;
  exception when others then null;
  end;
end $$;
revoke all on function public.pp_autopay_sweep_kick() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'pp-autopay-sweep') then perform cron.unschedule('pp-autopay-sweep'); end if;
    perform cron.schedule('pp-autopay-sweep', '20 * * * *', 'select public.pp_autopay_sweep_kick()');
  else
    raise notice 'pg_cron not enabled: add an hourly job in Supabase > Integrations > Cron: select public.pp_autopay_sweep_kick()';
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 8) the person's own plan (site + extension): the old columns + AutoPay
--    autopay        null / 'active' / 'paused'      autopay_next   the next charge date (trial: the day the free month ends)
--    autopay_kind   what a NEW AutoPay gives this account now: trial / bonus / plain (null = AutoPay is switched off)
--    gift           Pro now comes from a gift: its name ("Diwali gift", supabase-gift-pro-v1.sql)
--    trial_available = autopay_kind is 'trial'
-- ---------------------------------------------------------------------------------------------------------------
drop function if exists public.pp_get_my_plan();
create function public.pp_get_my_plan()
returns table(
  plan text, pro_active boolean, pro_expires_at timestamptz,
  alert_limit integer, alerts_used integer, renewal_window boolean, offer text,
  trial boolean, trial_available boolean, alerts_paused integer,
  autopay text, autopay_next timestamptz, autopay_amount numeric, autopay_offer text, autopay_method text, autopay_kind text,
  gift text
)
language plpgsql security definer stable set search_path = public as $$
declare
  uid uuid := auth.uid();
  mem record;
  ap record;
  v_pro boolean;
  v_window boolean;
  v_kind text;
  v_days integer := coalesce((public.pp_plan_cfg() ->> 'renew_days')::integer, 30);
begin
  if uid is null then return; end if;
  select * into mem from public.pp_pro_memberships where user_id = uid;
  select * into ap from public.pp_autopay a where a.user_id = uid and a.status in ('active','paused') limit 1;
  v_pro := public.pp_plan_pro_active(uid);
  -- renew window: paid Pro near its end and no AutoPay that renews it by itself
  v_window := v_pro and coalesce(mem.activation_source, '') <> 'trial'
              and mem.expires_at is not null and mem.expires_at <= now() + make_interval(days => v_days)
              and ap.status is distinct from 'active';
  if coalesce((select (value ->> 'autopay')::boolean from public.pp_site_settings where key = 'payments'), true) then
    v_kind := public.pp_autopay_kind(uid);
  end if;
  return query select
    case when v_pro then 'pro' else 'free' end,
    v_pro, case when v_pro then mem.expires_at end,
    public.pp_plan_alert_limit(uid),
    (select count(*)::integer from public.pp_deal_alerts a where a.user_id = uid and a.status = 'active'),
    v_window,
    case when not v_pro then 'new' when mem.activation_source = 'trial' then 'trial' when v_window then 'renew' else 'active' end,
    v_pro and mem.activation_source = 'trial',
    coalesce(v_kind = 'trial', false),
    (select count(*)::integer from public.pp_deal_alerts a where a.user_id = uid and a.status = 'paused' and a.plan_paused),
    ap.status::text, coalesce(ap.next_charge_at, ap.first_charge_at), ap.amount, ap.offer::text, ap.method::text, v_kind,
    case when v_pro then (select g.name from public.pp_pro_gifts g where mem.activation_ref = 'gift:' || g.id) end;
end;
$$;
revoke all on function public.pp_get_my_plan() from public, anon;
grant execute on function public.pp_get_my_plan() to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 9) Admin: one account's facts, the AutoPay list, and the test tools (no money moves, no Cashfree: sub id SIM-...)
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.pp_admin_trial_status(p_uid uuid)
returns jsonb language plpgsql security definer stable set search_path = public as $$
declare mem public.pp_pro_memberships; ap public.pp_autopay;
begin
  if not public.pp_is_price_admin() then raise exception 'PricePulse admin access required'; end if;
  select * into mem from public.pp_pro_memberships where user_id = p_uid;
  select * into ap from public.pp_autopay where user_id = p_uid and status in ('active','paused') limit 1;
  return jsonb_build_object(
    'email', (select email from auth.users where id = p_uid),
    'plan', public.pp_plan_key(p_uid),
    'status', mem.status, 'source', mem.activation_source, 'expires_at', mem.expires_at, 'trial_at', mem.trial_at,
    'trial_check', public.pp_trial_check(p_uid),
    'autopay_kind', public.pp_autopay_kind(p_uid),
    'autopay', case when ap.sub_id is not null then jsonb_build_object('sub', ap.sub_id, 'status', ap.status, 'kind', ap.kind, 'offer', ap.offer,
                 'amount', ap.amount, 'next', coalesce(ap.next_charge_at, ap.first_charge_at), 'env', ap.env, 'method', ap.method) end,
    'on_list', exists (select 1 from public.pp_trial_list l where l.user_id = p_uid),
    'invited', exists (select 1 from public.pp_referrals r where r.referred_user_id = p_uid),
    'alerts', (select count(*) from public.pp_deal_alerts a where a.user_id = p_uid and a.status = 'active'),
    'paused', (select count(*) from public.pp_deal_alerts a where a.user_id = p_uid and a.status = 'paused' and a.plan_paused));
end;
$$;
revoke all on function public.pp_admin_trial_status(uuid) from public, anon;
grant execute on function public.pp_admin_trial_status(uuid) to authenticated;

create or replace function public.pp_admin_autopay_list(p_limit integer default 30)
returns table(sub_id text, email text, offer text, amount numeric, kind text, env text, method text, status text, end_reason text,
              next_charge_at timestamptz, created_at timestamptz, activated_at timestamptz, ended_at timestamptz)
language plpgsql security definer stable set search_path = public as $$
begin
  if not public.pp_is_price_admin() then raise exception 'PricePulse admin access required'; end if;
  return query select a.sub_id, u.email::text, a.offer, a.amount, a.kind, a.env, a.method, a.status, a.end_reason,
      coalesce(a.next_charge_at, case when a.status in ('active','paused') then a.first_charge_at end), a.created_at, a.activated_at, a.ended_at
    from public.pp_autopay a left join auth.users u on u.id = a.user_id
   where a.status <> 'expired' or a.activated_at is not null      -- windows that were opened and never approved are not shown
   order by a.created_at desc limit greatest(1, least(coalesce(p_limit, 30), 200));
end;
$$;
revoke all on function public.pp_admin_autopay_list(integer) from public, anon;
grant execute on function public.pp_admin_autopay_list(integer) to authenticated;

-- Test tools for one account:
--    'pay'        pay once: the offer is applied + the receipt mail (ref TEST-...)
--    'ap_start'   AutoPay approved for p_offer: runs exactly what a real approval runs (free month / pay now + extra month / pay now)
--    'ap_soon'    the next AutoPay charge is in 2 days (reminder mail with the daily job)
--    'ap_charge'  the AutoPay charge went through (months added, receipt)      'ap_fail'  the charge failed (mail)
--    'ap_off'     AutoPay switched off by the shopper                          'ap_lapse' the renewal never came: AutoPay ends as failed
--    'trial_soon' the free month ends in 2 days     'pro_soon' Pro ends in 2 days (renew window)
--    'end'        Pro / free month ends now (alerts over the Free limit pause)
--    'daily'      runs the daily job now (pause alerts, reminder / ended mails)
--    'reset'      back to a new Free account (membership, free month, gifts claimed and AutoPay removed, paused alerts back on)
create or replace function public.pp_admin_test(p_uid uuid, p_action text, p_offer text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  mem public.pp_pro_memberships;
  off jsonb;
  v_ref text := to_char(clock_timestamp(), 'YYYYMMDDHH24MISSMS');
  v_first boolean;
  v_sub text;
  r jsonb;
begin
  if not public.pp_is_price_admin() then raise exception 'PricePulse admin access required'; end if;
  if p_uid is null then raise exception 'user required'; end if;
  select sub_id into v_sub from public.pp_autopay where user_id = p_uid and status in ('active','paused') limit 1;
  if p_action = 'pay' then
    off := public.pp_plan_cfg() -> 'offers' -> p_offer;
    if off is null then raise exception 'unknown offer %', p_offer; end if;
    if v_sub is not null then raise exception 'AutoPay is on for this account: Pro renews by itself'; end if;
    v_first := not exists (select 1 from public.pp_pro_memberships where user_id = p_uid and member_no is not null);
    mem := public.pp_apply_plan_offer(p_uid, p_offer, 'TEST-' || v_ref);
    update public.pp_pro_memberships set activated_by = auth.uid() where user_id = p_uid;
    perform public.pp_email_receipt(p_uid, 'Pro · ' || (off ->> 'months') || ' months', (off ->> 'price')::numeric, 'TEST-' || v_ref, mem.expires_at, v_first);
  elsif p_action = 'ap_start' then
    r := public.pp_autopay_new(p_uid, 'SIM-' || v_ref, p_offer, 'upi', 'sim');
    if not (r ->> 'ok')::boolean then raise exception 'AutoPay not started: %', case r ->> 'why' when 'has' then 'this account already has AutoPay' when 'offer' then 'unknown offer' else r ->> 'why' end; end if;
    r := public.pp_autopay_activate('SIM-' || v_ref, 'upi', null, jsonb_build_object('payment_id', 'SIM' || v_ref));
  elsif p_action in ('ap_soon', 'ap_charge', 'ap_fail', 'ap_off', 'ap_lapse') then
    if v_sub is null then raise exception 'This account has no AutoPay running'; end if;
    if p_action = 'ap_soon' then
      update public.pp_autopay set next_charge_at = now() + interval '2 days', updated_at = now() where sub_id = v_sub;
      update public.pp_pro_memberships set expires_at = now() + interval '2 days' + make_interval(days => greatest(0, coalesce((public.pp_plan_cfg() ->> 'autopay_grace_days')::integer, 2))), updated_at = now()
       where user_id = p_uid and status = 'active';
    elsif p_action = 'ap_charge' then
      r := public.pp_autopay_charge(v_sub, 'SIM' || v_ref, (select amount from public.pp_autopay where sub_id = v_sub));
    elsif p_action = 'ap_fail' then
      r := public.pp_autopay_failed(v_sub, 'test: charge failed');
    elsif p_action = 'ap_off' then
      r := public.pp_autopay_end(v_sub, 'cancelled', 'user');
    else
      update public.pp_pro_memberships set expires_at = now() - interval '1 minute', updated_at = now() where user_id = p_uid and status = 'active';
      perform public.pp_plan_fit_alerts(p_uid);
      r := public.pp_autopay_end(v_sub, 'failed', 'failed');
    end if;
  elsif p_action = 'trial_soon' then
    update public.pp_pro_memberships set expires_at = now() + interval '2 days', updated_at = now()
     where user_id = p_uid and activation_source = 'trial' and status = 'active';
    if not found then raise exception 'This account has no free month running'; end if;
  elsif p_action = 'pro_soon' then
    update public.pp_pro_memberships set expires_at = now() + interval '2 days', updated_at = now()
     where user_id = p_uid and coalesce(activation_source, '') <> 'trial' and status = 'active';
    if not found then raise exception 'This account has no paid Pro running'; end if;
  elsif p_action = 'end' then
    update public.pp_pro_memberships set expires_at = now() - interval '1 minute', updated_at = now()
     where user_id = p_uid and status = 'active';
    if not found then raise exception 'This account has no Pro running'; end if;
    perform public.pp_plan_fit_alerts(p_uid);
  elsif p_action = 'daily' then
    perform public.pp_plan_daily();
    perform public.pp_email_daily();
  elsif p_action = 'reset' then
    if exists (select 1 from public.pp_autopay where user_id = p_uid and status in ('active','paused') and env <> 'sim') then
      raise exception 'This account has a real AutoPay mandate at Cashfree: switch it off in My Account first';
    end if;
    delete from public.pp_autopay where user_id = p_uid;
    delete from public.pp_pro_gift_claims where user_id = p_uid;
    delete from public.pp_pro_memberships where user_id = p_uid;
    update public.pp_deal_alerts set status = 'active', plan_paused = false, updated_at = now()
     where user_id = p_uid and status = 'paused' and plan_paused;
    perform public.pp_plan_fit_alerts(p_uid);
  else
    raise exception 'unknown test action %', p_action;
  end if;
  return public.pp_admin_trial_status(p_uid);
end;
$$;
revoke all on function public.pp_admin_test(uuid, text, text) from public, anon;
grant execute on function public.pp_admin_test(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 10) the Edge Function pp-pay runs as service_role: exactly what it needs, nothing more
-- ---------------------------------------------------------------------------------------------------------------
grant select, update on public.pp_autopay to service_role;
grant select on public.pp_pro_memberships to service_role;
grant execute on function public.pp_autopay_new(uuid, text, text, text, text) to service_role;
grant execute on function public.pp_autopay_activate(text, text, timestamptz, jsonb) to service_role;
grant execute on function public.pp_autopay_charge(text, text, numeric, timestamptz, jsonb) to service_role;
grant execute on function public.pp_autopay_failed(text, text) to service_role;
grant execute on function public.pp_autopay_end(text, text, text) to service_role;
grant execute on function public.pp_autopay_pause(text, boolean) to service_role;
grant execute on function public.pp_autopay_lapsed() to service_role;
