-- PricePulse Q10 back-in-stock V2 (4 Dec 2026). Run in Supabase > SQL Editor (after supabase-alerts-extra-v1.sql + supabase-link-audit-v1.sql
-- + supabase-ext-fingerprint-v1.sql). Safe to run again. After running: deploy Edge Function send-deal-alerts. 
--
-- One table for every back-in-stock alert (pp_stock_alerts), set from the site (product page / Find page) or the extension (store page):
--   * catalog alert (product_id) = a PricePulse product. Mail when the SITE shows it in stock = a verified, published, in-stock price
--     that is still fresh (24 h). Mail button -> its product page.
--   * link alert (store + product_key, product_id null) = a product not in the catalog. Mail when PricePulse data sees it in stock
--     after the alert was set: that page itself, or the same product at another store (extension shoppers, Admin "Daily store check",
--     later APIs). Mail button -> the Find page for that link (never called "verified").
--   A link alert whose product is later added to the catalog becomes a catalog alert by itself (pp_stock_alerts_upgrade).

-- 1) table: link fields
alter table public.pp_stock_alerts alter column product_id drop not null;
alter table public.pp_stock_alerts add column if not exists store text;        -- store slug (pp_catalog_stores.slug)
alter table public.pp_stock_alerts add column if not exists product_key text;  -- the store's product key (pp_ext_store_rules.key_regex)
alter table public.pp_stock_alerts add column if not exists url text;
alter table public.pp_stock_alerts add column if not exists fp text;           -- pp_fp_key(title): finds the same product at other stores
alter table public.pp_stock_alerts add column if not exists image_url text;
alter table public.pp_stock_alerts add column if not exists source text not null default 'site';
create unique index if not exists pp_stock_alerts_link_uq on public.pp_stock_alerts (user_id, store, product_key) where product_id is null;

-- 2) store link -> catalog product (same key rule as the link audit)
create or replace function public.pp_stock_catalog_of(p_store text, p_key text)
returns text language sql stable security definer set search_path = public as $fn$
  select l.product_id from public.pp_product_store_listings l
    join public.pp_ext_store_rules r on r.store_slug = l.store_slug
   where l.store_slug = p_store and l.active and coalesce(p_key, '') <> ''
     and public.pp_la_key(coalesce(nullif(l.direct_url, ''), l.affiliate_url), r.key_regex) = p_key
   limit 1;
$fn$;
revoke all on function public.pp_stock_catalog_of(text, text) from public, anon, authenticated;

