-- PricePulse free month control + test tools (12 Dec 2026). Run in Supabase SQL Editor AFTER supabase-plans-v3.sql
-- and supabase-emails-v1.sql. Safe to run again.
--
--   Plan data "membership" gets 2 keys (Admin > PricePulse Pro > Free month):
--     trial_on   true / false        the free month is offered at all
--     trial_for  'all'               every account, once (and once per device)
--                'invited'           only accounts that joined with an invite (referral) code
--                'list'              only accounts the admin put on the free month list
--   An admin can also give the free month to one account right now (any mode, even when it is off).
--
--   Test tools (admin only, for one selected account, no payment): pay for an offer (same steps a real payment will run,
--   receipt mail included), free month ends in 2 days, Pro ends in 2 days, end Pro now, run the daily job, back to Free.

-- 1) the 2 new keys (existing values are kept)
update public.pp_site_settings
   set value = jsonb_build_object('trial_on', true, 'trial_for', 'all') || value, updated_at = now()
 where key = 'membership';

-- 2) the free month list
create table if not exists public.pp_trial_list (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now(),
  added_by uuid
);
alter table public.pp_trial_list enable row level security;   -- no policies: only the functions below touch it

create or replace function public.pp_is_price_admin()
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.pp_price_admins where user_id = auth.uid());
$$;
revoke all on function public.pp_is_price_admin() from public, anon;
grant execute on function public.pp_is_price_admin() to authenticated;

-- 3) can this account still get the free month? 'ok' or the reason (off / used / not-invited / not-listed)
create or replace function public.pp_trial_check(p_uid uuid)
returns text language plpgsql security definer stable set search_path = public as $$
declare
  cfg jsonb := public.pp_plan_cfg();
  v_days integer := coalesce((cfg ->> 'trial_days')::integer, 30);
  v_for text := coalesce(cfg ->> 'trial_for', 'all');
  mem public.pp_pro_memberships;
begin
  if p_uid is null then return 'signin'; end if;
  if coalesce((cfg ->> 'trial_on')::boolean, true) = false or v_days <= 0 then return 'off'; end if;
  select * into mem from public.pp_pro_memberships where user_id = p_uid;
  if found and (mem.trial_at is not null or mem.activated_at is not null) then return 'used'; end if;
  if v_for = 'invited' and not exists (select 1 from public.pp_referrals r where r.referred_user_id = p_uid) then return 'not-invited'; end if;
  if v_for = 'list' and not exists (select 1 from public.pp_trial_list l where l.user_id = p_uid) then return 'not-listed'; end if;
  return 'ok';
end;
$$;
revoke all on function public.pp_trial_check(uuid) from public, anon, authenticated;

-- 4) start the free month (first real use) - now follows the Admin switch and "who gets it"
create or replace function public.pp_start_trial(p_device text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  mem public.pp_pro_memberships;
  v_days integer := coalesce((public.pp_plan_cfg() ->> 'trial_days')::integer, 30);
  v_dev text := nullif(left(trim(coalesce(p_device, '')), 80), '');
  v_why text := public.pp_trial_check(uid);
begin
  if v_why <> 'ok' then return jsonb_build_object('ok', false, 'why', v_why); end if;
  if v_dev is not null and exists (select 1 from public.pp_trial_devices d where d.device = v_dev and d.user_id <> uid) then
    return jsonb_build_object('ok', false, 'why', 'device');
  end if;
  insert into public.pp_pro_memberships(user_id, status, claimed_at, activated_at, expires_at, activation_source, activation_ref, trial_at, updated_at)
  values (uid, 'active', now(), now(), now() + make_interval(days => v_days), 'trial', v_dev, now(), now())
  on conflict (user_id) do update
    set status = 'active', activated_at = now(), expires_at = now() + make_interval(days => v_days),
        activation_source = 'trial', activation_ref = v_dev, trial_at = now(), updated_at = now()
  returning * into mem;
  if v_dev is not null then
    insert into public.pp_trial_devices(device, user_id) values (v_dev, uid) on conflict (device) do nothing;
  end if;
  perform public.pp_plan_fit_alerts(uid);
  perform public.pp_email_trial(uid, mem.expires_at);   -- "your free month has started" mail (supabase-emails-v1.sql)
  return jsonb_build_object('ok', true, 'expires_at', mem.expires_at, 'days', v_days);
end;
$$;
revoke all on function public.pp_start_trial(text) from public, anon;
grant execute on function public.pp_start_trial(text) to authenticated;

-- 5) the person's own plan: trial_available now = pp_trial_check (switch + who gets it). Same columns as v3.
drop function if exists public.pp_get_my_plan();
create function public.pp_get_my_plan()
returns table(
  plan text, pro_active boolean, pro_expires_at timestamptz,
  alert_limit integer, alerts_used integer, renewal_window boolean, offer text,
  trial boolean, trial_available boolean, alerts_paused integer
)
language plpgsql security definer stable set search_path = public as $$
declare
  uid uuid := auth.uid();
  mem record;
  v_pro boolean;
  v_window boolean;
  v_days integer := coalesce((public.pp_plan_cfg() ->> 'renew_days')::integer, 30);
