-- PricePulse V434 (Step 6): naap-tol for the Find / Price check page.
-- One row per search: name or link, where the prices came from, how many stores had a price.
-- Stored: the typed name (or only the store name for a link), no user id, no IP. Run once in the Supabase SQL editor. Safe to re-run.
create table if not exists public.pp_find_log (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('name','link')),
  source text not null check (source in ('site','cache','extension','amazon','ai','none')),
  q text,
  stores integer not null default 0
);
create index if not exists pp_find_log_created_idx on public.pp_find_log (created_at desc);
alter table public.pp_find_log enable row level security;   -- no policies: only the functions below touch it

create or replace function public.pp_log_find(p_kind text, p_source text, p_q text, p_stores integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_kind not in ('name','link') or p_source not in ('site','cache','extension','amazon','ai','none') then return; end if;
  insert into public.pp_find_log(kind, source, q, stores)
  values (p_kind, p_source, nullif(left(btrim(regexp_replace(lower(coalesce(p_q,'')), '\s+', ' ', 'g')), 120), ''),
          greatest(0, least(coalesce(p_stores, 0), 50)));
end;
$$;
revoke all on function public.pp_log_find(text, text, text, integer) from public;
grant execute on function public.pp_log_find(text, text, text, integer) to anon, authenticated;

-- Admin > Growth & Links > "Find page answers"
create or replace function public.pp_admin_find_summary(p_days integer default 7)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare since timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 7), 90)));
begin
  if not exists (select 1 from public.pp_price_admins where user_id = auth.uid()) then
    raise exception 'PricePulse admin access required';
  end if;
  return jsonb_build_object(
    'total', (select count(*) from public.pp_find_log where created_at > since),
    'by_source', coalesce((select jsonb_object_agg(source, n) from (select source, count(*) n from public.pp_find_log where created_at > since group by 1) s), '{}'::jsonb),
    'by_kind', coalesce((select jsonb_object_agg(kind, n) from (select kind, count(*) n from public.pp_find_log where created_at > since group by 1) k), '{}'::jsonb),
    'none_top', coalesce((select jsonb_agg(jsonb_build_object('q', q, 'n', n) order by n desc, q) from (
        select q, count(*) n from public.pp_find_log where created_at > since and source = 'none' and kind = 'name' and q is not null
         group by q order by count(*) desc, q limit 20) t), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.pp_admin_find_summary(integer) from public, anon;
grant execute on function public.pp_admin_find_summary(integer) to authenticated;