-- 3) set / read an alert from the extension or the Find page. p_mode: 'get' | 'on' | 'off'. p_product = catalog id when the caller knows it.
create or replace function public.pp_stock_alert_link(p_store text, p_key text, p_url text, p_title text, p_image text,
                                                     p_mode text default 'get', p_product text default null, p_source text default 'extension')
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare v_uid uuid := auth.uid(); v_pid text; v_on boolean;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'sign in'); end if;
  if coalesce(p_key, '') = '' and coalesce(p_store, '') <> '' then  -- the site sends only the link: the key comes from the store rule (as the extension's)
    p_key := (select public.pp_la_key(p_url, r.key_regex) from public.pp_ext_store_rules r where r.store_slug = p_store limit 1);
  end if;
  v_pid := coalesce(nullif(p_product, ''), public.pp_stock_catalog_of(p_store, p_key));
  if v_pid is not null and not exists (select 1 from public.pp_catalog_products where product_id = v_pid) then v_pid := null; end if;
  if v_pid is null and (coalesce(p_store, '') = '' or coalesce(p_key, '') = '' or coalesce(p_url, '') !~ '^https://') then
    return jsonb_build_object('ok', false, 'error', 'bad');
  end if;
  v_on := exists (select 1 from public.pp_stock_alerts s where s.user_id = v_uid and s.status = 'waiting'
                   and ((v_pid is not null and s.product_id = v_pid) or (v_pid is null and s.product_id is null and s.store = p_store and s.product_key = p_key)));
  if p_mode = 'off' and v_on then
    delete from public.pp_stock_alerts s where s.user_id = v_uid and s.status = 'waiting'
       and ((v_pid is not null and s.product_id = v_pid) or (v_pid is null and s.product_id is null and s.store = p_store and s.product_key = p_key));
    v_on := false;
  elsif p_mode = 'on' and not v_on then
    if (select count(*) from public.pp_stock_alerts where user_id = v_uid and status = 'waiting') >= 20 then
      return jsonb_build_object('ok', false, 'error', 'max 20');
    end if;
    if v_pid is not null then
      insert into public.pp_stock_alerts (user_id, product_id, product_name, email_to, store, product_key, url, fp, image_url, source)
      values (v_uid, v_pid, left(coalesce((select name from public.pp_catalog_products where product_id = v_pid), p_title, ''), 200),
              (select email from auth.users where id = v_uid), nullif(p_store, ''), nullif(p_key, ''), nullif(p_url, ''),
              public.pp_fp_key(coalesce(p_title, '')), nullif(p_image, ''), left(coalesce(p_source, 'site'), 20))
      on conflict (user_id, product_id) do update set status = 'waiting', created_at = now(), sent_at = null,
        email_to = excluded.email_to, store = excluded.store, product_key = excluded.product_key, url = excluded.url, source = excluded.source;
    else
      delete from public.pp_stock_alerts where user_id = v_uid and product_id is null and store = p_store and product_key = p_key; -- an old sent one
      insert into public.pp_stock_alerts (user_id, product_id, product_name, email_to, store, product_key, url, fp, image_url, source)
      values (v_uid, null, left(coalesce(p_title, ''), 200), (select email from auth.users where id = v_uid), p_store, p_key, p_url,
              public.pp_fp_key(coalesce(p_title, '')), nullif(p_image, ''), left(coalesce(p_source, 'extension'), 20));
    end if;
    v_on := true;
  end if;
  return jsonb_build_object('ok', true, 'on', v_on, 'product_id', v_pid);
end $fn$;
revoke all on function public.pp_stock_alert_link(text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.pp_stock_alert_link(text, text, text, text, text, text, text, text) to authenticated;

-- 4) the site reads the signed-in user's waiting alerts once: catalog ids + "u:<link>" for link alerts
drop function if exists public.pp_stock_alert_mine();
create or replace function public.pp_stock_alert_mine()
returns text[] language sql stable security definer set search_path = public as $fn$
  select coalesce(array_agg(coalesce(product_id, 'u:' || url) order by created_at), '{}')
    from public.pp_stock_alerts where user_id = auth.uid() and status = 'waiting';
$fn$;
revoke all on function public.pp_stock_alert_mine() from public, anon;
grant execute on function public.pp_stock_alert_mine() to authenticated;

-- 5) link alert whose product is now in the catalog -> catalog alert (the sender calls this first)
create or replace function public.pp_stock_alerts_upgrade()
returns int language plpgsql security definer set search_path = public as $fn$
declare n int;
begin
  update public.pp_stock_alerts s set product_id = c.pid
    from (select a.id, public.pp_stock_catalog_of(a.store, a.product_key) as pid from public.pp_stock_alerts a
           where a.product_id is null and a.status = 'waiting') c
   where s.id = c.id and c.pid is not null
     and not exists (select 1 from public.pp_stock_alerts d where d.user_id = s.user_id and d.product_id = c.pid);
  get diagnostics n = row_count; return n;
end $fn$;
revoke all on function public.pp_stock_alerts_upgrade() from public, anon, authenticated;

