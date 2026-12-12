-- PricePulse R4 (6 Dec 2026): MONTHLY REPORT (replaces the "saved you ₹X on orders" idea - no purchase needed).
-- Run in Supabase SQL Editor. Safe to run again. Also removes the first click-only version (pp_user_savings, pp_saving_note).
-- Needs: supabase-cashback-v278.sql (pp_click_refs), supabase-price-history-v70.sql, supabase-deal-alerts-v75.3.sql,
--        supabase-wishlist.sql, supabase-pro-wallet-v141-final.sql (referral codes), supabase-emails-v1.sql, pp_ext_is_admin().
--
-- What a user sees (site My Alerts, extension profile, mail on the 1st; on 1 January the whole year = "Wrapped"):
--   1) FOUND LOWER: every time a signed-in user opens a store from PricePulse, the server notes the verified price there and
--      the costliest other verified in-stock store at that moment (pp_click_refs). Report = sum of that gap, once per product.
--      Wording is always "found you ₹X lower prices" - never "saved" (we do not know if they bought).
--   2) WATCHLIST: products in the user's Deal alerts + Wishlist - best verified price at the start (or the first check inside
--      the period, e.g. a product added in March for the year report) vs now (drops / went up),
--      and how many of their alerts hit the target.
--   3) RIGHT TIME TO BUY: watched products now within 2% of their 90-day low (needs 3+ checks).
--   4) SHARE: the user's referral code (₹100 + ₹100 rule from the wallet, terms apply) for the share card.
-- Public report (Admin > Growth > Monthly price report): biggest drops, biggest price hikes, cheapest store count - for posts.

-- ---------- 0) remove older versions ----------
drop function if exists public.pp_saving_note(text, text);
drop table if exists public.pp_user_savings;
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('pp_my_savings','pp_savings_summary','pp_savings_users','pp_click_ref_order')
  loop execute 'drop function if exists ' || f.sig; end loop;
end $$;
update public.pp_email_types set enabled = false, note = 'OLD (6 Dec 2026): replaced by "report"' where type = 'savings';

-- V212 click log = the plain version
create or replace function public.pp_log_click(click_product text, click_store text, click_source text, click_affiliate boolean)
returns void
language plpgsql security definer set search_path = public as $$
declare pid text := nullif(lower(trim(coalesce(click_product,''))),'');
begin
  if pid is not null and pid !~ '^[a-z0-9-]{1,80}$' then pid := null; end if;
  insert into public.pp_click_log(product_id,store,source,affiliate)
  values (pid, left(coalesce(nullif(trim(click_store),''),'Unknown'),40), left(coalesce(nullif(trim(click_source),''),'site'),30), coalesce(click_affiliate,false));
end; $$;
revoke all on function public.pp_log_click(text,text,text,boolean) from public;
grant execute on function public.pp_log_click(text,text,text,boolean) to anon, authenticated;

-- ---------- 1) click id + price snapshot (server side; the browser never sends a price) ----------
alter table public.pp_click_refs add column if not exists price numeric(12,2);
alter table public.pp_click_refs add column if not exists ref_store text;
alter table public.pp_click_refs add column if not exists ref_price numeric(12,2);
alter table public.pp_click_refs add column if not exists saved numeric(12,2);   -- = ref_price - price ("found lower")
create index if not exists pp_click_refs_user_time on public.pp_click_refs (user_id, created_at desc);

create or replace function public.pp_store_norm(t text) returns text
language sql immutable as $$ select lower(regexp_replace(coalesce(t,''),'[^a-zA-Z0-9]','','g')) $$;

create or replace function public.pp_log_click_ref(p_ref text, p_product text, p_store text, p_source text)
returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); pid text := nullif(lower(trim(coalesce(p_product,''))),''); s text := public.pp_store_norm(p_store); me record; mx record;
begin
  if pid is not null and pid !~ '^[a-z0-9-]{1,80}$' then pid := null; end if;
  if uid is not null and pid is not null and length(s) >= 2 then
    select r.retailer, r.price into me from public.pp_retailer_prices r
     where r.product_id = pid and r.published and r.availability = 'in_stock' and r.expires_at > now()
       and (public.pp_store_norm(r.retailer) = s or s like public.pp_store_norm(r.retailer) || '%')
     order by r.price limit 1;
    if me.price is not null then
      select r.retailer, r.price into mx from public.pp_retailer_prices r
       where r.product_id = pid and r.published and r.availability = 'in_stock' and r.expires_at > now()
         and r.retailer <> me.retailer and r.price > me.price and r.price <= me.price * 2.2
       order by r.price desc limit 1;
    end if;
  end if;
  insert into public.pp_click_refs (ref, product_id, store, source, user_id, price, ref_store, ref_price, saved)
  values (lower(p_ref), pid, left(p_store, 60), left(p_source, 40), uid, me.price, mx.retailer, mx.price,
          case when mx.price is not null then mx.price - me.price end)
  on conflict (ref) do nothing;
