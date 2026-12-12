-- PricePulse plans v3 (12 Dec 2026) - ONE paid plan: Pro. Run in Supabase SQL Editor AFTER supabase-plans-v283.sql
-- (supabase-plans-v2.sql is gone: everything it had is in this file). Then run supabase-emails-v1.sql once more (its texts changed). Safe to run again.
--
-- PLANS (owner, 12 Dec 2026)
--   Free : 12 active Deal Alerts, 12 Telegram alerts a month, cashback share 30%
--   Pro  : unlimited alerts + Telegram, cashback share 50%, every Pro feature
--          1st month FREE (starts on the first real use: first alert / first compare; once per account and per device)
--          then Rs 99 = 3 months, Rs 199 = 12 months. New months are added after the current end date (no day lost).
--   The old middle plan, Pro passes, the Rs 199 combo and the Rs 99/month Pro are GONE. Pro is the membership row
--   (pp_pro_memberships): "active" = Pro.
--   After Pro ends, the first 12 alerts keep working, the rest are paused (never deleted). Pro again = all back on.
--
-- ONE place for plan data: the public site setting "membership". This file REPLACES it once (new plans).
-- The JS fallback copies (site script.js, extension content.js + popup.js) must equal this seed: tools/pp-guard.py checks.

insert into public.pp_site_settings(key, value, is_public, updated_at)
values ('membership', $json${
  "plans": {
    "free": {"name": "Free", "price": 0,   "per": null,   "alerts": 12,   "cashback": 0.30, "telegram_month": 12},
    "pro":  {"name": "Pro",  "price": 199, "per": "year", "alerts": null, "cashback": 0.50, "telegram_month": null}
  },
  "offers": {
    "pro_3m":  {"price": 99,  "months": 3},
    "pro_12m": {"price": 199, "months": 12}
  },
  "trial_days": 30,
  "renew_days": 30,
  "founding_limit": 1000,
  "features": {"history": "pro", "emi": "pro", "report": "pro", "pro_tools": "pro", "pro_deals": "pro", "family": "pro"}
}$json$::jsonb, true, now())
on conflict (key) do update set value = excluded.value, is_public = true, updated_at = now();

-- the setting (server use)
create or replace function public.pp_plan_cfg()
returns jsonb language sql security definer stable set search_path = public as $$
  select coalesce((select value from public.pp_site_settings where key = 'membership'), '{}'::jsonb);
$$;
revoke all on function public.pp_plan_cfg() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 1) remove the old Pro layer (Pro was months on top of the old middle plan). Pro = the membership itself now.
-- ---------------------------------------------------------------------------------------------------------------
drop function if exists public.pp_admin_set_pro(uuid, integer);
drop trigger if exists pp_pro_memberships_guard_pro on public.pp_pro_memberships;
drop function if exists public.pp_guard_pro_columns();
alter table public.pp_pro_memberships drop column if exists pro_until;
alter table public.pp_pro_memberships drop column if exists pro_source;