-- 6) who gets the email now (nothing is sent by this function). Columns: kind 'catalog' | 'link', store_list = every store with its
--    in-stock price (catalog: also its out-of-stock stores, like the product page).
drop function if exists public.pp_stock_alerts_due(int);
create or replace function public.pp_stock_alerts_due(p_limit int default 40)
returns table (id bigint, user_id uuid, kind text, product_id text, link text, product_name text, email_to text,
               price numeric, retailer text, mrp numeric, stores int, image text, chat_id bigint, store_list jsonb)
language sql stable security definer set search_path = public as $fn$
  with w as (
    select s.*, coalesce(nullif(s.email_to, ''), u.email) as mail, l.chat_id
      from public.pp_stock_alerts s
      left join auth.users u on u.id = s.user_id
      left join public.pp_tg_links l on l.user_id = s.user_id
     where s.status = 'waiting'
  ),
  -- catalog: the site shows it in stock = a verified, published, in-stock price that is still fresh (24 h). Mail at once, even when
  -- that check was a little before the alert (the shopper saw an old page): the product can be bought now.
  cat as (
    select w.id, w.user_id, 'catalog'::text as kind, w.product_id, null::text as link,
           coalesce(nullif(c.name, ''), nullif(w.product_name, ''), w.product_id) as product_name, w.mail as email_to,
           b.price, b.retailer, b.mrp, b.stores,
           coalesce((select m.stored_url from public.pp_image_mirror m
                      where m.src_url = coalesce(nullif(c.live_image_url, ''), c.image_url) and m.verdict in ('ok', 'dup') and m.stored_url <> ''),
                    nullif(c.live_image_url, ''), c.image_url) as image,
           w.chat_id,
           (select coalesce(jsonb_agg(jsonb_build_object('store', cs.name, 'price', rp.price) order by rp.price asc nulls last, cs.name), '[]'::jsonb)
              from public.pp_product_store_listings sl
              join public.pp_catalog_stores cs on cs.slug = sl.store_slug
              left join lateral (select r.price from public.pp_retailer_prices r
                                  where r.product_id = sl.product_id and r.retailer = cs.name and r.published
                                    and r.availability = 'in_stock' and r.expires_at > now() limit 1) rp on true
             where sl.product_id = w.product_id and sl.active and sl.listing_status <> 'not_listed') as store_list,
           w.created_at
      from w
      join lateral (
        select r.price, r.retailer, (to_jsonb(r) ->> 'mrp')::numeric as mrp, (count(*) over ())::int as stores
          from public.pp_retailer_prices r
         where r.product_id = w.product_id and r.published and r.availability = 'in_stock' and r.expires_at > now()
         order by r.price asc limit 1) b on true
      left join public.pp_catalog_products c on c.product_id = w.product_id
     where w.product_id is not null
  ),
  -- link: in stock seen after the alert - this page, other stores found from this page (live cache), same product (fingerprint)
  seen as (
    select w.id as aid, x.store, x.price, x.mrp
      from w join public.pp_ext_price_seen x on x.store = w.store and x.product_key = w.product_key
     where w.product_id is null and x.in_stock and x.price > 0 and x.seen_at >= w.created_at
    union all
    select w.id, lc.target_store, lc.price, lc.mrp
      from w join public.pp_ext_live_cache lc on lc.store = w.store and lc.product_key = w.product_key
     where w.product_id is null and lc.match = 'exact' and lc.price > 0 and lc.seen_at >= w.created_at
    union all
    select w.id, x.store, x.price, x.mrp
      from w join public.pp_ext_product_details d on public.pp_fp_key(d.title) = w.fp
             join public.pp_ext_price_seen x on x.store = d.store and x.product_key = d.product_key
     where w.product_id is null and coalesce(w.fp, '') <> '' and x.in_stock and x.price > 0 and x.seen_at >= w.created_at
  ),
  seen1 as (  -- one row per store: its lowest in-stock price, with the store's name
    select s.aid, coalesce(cs.name, s.store) as store, min(s.price) as price, min(s.mrp) as mrp
      from seen s left join public.pp_catalog_stores cs on cs.slug = s.store or lower(cs.name) = lower(s.store)
     group by s.aid, coalesce(cs.name, s.store)
  ),
  lnk as (
    select w.id, w.user_id, 'link'::text as kind, null::text as product_id, w.url as link,
           coalesce(nullif(w.product_name, ''), 'Your product') as product_name, w.mail as email_to,
           b.price, b.store as retailer, b.mrp, (select count(*) from seen1 z where z.aid = w.id)::int as stores,
           w.image_url as image, w.chat_id,
           (select jsonb_agg(jsonb_build_object('store', z.store, 'price', z.price) order by z.price) from seen1 z where z.aid = w.id) as store_list,
           w.created_at
      from w join lateral (select z.store, z.price, z.mrp from seen1 z where z.aid = w.id order by z.price limit 1) b on true
     where w.product_id is null
  )
  select id, user_id, kind, product_id, link, product_name, email_to, price, retailer, mrp, stores, image, chat_id, store_list
    from (select * from cat union all select * from lnk) a
   order by created_at
   limit greatest(1, least(coalesce(p_limit, 40), 100));
