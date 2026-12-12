-- PricePulse 4 Dec 2026 · Social auto posting (Admin "📣 Social posts" -> Edge Function "social-post" -> Instagram, Facebook Page, Telegram)
-- Run once in Supabase > SQL Editor. Safe to run again.
-- Also removes the old Telegram auto-deals job (function "telegram-deals"): its cron job, its post log and its candidate list.
-- (pp_tg_settings stays: My Alerts Telegram uses its bot_username.)

create table if not exists public.pp_social_settings (
  id int primary key default 1 check (id = 1),
  ig_on boolean not null default true,
  fb_on boolean not null default true,
  tg_on boolean not null default true,
  auto_on boolean not null default false,          -- auto posting starts OFF; switch it on in Admin
  schedule jsonb not null default '[{"time":"10:00","fmt":"day","kind":"post","platforms":["ig","fb","tg"]},{"time":"13:00","fmt":"day","kind":"story","platforms":["ig","fb"]},{"time":"19:00","fmt":"single","kind":"post","platforms":["ig","fb","tg"]},{"time":"21:00","fmt":"single","kind":"story","platforms":["ig","fb"]}]'::jsonb,
  tg_chat_id text not null default '@pricepulsealerts',
  fb_page_id text not null default '',
  fb_page_token text not null default '',           -- filled by the Edge Function from META_TOKEN (never sent to the browser)
  ig_user_id text not null default '',
  updated_at timestamptz not null default now()
);
insert into public.pp_social_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.pp_social_queue (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  run_at timestamptz not null,
  plan_day date,                                    -- IST day the auto plan was made for (one plan per day)
  fmt text not null default '',
  kind text not null default 'post',                -- post | story | carousel
  platforms text[] not null default '{}',
  images text[] not null default '{}',
  captions jsonb not null default '{}'::jsonb,       -- {ig, fb, tg}
  checks jsonb not null default '[]'::jsonb,         -- [{id, price}] re-checked before posting
  status text not null default 'queued',             -- queued | posting | done | failed | skipped | cancelled
  result jsonb,
  error text,
  source text not null default 'auto',               -- auto | manual
  posted_at timestamptz
);
create index if not exists pp_social_queue_due_idx on public.pp_social_queue (status, run_at);

-- only the Edge Function (service role) reads/writes these; the browser goes through the function
alter table public.pp_social_settings enable row level security;
alter table public.pp_social_queue enable row level security;
revoke all on public.pp_social_settings, public.pp_social_queue from anon, authenticated;
grant all on public.pp_social_settings, public.pp_social_queue to service_role;
grant usage, select on sequence public.pp_social_queue_id_seq to service_role;

-- old Telegram auto deals: gone (social-post does Telegram now)
drop function if exists public.pp_tg_candidates(numeric, int, int, boolean, int);
drop table if exists public.pp_tg_posts;

-- cron: every 5 minutes post what is due
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from pg_extension where extname = 'pg_net') then
    if exists (select 1 from cron.job where jobname = 'telegram-deals') then perform cron.unschedule('telegram-deals'); end if;
    if exists (select 1 from cron.job where jobname = 'social-post') then perform cron.unschedule('social-post'); end if;
    perform cron.schedule('social-post', '*/5 * * * *',
      $job$ select net.http_post(url := 'https://akdrydxbvdtadmcphhxj.supabase.co/functions/v1/social-post?run=1',
        headers := '{"Content-Type":"application/json"}'::jsonb, body := '{"action":"run"}'::jsonb, timeout_milliseconds := 60000) $job$);
  else
    raise notice 'pg_cron / pg_net not enabled: add the job in Supabase > Integrations > Cron (every 5 min, POST social-post?run=1).';
  end if;
end $$;
