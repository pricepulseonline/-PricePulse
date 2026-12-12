-- PricePulse V7: "Out of stock" checks from the extension (Admin mode).
-- Run once in Supabase > SQL Editor. Safe to run again.
-- A listing that was opened in Admin mode and is sold out / unavailable counts as CHECKED for 24 hours:
-- it leaves "Due for check" and shows in the new "Out of stock" list in Admin. No price is saved or shown.

create table if not exists public.pp_ext_oos_seen (
  store text not null check (store ~ '^[a-z0-9-]{2,40}$'),
  code text not null check (length(code) between 3 and 160),
  url text,
  title text,
  seen_at timestamptz not null default now(),
  primary key (store, code)
);
alter table public.pp_ext_oos_seen enable row level security;
revoke all on public.pp_ext_oos_seen from public, anon, authenticated;

create or replace function public.pp_ext_admin_oos(p_key text, p_store text, p_code text, p_url text default null, p_title text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare v_uid uuid;
begin
  v_uid := public.pp_ext_admin_user(p_key);
  if v_uid is null then return jsonb_build_object('status','denied'); end if;
  if p_store is null or p_code is null or length(p_code) < 3 then return jsonb_build_object('status','bad'); end if;
  insert into public.pp_ext_oos_seen(store, code, url, title, seen_at)
  values (p_store, upper(p_code), left(p_url,500), left(p_title,300), now())
  on conflict (store, code) do update set url = excluded.url, title = excluded.title, seen_at = now();
  -- 4 Dec 2026: a sold-out page with no price of its own (Amazon "Currently unavailable") marks its listing OUT OF STOCK, the same
  -- state a Flipkart / Myntra sold-out page gets; the next in-stock check puts it back (pp_ext_admin_verify).
  update public.pp_product_store_listings l set listing_status = 'out_of_stock', updated_at = now()
   where l.store_slug = p_store and l.active and l.listing_status = 'active'
     and (public.pp_ext_url_has(l.direct_url, p_code) or public.pp_ext_url_has(l.affiliate_url, p_code));
  return jsonb_build_object('status','saved');
end;
$$;

create or replace function public.pp_ext_oos_list()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case when not public.pp_ext_is_admin() then '[]'::jsonb else
    coalesce((select jsonb_agg(jsonb_build_object('store', store, 'code', code, 'url', url, 'title', title, 'seen_at', seen_at) order by seen_at desc)
                from public.pp_ext_oos_seen where seen_at > now() - interval '24 hours'), '[]'::jsonb) end;
$$;

revoke all on function public.pp_ext_admin_oos(text,text,text,text,text) from public;
revoke all on function public.pp_ext_oos_list() from public;
grant execute on function public.pp_ext_admin_oos(text,text,text,text,text) to anon, authenticated;
grant execute on function public.pp_ext_oos_list() to authenticated;