begin
  if uid is null then return; end if;
  select * into mem from public.pp_pro_memberships where user_id = uid;
  v_pro := public.pp_plan_pro_active(uid);
  v_window := v_pro and coalesce(mem.activation_source, '') <> 'trial'
              and mem.expires_at is not null and mem.expires_at <= now() + make_interval(days => v_days);
  return query select
    case when v_pro then 'pro' else 'free' end,
    v_pro, case when v_pro then mem.expires_at end,
    public.pp_plan_alert_limit(uid),
    (select count(*)::integer from public.pp_deal_alerts a where a.user_id = uid and a.status = 'active'),
    v_window,
    case when not v_pro then 'new' when mem.activation_source = 'trial' then 'trial' when v_window then 'renew' else 'active' end,
    v_pro and mem.activation_source = 'trial',
    public.pp_trial_check(uid) = 'ok',
    (select count(*)::integer from public.pp_deal_alerts a where a.user_id = uid and a.status = 'paused' and a.plan_paused);
end;
$$;
revoke all on function public.pp_get_my_plan() from public, anon;
grant execute on function public.pp_get_my_plan() to authenticated;

-- 6) Admin: one account's membership + free month facts (for the Admin panel)
create or replace function public.pp_admin_trial_status(p_uid uuid)
returns jsonb language plpgsql security definer stable set search_path = public as $$
declare mem public.pp_pro_memberships;
begin
  if not public.pp_is_price_admin() then raise exception 'PricePulse admin access required'; end if;
  select * into mem from public.pp_pro_memberships where user_id = p_uid;
  return jsonb_build_object(
    'email', (select email from auth.users where id = p_uid),
    'plan', public.pp_plan_key(p_uid),
    'status', mem.status, 'source', mem.activation_source, 'expires_at', mem.expires_at, 'trial_at', mem.trial_at,
    'trial_check', public.pp_trial_check(p_uid),
    'on_list', exists (select 1 from public.pp_trial_list l where l.user_id = p_uid),
    'invited', exists (select 1 from public.pp_referrals r where r.referred_user_id = p_uid),
    'alerts', (select count(*) from public.pp_deal_alerts a where a.user_id = p_uid and a.status = 'active'),
    'paused', (select count(*) from public.pp_deal_alerts a where a.user_id = p_uid and a.status = 'paused' and a.plan_paused));
end;
$$;
revoke all on function public.pp_admin_trial_status(uuid) from public, anon;
grant execute on function public.pp_admin_trial_status(uuid) to authenticated;

