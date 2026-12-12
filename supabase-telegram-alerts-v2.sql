-- PricePulse M: Telegram price alerts (5 Dec 2026) - run ONCE in Supabase > SQL Editor.
-- Price-drop alerts on Telegram now go from send-deal-alerts (every 10 min), next to back-in-stock. The hourly
-- "alerts-extra" function + its cron are removed (also delete the function in Supabase > Edge Functions).

-- 1) bot name for the "Get alerts on Telegram" link (site + extension). Only fills it when empty.
update public.pp_tg_settings set bot_username = 'PricePulseGuruBot', updated_at = now()
where id = 1 and coalesce(bot_username, '') = '';

-- 2) status also says whether Telegram alerts are ready (bot set), so the site/extension show the button only then
create or replace function public.pp_tg_link_status()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'ok', auth.uid() is not null,
    'ready', coalesce((select bot_username from public.pp_tg_settings where id = 1), '') <> '',
    'linked', exists (select 1 from public.pp_tg_links where user_id = auth.uid() and chat_id is not null));
$$;
grant execute on function public.pp_tg_link_status() to authenticated;

-- 3) old hourly cron off
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'alerts-extra') then perform cron.unschedule('alerts-extra'); end if;
  end if;
end $$;

-- Check:  select bot_username from pp_tg_settings;   select jobname, schedule from cron.job;