end $$;
revoke all on function public.pp_log_click_ref(text, text, text, text) from public;
grant execute on function public.pp_log_click_ref(text, text, text, text) to anon, authenticated;

-- ---------- 2) price helpers (same verified history as the product page) ----------
-- best verified in-stock price at a moment: each store's last check in the 21 days before p_ts, cheapest store wins
create or replace function public.pp_best_at(p_pid text, p_ts timestamptz)
returns table(price numeric, retailer text)
language sql stable security definer set search_path = public as $$
  select x.price, x.retailer from (
    select distinct on (h.retailer) h.retailer, h.price, h.availability
    from public.pp_retailer_price_history h
    where h.product_id = p_pid and h.display_permitted and h.checked_at <= p_ts and h.checked_at > p_ts - interval '21 days'
    order by h.retailer, h.checked_at desc) x
  where x.availability = 'in_stock' order by x.price limit 1
$$;
revoke all on function public.pp_best_at(text, timestamptz) from public, anon, authenticated;

-- ---------- 3) one user's report for a period ----------
create or replace function public.pp_report(p_uid uuid, p_from timestamptz, p_to timestamptz)
returns jsonb language sql stable security definer set search_path = public as $$
  with w as (
    select product_id from public.pp_deal_alerts where user_id = p_uid
    union select product_id from public.wishlist_items where user_id = p_uid),
  wp as (
    select w.product_id, coalesce(p.name, w.product_id) as name, coalesce(p.live_image_url, p.image_url) as image,
           coalesce(a.price, a2.price) as p0, b.price as p1, b.retailer as store, l.lo, l.n
    from w left join public.pp_catalog_products p on p.product_id = w.product_id
    left join lateral public.pp_best_at(w.product_id, p_from) a on true
    left join lateral (select min(h.checked_at) as t from public.pp_retailer_price_history h
                        where h.product_id = w.product_id and h.display_permitted and h.checked_at >= p_from and h.checked_at < p_to) ft on true
    left join lateral public.pp_best_at(w.product_id, ft.t) a2 on true
    left join lateral public.pp_best_at(w.product_id, p_to) b on true
    left join lateral (select min(h.price) as lo, count(*) as n from public.pp_retailer_price_history h
                        where h.product_id = w.product_id and h.display_permitted and h.availability = 'in_stock'
                          and h.checked_at > p_to - interval '90 days' and h.checked_at <= p_to) l on true),
  f as (
    select distinct on (c.product_id) c.product_id, c.store, c.price, c.ref_store, c.ref_price, c.saved
    from public.pp_click_refs c
    where c.user_id = p_uid and c.saved > 0 and c.product_id is not null and c.created_at >= p_from and c.created_at < p_to
    order by c.product_id, c.saved desc)
  select jsonb_build_object(
    'from', p_from, 'to', p_to,
    'found', coalesce((select sum(saved) from f), 0),
    'found_n', (select count(*) from f),
    'found_items', coalesce((select jsonb_agg(x) from (
        select f.product_id, coalesce(p.name, f.product_id) as name, coalesce(p.live_image_url, p.image_url) as image,
               f.store, f.price, f.ref_store, f.ref_price, f.saved
        from f left join public.pp_catalog_products p on p.product_id = f.product_id order by f.saved desc limit 3) x), '[]'::jsonb),
    'watch_n', (select count(*) from wp),
    'drop_total', coalesce((select sum(p0 - p1) from wp where p1 < p0), 0),
    'drop_n', (select count(*) from wp where p1 < p0),
    'drops', coalesce((select jsonb_agg(x) from (
        select product_id, name, image, p0, p1, store from wp where p1 < p0 order by (p0 - p1) desc limit 3) x), '[]'::jsonb),
    'ups', coalesce((select jsonb_agg(x) from (
        select product_id, name, image, p0, p1, store from wp where p1 > p0 * 1.03 order by (p1 - p0) / p0 desc limit 2) x), '[]'::jsonb),
    'buy', coalesce((select jsonb_agg(x) from (
        select product_id, name, image, p1, store, lo from wp where p1 is not null and n >= 3 and p1 <= lo * 1.02
        order by coalesce(p0 - p1, 0) desc limit 3) x), '[]'::jsonb),
    'hits', (select count(*) from public.pp_deal_alerts d where d.user_id = p_uid and d.triggered_at >= p_from and d.triggered_at < p_to),
    'ref_code', (select code from public.pp_referral_codes where user_id = p_uid),
    'invited', (select count(*) from public.pp_referrals where referrer_user_id = p_uid))