$fn$;
revoke all on function public.pp_stock_alerts_due(int) from public, anon, authenticated;

-- 7) Admin: what to check first (catalog products + link alerts that people are waiting for)
create or replace function public.pp_admin_stock_waiting()
returns jsonb language sql stable security definer set search_path = public as $fn$
  select jsonb_build_object(
    'products', coalesce((select jsonb_object_agg(product_id, n) from (select product_id, count(*) n from public.pp_stock_alerts
                           where status = 'waiting' and product_id is not null group by 1) a), '{}'::jsonb),
    'links', coalesce((select jsonb_agg(jsonb_build_object('url', url, 'store', store, 'title', product_name, 'n', n) order by n desc) from
                       (select url, store, max(product_name) as product_name, count(*) n from public.pp_stock_alerts
                         where status = 'waiting' and product_id is null and url ~ '^https://' group by url, store) b), '[]'::jsonb))
  where exists (select 1 from public.pp_price_admins pa where pa.user_id = auth.uid());
$fn$;
revoke all on function public.pp_admin_stock_waiting() from public, anon;
grant execute on function public.pp_admin_stock_waiting() to authenticated;

-- 8) Admin card "Back-in-stock alerts": every alert, newest first (waiting first), with what happened
create or replace function public.pp_admin_stock_list(p_limit int default 300)
returns jsonb language sql stable security definer set search_path = public as $fn$
  select coalesce(jsonb_agg(to_jsonb(t) order by t.w desc, t.at desc), '[]'::jsonb) from (
    select s.id, s.product_id, coalesce(nullif(c.name, ''), nullif(s.product_name, ''), s.product_id, s.url) as name, s.store, s.url,
           s.email_to, s.source, s.status, s.created_at, s.sent_at, s.sent_price, s.sent_retailer,
           (s.status = 'waiting') as w, coalesce(s.sent_at, s.created_at) as at
      from public.pp_stock_alerts s left join public.pp_catalog_products c on c.product_id = s.product_id
     order by (s.status = 'waiting') desc, coalesce(s.sent_at, s.created_at) desc
     limit greatest(1, least(coalesce(p_limit, 300), 1000))) t
  where exists (select 1 from public.pp_price_admins pa where pa.user_id = auth.uid());
$fn$;
revoke all on function public.pp_admin_stock_list(int) from public, anon;
grant execute on function public.pp_admin_stock_list(int) to authenticated;

-- old helpers no longer used by the site (one button for every case now = pp_stock_alert_link)
drop function if exists public.pp_stock_alert_status(text);
drop function if exists public.pp_stock_alert_toggle(text, text);

-- Check after running:
--   select kind, product_name, price, retailer, stores, store_list from public.pp_stock_alerts_due(5);   -- who would get the mail now
--   select status, (product_id is null) as link_alert, count(*) from public.pp_stock_alerts group by 1, 2;