-- 7) Admin: the free month list (add / remove one account, read the list)
create or replace function public.pp_admin_trial_list_set(p_uid uuid, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.pp_is_price_admin() then raise exception 'PricePulse admin access required'; end if;
  if p_uid is null then raise exception 'user required'; end if;
  if p_on then insert into public.pp_trial_list(user_id, added_by) values (p_uid, auth.uid()) on conflict (user_id) do nothing;
  else delete from public.pp_trial_list where user_id = p_uid; end if;
  return public.pp_admin_trial_status(p_uid);
end;
$$;
revoke all on function public.pp_admin_trial_list_set(uuid, boolean) from public, anon;
grant execute on function public.pp_admin_trial_list_set(uuid, boolean) to authenticated;

create or replace function public.pp_admin_trial_list()
returns table(user_id uuid, email text, added_at timestamptz, used boolean)
language plpgsql security definer stable set search_path = public as $$
begin
  if not public.pp_is_price_admin() then raise exception 'PricePulse admin access required'; end if;
  return query select l.user_id, u.email::text, l.added_at,
    exists (select 1 from public.pp_pro_memberships m where m.user_id = l.user_id and (m.trial_at is not null or m.activated_at is not null))
    from public.pp_trial_list l join auth.users u on u.id = l.user_id order by l.added_at desc;
end;
$$;
revoke all on function public.pp_admin_trial_list() from public, anon;
grant execute on function public.pp_admin_trial_list() to authenticated;

-- 8) Admin: give the free month to one account right now (works in every mode, even when the free month is off)
create or replace function public.pp_admin_give_trial(p_uid uuid, p_days integer default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_days integer := coalesce(p_days, (public.pp_plan_cfg() ->> 'trial_days')::integer, 30);
begin
  if not public.pp_is_price_admin() then raise exception 'PricePulse admin access required'; end if;
  if p_uid is null then raise exception 'user required'; end if;
  if public.pp_plan_pro_active(p_uid) then raise exception 'This account already has Pro'; end if;
  v_days := greatest(1, least(v_days, 365));
  insert into public.pp_pro_memberships(user_id, status, claimed_at, activated_at, expires_at, activation_source, activation_ref, activated_by, trial_at, updated_at)
  values (p_uid, 'active', now(), now(), now() + make_interval(days => v_days), 'trial', 'admin', auth.uid(), now(), now())
  on conflict (user_id) do update
    set status = 'active', activated_at = now(), expires_at = now() + make_interval(days => v_days),
        activation_source = 'trial', activation_ref = 'admin', activated_by = auth.uid(), trial_at = now(), updated_at = now();
  perform public.pp_plan_fit_alerts(p_uid);
  perform public.pp_email_trial(p_uid, now() + make_interval(days => v_days));
  return public.pp_admin_trial_status(p_uid);
end;
$$;
revoke all on function public.pp_admin_give_trial(uuid, integer) from public, anon;
grant execute on function public.pp_admin_give_trial(uuid, integer) to authenticated;

-- 9) Admin test tools for one account (no money moves):
--    'pay'        runs what a real payment will run: the offer is applied + the receipt mail is queued (ref TEST-...)
--    'trial_soon' the free month ends in 2 days     'pro_soon' Pro ends in 2 days (renew window)
--    'end'        Pro / free month ends now (alerts over the Free limit pause)
--    'daily'      runs the daily job now (pause alerts, renew / ended mails)
--    'reset'      back to a new Free account (membership, free month and device record removed, paused alerts back on)
create or replace function public.pp_admin_test(p_uid uuid, p_action text, p_offer text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  mem public.pp_pro_memberships;
  off jsonb;
  v_ref text;
  v_first boolean;
begin
  if not public.pp_is_price_admin() then raise exception 'PricePulse admin access required'; end if;
  if p_uid is null then raise exception 'user required'; end if;
  if p_action = 'pay' then
    off := public.pp_plan_cfg() -> 'offers' -> p_offer;
    if off is null then raise exception 'unknown offer %', p_offer; end if;
    v_ref := 'TEST-' || to_char(now(), 'YYYYMMDDHH24MISS');
    v_first := not exists (select 1 from public.pp_pro_memberships where user_id = p_uid and member_no is not null);
    mem := public.pp_apply_plan_offer(p_uid, p_offer, v_ref);
    update public.pp_pro_memberships set activated_by = auth.uid() where user_id = p_uid;
    perform public.pp_email_receipt(p_uid, 'Pro · ' || (off ->> 'months') || ' months', (off ->> 'price')::numeric, v_ref, mem.expires_at, v_first);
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
    delete from public.pp_pro_memberships where user_id = p_uid;
    delete from public.pp_trial_devices where user_id = p_uid;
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

-- 10) Admin: find an account by email (for the test tools)
create or replace function public.pp_admin_find_user(p_email text)
returns uuid language plpgsql security definer stable set search_path = public as $$
declare v uuid;
begin
  if not public.pp_is_price_admin() then raise exception 'PricePulse admin access required'; end if;
  select id into v from auth.users where lower(email) = lower(trim(p_email)) limit 1;
  return v;
end;
$$;
revoke all on function public.pp_admin_find_user(text) from public, anon;
grant execute on function public.pp_admin_find_user(text) to authenticated;

-- 11) Master Pro (Admin "Master Activate All") = 1 month now (was 1 year). Same function, same behaviour otherwise.
create or replace function public.pp_admin_set_pro_master_mode(target_mode text)
returns table(mode text, activated_at timestamptz, expires_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  now_ts timestamptz := now();
  clean_mode text := lower(coalesce(target_mode,'individual'));
begin
  if not exists(select 1 from public.pp_price_admins where user_id=auth.uid()) then
    raise exception 'PricePulse admin access required';
  end if;
  if clean_mode not in ('active','inactive','individual') then
    raise exception 'Invalid Pro master mode';
  end if;
  insert into public.pp_pro_master_control(id,mode,activated_at,expires_at,updated_by,updated_at)
  values(true, clean_mode,
    case when clean_mode='active' then now_ts else null end,
    case when clean_mode='active' then now_ts + interval '1 month' else null end,
    auth.uid(), now_ts)
  on conflict (id) do update set
    mode=excluded.mode, activated_at=excluded.activated_at, expires_at=excluded.expires_at,
    updated_by=excluded.updated_by, updated_at=excluded.updated_at;
  return query select c.mode,c.activated_at,c.expires_at from public.pp_pro_master_control c where c.id=true;
end;
$$;
revoke all on function public.pp_admin_set_pro_master_mode(text) from public, anon;
grant execute on function public.pp_admin_set_pro_master_mode(text) to authenticated;
