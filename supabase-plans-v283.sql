-- PricePulse V283 (Step 2): alert limit in the database, Admin offer button, email alert queue.
-- Run ONCE in Supabase > SQL Editor, AFTER the Pro membership + Deal Alerts SQL files you already ran
-- (supabase-pro-membership-v134.sql, supabase-pro-v143-own-read-rpc.sql, supabase-deal-alerts-v75.4.sql).
-- Safe to re-run. Nothing is deleted.
-- PLANS: see supabase-plans-v3.sql (12 Dec 2026: Free + Pro only; plan data in the "membership" setting).

-- 12 Dec 2026: pro_until / pro_source columns removed (supabase-plans-v3.sql: Pro = the membership itself).

-- ---------------------------------------------------------------------------------------------------------------
-- 1) who is on which plan (same rules as the site: Master Pro switch first, then the person's own row)
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.pp_plan_pro_active(p_uid uuid)
returns boolean
language plpgsql
security definer
stable
set search_path = public
as $$
declare
  m record;
  mem record;
begin
  if p_uid is null then return false; end if;
  select mode, expires_at into m from public.pp_pro_master_control where id = true;
  if found then
    if m.mode = 'inactive' then return false; end if;
    if m.mode = 'active' and (m.expires_at is null or m.expires_at > now()) then return true; end if;
  end if;
  select status, expires_at into mem from public.pp_pro_memberships where user_id = p_uid;
  if not found then return false; end if;
  return mem.status = 'active' and (mem.expires_at is null or mem.expires_at > now());
end;
$$;
revoke all on function public.pp_plan_pro_active(uuid) from public, anon, authenticated;

-- pp_plan_pro_active: moved to supabase-plans-v3.sql (12 Dec 2026).

-- pp_plan_alert_limit + pp_get_my_plan: moved to supabase-plans-v3.sql (12 Dec 2026, read from the "membership" setting).

-- ---------------------------------------------------------------------------------------------------------------
-- 2) alert limit enforced in the database (site and extension both go through it)
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.pp_enforce_alert_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_limit integer;
  v_count integer;
begin
  if new.status <> 'active' then return new; end if;
  if tg_op = 'UPDATE' and old.status = 'active' then return new; end if;
  if auth.uid() is null or auth.uid() <> new.user_id then return new; end if; -- server / admin writes are not limited
  v_limit := public.pp_plan_alert_limit(new.user_id);
  if v_limit is null then return new; end if;
  -- the same product is never counted: an upsert of an existing alert (site + extension use ON CONFLICT) is an edit
  select count(*) into v_count from public.pp_deal_alerts
   where user_id = new.user_id and status = 'active' and id is distinct from new.id and product_id <> new.product_id;
  if v_count >= v_limit then
    raise exception 'PP_ALERT_LIMIT:%', v_limit using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function public.pp_enforce_alert_limit() from public, anon, authenticated;

drop trigger if exists pp_deal_alerts_limit on public.pp_deal_alerts;
create trigger pp_deal_alerts_limit
before insert or update of status on public.pp_deal_alerts
for each row execute function public.pp_enforce_alert_limit();

-- ---------------------------------------------------------------------------------------------------------------
-- 3) apply an offer (used by the Admin button now, and by the payment webhook later - NOT callable by shoppers)
-- ---------------------------------------------------------------------------------------------------------------
-- pp_apply_plan_offer: moved to supabase-plans-v3.sql (12 Dec 2026, months and rules from the "membership" setting).

-- pp_guard_pro_columns + its trigger: removed in supabase-plans-v3.sql (12 Dec 2026, no Pro columns any more).

-- Admin button (until payments exist): grant an offer to a user.
create or replace function public.pp_admin_apply_plan_offer(target_user uuid, p_offer text, p_ref text default null)
returns public.pp_pro_memberships
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.pp_price_admins where user_id = auth.uid()) then
    raise exception 'PricePulse admin access required';
  end if;
  return public.pp_apply_plan_offer(target_user, p_offer, coalesce(p_ref, 'admin'));
end;
$$;
revoke all on function public.pp_admin_apply_plan_offer(uuid, text, text) from public, anon;
grant execute on function public.pp_admin_apply_plan_offer(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 3b) email queue fix: an alert that is set again and reaches its target again must email again
--     (V75.4 kept one row per alert and skipped the second time). Same function, only the insert changed.
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.pp_queue_deal_alert_notification()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
declare
  v_email_enabled boolean:=false;
begin
  if tg_op='UPDATE' and new.status<>'triggered' and old.status='triggered' then
    delete from public.pp_deal_alert_notifications
    where alert_id=new.id and status='pending';
  end if;

  if new.status='triggered'
     and new.notify_email
     and coalesce(new.email_to,'')<>'' then

    if tg_op='INSERT' or (tg_op='UPDATE' and old.status is distinct from new.status) then
      select email_enabled into v_email_enabled
      from public.pp_alert_delivery_settings
      where id=true;

      if coalesce(v_email_enabled,false) then
        insert into public.pp_deal_alert_notifications
          (alert_id,user_id,email_to,product_id,product_name,target_price,trigger_price,retailer)
        values
          (new.id,new.user_id,new.email_to,new.product_id,new.product_name,new.target_price,
           coalesce(new.triggered_price,new.last_seen_price),coalesce(new.triggered_retailer,new.last_seen_retailer))
        on conflict (alert_id,event_type) do update
          set status='pending', email_to=excluded.email_to, product_name=excluded.product_name,
              target_price=excluded.target_price, trigger_price=excluded.trigger_price, retailer=excluded.retailer,
              created_at=now(), sent_at=null, provider_message_id=null, error_message=null;
      end if;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.pp_queue_deal_alert_notification() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 4) email alerts: switch the queue on and call the Edge Function "send-deal-alerts" every 10 minutes
--    (Edge Function needs the secrets RESEND_API_KEY and ALERT_FROM, and "Verify JWT" switched OFF)
-- ---------------------------------------------------------------------------------------------------------------
-- A failed email can be retried by setting the row back to pending:  update pp_deal_alert_notifications set status='pending' where id=...;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from pg_extension where extname = 'pg_net') then
    if exists (select 1 from cron.job where jobname = 'send-deal-alerts') then perform cron.unschedule('send-deal-alerts'); end if;
    perform cron.schedule('send-deal-alerts', '*/10 * * * *',
      $job$ select net.http_post(url := 'https://akdrydxbvdtadmcphhxj.supabase.co/functions/v1/send-deal-alerts',
        headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb, timeout_milliseconds := 5000) $job$);
  else
    raise notice 'pg_cron / pg_net not enabled: add the job in Supabase > Integrations > Cron instead (every 10 min, POST send-deal-alerts).';
  end if;
end $$;

-- Switch email alerts ON only AFTER the Edge Function is deployed and tested:
--   update public.pp_alert_delivery_settings set email_enabled = true, updated_at = now() where id = true;

-- Checks after running:
--   select * from public.pp_get_my_plan();                      -- while signed in (site) - returns your plan
--   select jobname, schedule from cron.job where jobname = 'send-deal-alerts';
--   -- give yourself an offer (as admin, from the SQL editor use pp_apply_plan_offer directly):
--   -- select * from public.pp_apply_plan_offer('<user uuid>', 'pro_12m', 'test');