$$;
revoke all on function public.pp_report(uuid, timestamptz, timestamptz) from public, anon, authenticated;

-- signed-in user: 'month' = this month so far (+ last month's "found"), 'year' = this year (in January: last year)
create or replace function public.pp_my_report(p_kind text default 'month')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); ist timestamp := now() at time zone 'Asia/Kolkata'; t0 timestamptz; t1 timestamptz := now(); lbl text; extra jsonb := '{}';
begin
  if uid is null then return jsonb_build_object('ok', false); end if;
  if p_kind = 'year' then
    if extract(month from ist) = 1 then
      t0 := date_trunc('year', ist - interval '1 month') at time zone 'Asia/Kolkata'; t1 := date_trunc('year', ist) at time zone 'Asia/Kolkata';
    else t0 := date_trunc('year', ist) at time zone 'Asia/Kolkata'; end if;
    lbl := to_char(t0 at time zone 'Asia/Kolkata', 'YYYY');
  else
    t0 := date_trunc('month', ist) at time zone 'Asia/Kolkata';
    lbl := trim(to_char(ist, 'Month'));
    extra := jsonb_build_object('last_found', public.pp_report(uid, t0 - interval '1 month', t0) -> 'found');
  end if;
  return public.pp_report(uid, t0, t1) || extra || jsonb_build_object('ok', true, 'kind', case when p_kind = 'year' then 'year' else 'month' end, 'label', lbl);
end $$;
revoke all on function public.pp_my_report(text) from public, anon;
grant execute on function public.pp_my_report(text) to authenticated;

-- users who may get the report mail (service role only; the mail goes out only when the report has something)
create or replace function public.pp_report_users()
returns table(user_id uuid) language sql stable security definer set search_path = public as $$
  select user_id from public.pp_deal_alerts
  union select user_id from public.wishlist_items
  union select user_id from public.pp_click_refs where user_id is not null and saved > 0
$$;
revoke all on function public.pp_report_users() from public, anon, authenticated;

-- ---------- 4) public monthly price report (Admin only) ----------
create or replace function public.pp_public_report(p_from timestamptz, p_to timestamptz)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not (coalesce(auth.role(), '') = 'service_role' or public.pp_ext_is_admin()) then return jsonb_build_object('ok', false, 'error', 'not admin'); end if;
  return (with x as (
      select p.product_id, p.name, p.category, coalesce(p.live_image_url, p.image_url) as image,
             coalesce(a.price, a2.price) as p0, b.price as p1, b.retailer as store
      from public.pp_catalog_products p
      left join lateral public.pp_best_at(p.product_id, p_from) a on true
      left join lateral (select min(h.checked_at) as t from public.pp_retailer_price_history h
                          where h.product_id = p.product_id and h.display_permitted and h.checked_at >= p_from and h.checked_at < p_to) ft on true
      left join lateral public.pp_best_at(p.product_id, ft.t) a2 on true
      join lateral public.pp_best_at(p.product_id, p_to) b on true
      where p.status in ('active', 'tracking')),
    y as (select * from x where p0 is not null and p1 is not null)
    select jsonb_build_object('ok', true, 'from', p_from, 'to', p_to,
      'tracked', (select count(*) from x),
      'compared', (select count(*) from y),
      'drop_n', (select count(*) from y where p1 < p0),
      'up_n', (select count(*) from y where p1 > p0),
      'drop_total', coalesce((select sum(p0 - p1) from y where p1 < p0), 0),
      'drops', coalesce((select jsonb_agg(z) from (select product_id, name, category, image, p0, p1, store,
                round((p0 - p1) / p0 * 100) as pct from y where p1 < p0 order by (p0 - p1) / p0 desc, (p0 - p1) desc limit 10) z), '[]'::jsonb),
      'hikes', coalesce((select jsonb_agg(z) from (select product_id, name, category, image, p0, p1, store,
                round((p1 - p0) / p0 * 100) as pct from y where p1 > p0 * 1.03 order by (p1 - p0) / p0 desc limit 5) z), '[]'::jsonb),
      'stores', coalesce((select jsonb_agg(z) from (select store, count(*) as n from x group by store order by count(*) desc limit 6) z), '[]'::jsonb)));
end $$;
revoke all on function public.pp_public_report(timestamptz, timestamptz) from public, anon;
grant execute on function public.pp_public_report(timestamptz, timestamptz) to authenticated;

-- ---------- 5) mail type: monthly report on the 1st (whole year on 1 January). Marketing, one-click unsubscribe. ----------
insert into public.pp_email_types (type, enabled, note)
values ('report', true, '6  monthly report (found lower + watchlist + buy now + share), 1st of month; 1 Jan = year (hello@)')
on conflict (type) do update set enabled = true, note = excluded.note;