-- trial bookkeeping
alter table public.pp_pro_memberships add column if not exists trial_at timestamptz;
create table if not exists public.pp_trial_devices (
  device text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.pp_trial_devices enable row level security;   -- no policies: only the functions below touch it

-- alerts paused by the plan (not by the person)
alter table public.pp_deal_alerts add column if not exists plan_paused boolean not null default false;

-- Pro = an active membership (Master switch first, then the person's row): pp_plan_pro_active, made in supabase-plans-v283.sql
revoke all on function public.pp_plan_pro_active(uuid) from public, anon, authenticated;

create or replace function public.pp_plan_key(p_uid uuid)
returns text language sql security definer stable set search_path = public as $$
  select case when public.pp_plan_pro_active(p_uid) then 'pro' else 'free' end;
$$;
revoke all on function public.pp_plan_key(uuid) from public, anon, authenticated;

-- Deal Alert limit from the setting. NULL = unlimited. A missing setting never opens Free up: Free falls back to 12.
create or replace function public.pp_plan_alert_limit(p_uid uuid)
returns integer language plpgsql security definer stable set search_path = public as $$
declare
  k text := public.pp_plan_key(p_uid);
  p jsonb := public.pp_plan_cfg() -> 'plans' -> k;
begin
  if p is null or not (p ? 'alerts') then
    return case when k = 'free' then 12 else null end;
  end if;
  if jsonb_typeof(p -> 'alerts') = 'null' then return null; end if;
  return greatest(0, (p ->> 'alerts')::integer);
end;
$$;
revoke all on function public.pp_plan_alert_limit(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 2) the person's own plan (site + extension). (12 Dec 2026: the old plus_* copy columns are gone.)
-- ---------------------------------------------------------------------------------------------------------------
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
    mem.trial_at is null and mem.activated_at is null,
    (select count(*)::integer from public.pp_deal_alerts a where a.user_id = uid and a.status = 'paused' and a.plan_paused);
end;
$$;
revoke all on function public.pp_get_my_plan() from public, anon;
grant execute on function public.pp_get_my_plan() to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 3) alerts over the Free limit: pause (keep the oldest N), and switch them back on when Pro starts
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.pp_plan_fit_alerts(p_uid uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare v_limit integer := public.pp_plan_alert_limit(p_uid); n integer := 0;
begin
  if p_uid is null then return 0; end if;
  if v_limit is null then
    update public.pp_deal_alerts set status = 'active', plan_paused = false, updated_at = now()
     where user_id = p_uid and status = 'paused' and plan_paused;
    get diagnostics n = row_count;
    return n;
  end if;
  update public.pp_deal_alerts a set status = 'paused', plan_paused = true, updated_at = now()
   where a.id in (select id from public.pp_deal_alerts where user_id = p_uid and status = 'active'
                   order by created_at, id offset v_limit);
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.pp_plan_fit_alerts(uuid) from public, anon, authenticated;

-- once a day for everyone whose Pro ended (and on demand from the site after it reads the plan)
create or replace function public.pp_plan_daily()
returns integer language plpgsql security definer set search_path = public as $$
declare r record; n integer := 0;
begin
  for r in select distinct a.user_id from public.pp_deal_alerts a where a.status = 'active' loop
    if not public.pp_plan_pro_active(r.user_id) then n := n + public.pp_plan_fit_alerts(r.user_id); end if;
  end loop;
  return n;
end;
$$;
revoke all on function public.pp_plan_daily() from public, anon, authenticated;

create or replace function public.pp_plan_fit_my_alerts()
returns integer language sql security definer set search_path = public as $$
  select case when auth.uid() is null then 0 else public.pp_plan_fit_alerts(auth.uid()) end;
$$;
revoke all on function public.pp_plan_fit_my_alerts() from public, anon;
grant execute on function public.pp_plan_fit_my_alerts() to authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'pp-plan-daily') then perform cron.unschedule('pp-plan-daily'); end if;
    perform cron.schedule('pp-plan-daily', '15 * * * *', 'select public.pp_plan_daily()');
  else
    raise notice 'pg_cron not enabled: add an hourly job in Supabase > Integrations > Cron: select public.pp_plan_daily()';
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 4) free month of Pro: once per account and once per device, started by the site / extension on the first real use
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.pp_start_trial(p_device text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  mem public.pp_pro_memberships;
  v_days integer := coalesce((public.pp_plan_cfg() ->> 'trial_days')::integer, 30);
  v_dev text := nullif(left(trim(coalesce(p_device, '')), 80), '');
begin
  if uid is null then return jsonb_build_object('ok', false, 'why', 'signin'); end if;
  if v_days <= 0 then return jsonb_build_object('ok', false, 'why', 'off'); end if;
  select * into mem from public.pp_pro_memberships where user_id = uid;
  if found and (mem.trial_at is not null or mem.activated_at is not null) then
    return jsonb_build_object('ok', false, 'why', 'used');
  end if;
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
  return jsonb_build_object('ok', true, 'expires_at', mem.expires_at, 'days', v_days);
end;
$$;
revoke all on function public.pp_start_trial(text) from public, anon;
grant execute on function public.pp_start_trial(text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 5) apply an offer (Admin button now, payment webhook later - NOT callable by shoppers). Months from the setting.
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.pp_apply_plan_offer(p_uid uuid, p_offer text, p_ref text default null)
returns public.pp_pro_memberships language plpgsql security definer set search_path = public as $$
declare
  mem public.pp_pro_memberships;
  off jsonb := public.pp_plan_cfg() -> 'offers' -> p_offer;
  v_now timestamptz := now();
  v_months integer;
  v_on boolean;
begin
  if p_uid is null or p_offer is null then raise exception 'user and offer required'; end if;
  if off is null then raise exception 'unknown offer %', p_offer; end if;
  v_months := greatest(0, coalesce((off ->> 'months')::integer, 0));
  if v_months = 0 then raise exception 'offer % gives nothing', p_offer; end if;

  insert into public.pp_pro_memberships(user_id, status, claimed_at, updated_at)
  values (p_uid, 'pending', v_now, v_now) on conflict (user_id) do nothing;
  select * into mem from public.pp_pro_memberships where user_id = p_uid for update;
  v_on := mem.status = 'active' and (mem.expires_at is null or mem.expires_at > v_now);

  update public.pp_pro_memberships
     set status = 'active',
         activated_at = coalesce(activated_at, v_now),
         expires_at = (case when v_on and expires_at is not null then expires_at else v_now end) + make_interval(months => v_months),
         activation_source = 'plan-offer',
         activation_ref = coalesce(p_ref, p_offer),
         updated_at = v_now
   where user_id = p_uid
   returning * into mem;
  perform public.pp_plan_fit_alerts(p_uid);   -- paused alerts come back
  return mem;
end;
$$;
revoke all on function public.pp_apply_plan_offer(uuid, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 6) Telegram price alerts a month (Free: telegram_month, Pro: unlimited) - used by the mailer before sending
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.pp_tg_alert_allowed(p_uid uuid)
returns boolean language plpgsql security definer stable set search_path = public as $$
declare
  p jsonb := public.pp_plan_cfg() -> 'plans' -> public.pp_plan_key(p_uid);
  v_cap integer;
begin
  if p is not null and jsonb_typeof(p -> 'telegram_month') = 'null' then return true; end if;   -- unlimited
  if p is null then v_cap := 12; else
  v_cap := greatest(0, (p ->> 'telegram_month')::integer); end if;
  return (select count(*) from public.pp_tg_alert_sent s join public.pp_deal_alerts a on a.id = s.alert_id
           where a.user_id = p_uid and s.sent_at >= date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata') < v_cap;
end;
$$;
revoke all on function public.pp_tg_alert_allowed(uuid) from public, anon, authenticated;

-- run once now: anyone already over the Free limit without Pro
select public.pp_plan_daily();
