-- PricePulse P3 AUTO-AUDIT (30 Nov 2026)
-- Every night the database checks every active store link and fills Admin > "Links to fix" > "Auto audit":
--   mismatch = the store page title is a different model than the catalog product (Dell 3530 vs DC15250, MG7922/15 vs /65)
--   price    = this store's price is far from the other stores' price for the same product (below 0.6x or above 1.6x the middle price)
--   oos      = the store page says out of stock
--   dead     = the page title looks like an error page ("Buy undefined", "Page not found"), or the weekly auto test opened it and found no price
--   stale    = no price from this store page in the last 14 days
-- Nothing on the website changes by itself: the admin decides (fix link / hide link / ignore).
-- Run once in the Supabase SQL editor. Safe to re-run.

create table if not exists public.pp_link_audit (
  product_id text not null,
  store_slug text not null,
  issue text not null check (issue in ('mismatch','price','oos','dead','stale')),
  detail jsonb not null default '{}'::jsonb,
  status text not null default 'open' check (status in ('open','ignored')),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  primary key (product_id, store_slug, issue)
);
alter table public.pp_link_audit enable row level security;
revoke all on public.pp_link_audit from public, anon, authenticated;

-- one row per nightly run / weekly auto test = the weekly report
create table if not exists public.pp_link_audit_runs (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('audit','test')),
  ran_at timestamptz not null default now(),
  counts jsonb not null default '{}'::jsonb
);
alter table public.pp_link_audit_runs enable row level security;
revoke all on public.pp_link_audit_runs from public, anon, authenticated;

-- the store's product code from a link, with the store's own Admin key_regex (a bad regex = null, never an error)
create or replace function public.pp_la_key(p_url text, p_re text)
returns text language plpgsql immutable as $$
begin
  if p_url is null or coalesce(p_re, '') = '' then return null; end if;
  return substring(p_url from p_re);
exception when others then return null;
end;
$$;

-- words of a title: lower case, "A-158WA" = "a158wa", "S25+" = "s25 plus", a lone "+" ("700+ modes", "+ M365") is dropped
create or replace function public.pp_la_toks(t text)
returns text[] language sql immutable as $$
  select array(select regexp_replace(x, '^\.+|\.+$', '', 'g') from regexp_split_to_table(
    regexp_replace(regexp_replace(regexp_replace(regexp_replace(lower(coalesce(t, '')),
      '\m([a-z])-(\d{2,}[a-z0-9]*)\M', '\1\2', 'g'),
      '([a-z]\d+)\+', '\1 plus ', 'g'),
      '\+', ' ', 'g'),
      '[^a-z0-9.]+', ' ', 'g'), '\s+') x where regexp_replace(x, '^\.+|\.+$', '', 'g') <> '')
$$;

-- model codes in a word list: letters+digits ("dc15250", "m331", "a18") or 3+ digit numbers ("3530").
-- Not codes: units ("16gb", "1440 watts", "1000 series"), decimals ("15.6"), years, chips / specs ("i5", "5g", "ip68", "ddr4", "v5")
create or replace function public.pp_la_codes(w text[])
returns text[] language plpgsql immutable as $$
declare out text[] := '{}'; x text; nx text; i int;
  unit_re text := '^\d+(\.\d+)?(gb|tb|mb|mah|mp|hz|khz|ghz|w|wh|kw|kg|g|gm|gms|mg|ml|l|ltr|cm|mm|inch|inches|in|k|p|fps|v|mbps|rpm|cc|gsm|pcs|x|th|nd|rd|st|m|ft|db|bit|nm|h|hr|hrs?|hours?|mins?|days?|months?|years?|yrs?|dpi)$';
  unit_word text := '^(watts?|watt|litres?|liters?|gb|tb|mb|mah|mp|hz|ghz|w|wh|kg|g|gm|mg|ml|l|ltr|litre|cm|mm|inch|inches|in|k|p|fps|v|mbps|rpm|cc|pcs|pieces|count|hours?|hrs?|months?|years?|days?|mins?|stars?|blades?|tons?|doors?|speeds?|ports?|layers?|modes?|burners?|jars?|channels?|series|dpi|cores?|core)$';
begin
  for i in 1..coalesce(array_length(w, 1), 0) loop
    x := w[i]; nx := coalesce(w[i + 1], '');
    continue when x !~ '\d' or x ~ '\.' or length(x) > 14;
    continue when x ~ unit_re or (x ~ '^\d+$' and nx ~ unit_word);
    continue when x ~ '^\d{1,2}$' or x ~ '^(19|20)\d{2}$';
    continue when x ~ '^(i[3579]|r[3579]|[2345]g|ip\d{2}|ddr\d|lpddr\d+x?|usb\d|gen\d+|v\d+|bt\d|wifi\d|hdr\d+|\d+(st|nd|rd|th))$';
    out := out || x;
  end loop;
  return out;
end;
$$;

-- model words right next to a model number, in the same phrase ("Pulse 4 Max", "S25 Ultra", "17 Pro", "A18 Pro").
-- Not: "Flip 7, Pro Sound" (comma), "4K Ultra HD", "43 inch X Pro" (sizes / units are not model numbers)
create or replace function public.pp_la_quals(t text)
returns text[] language plpgsql immutable as $$
declare w text[]; out text[] := '{}'; i int; p text; n text;
  q text[] := array['pro','max','plus','ultra','lite','mini','fe','se','ce','fold','flip'];
  unit_re text := '^\d+(\.\d+)?(gb|tb|mb|mah|mp|hz|ghz|w|wh|kg|g|ml|l|ltr|cm|mm|inch|inches|in|k|p|hrs?|h|x|th|nd|rd|st)$';
begin
  w := array(select x from regexp_split_to_table(btrim(
         regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(lower(coalesce(t, '')), 'hdr(\d+)\+', 'hdr\1', 'g'),
           '([a-z]\d+)\+', '\1 plus ', 'g'), '\+', ' ', 'g'), '[,|/();:\[\]–—"″]|\s-\s', ' # ', 'g'), '[^a-z0-9.#]+', ' ', 'g')), '\s+') x where x <> '');
  for i in 1..coalesce(array_length(w, 1), 0) loop
    continue when not (w[i] = any(q)) or (w[i] = 'ultra' and coalesce(w[i + 1], '') = 'hd');
    p := coalesce(w[i - 1], ''); n := coalesce(w[i + 1], '');
    if (p ~ '\d' and p !~ '\.' and p !~ unit_re) or (n ~ '\d' and n !~ '\.' and n !~ unit_re) then out := out || w[i]; end if;
  end loop;
  return array(select distinct z from unnest(out) z order by z);
end;
$$;

-- a = our catalog name, b = the store page title. Says why b is another model, or null (same / can't tell).
-- The store title is read only up to "with" ("Vivobook 16 with Office 2024 + M365": M365 is not the laptop).
create or replace function public.pp_la_other_model(a text, b text)
returns text language plpgsql immutable as $$
declare ta text[]; tb text[]; ca text[]; cb text[]; ac text; bc text; c text; same boolean := false; k int; sa text; sb text;
begin
  if coalesce(a, '') = '' or coalesce(b, '') = '' then return null; end if;
  ta := public.pp_la_toks(a); tb := public.pp_la_toks(b);
  k := array_position(tb, 'with'); if k > 2 then tb := tb[1:k - 1]; end if;
  ca := public.pp_la_codes(ta); cb := public.pp_la_codes(tb);
  ac := array_to_string(ta, ''); bc := regexp_replace(lower(b), '[^a-z0-9]', '', 'g');
  if cardinality(ca) > 0 and cardinality(cb) > 0 then
    foreach c in array ca loop if c = any(tb) or (length(c) >= 3 and position(c in bc) > 0) then same := true; end if; end loop;
    foreach c in array cb loop if c = any(ta) or (length(c) >= 3 and position(c in ac) > 0) then same := true; end if; end loop;
    if not same then return 'model'; end if;
  end if;
  sa := lower(substring(a from '\m[A-Za-z]+\d+[A-Za-z0-9]*/(\d{1,3})\M'));
  sb := lower(substring(b from '\m[A-Za-z]+\d+[A-Za-z0-9]*/(\d{1,3})\M'));
  if sa is not null and sb is not null and sa <> sb then return 'pack'; end if;
  -- a model word next to the number on one side that the other side does not have at all (Pulse 4 Max vs Pulse 4)
  if exists (select 1 from unnest(public.pp_la_quals(a)) x where not x = any(public.pp_la_toks(b)))
     or exists (select 1 from unnest(public.pp_la_quals(b)) x where not x = any(public.pp_la_toks(a))) then return 'word'; end if;
  return null;
end;
$$;

create or replace function public.pp_link_audit_run()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare c jsonb;
begin
  create temp table if not exists la_now (product_id text, store_slug text, issue text, detail jsonb) on commit drop;
  truncate la_now;

  with l as (
    select l.product_id, l.store_slug, coalesce(nullif(l.direct_url, ''), l.affiliate_url) as url, l.captured_title,
           btrim(p.name || ' ' || coalesce(p.variant, '')) as pname, s.name as sname,
           public.pp_la_key(coalesce(nullif(l.direct_url, ''), l.affiliate_url), r.key_regex) as pkey
      from public.pp_product_store_listings l
      join public.pp_catalog_products p on p.product_id = l.product_id
      join public.pp_catalog_stores s on s.slug = l.store_slug
      left join public.pp_ext_store_rules r on r.store_slug = l.store_slug
     where l.active and l.listing_status in ('active', 'out_of_stock')
  ), x as (
    select l.*, d.title as ptitle, ps.price as ps_price, ps.in_stock, ps.seen_at,
           rp.price as rp_price, rp.availability, rp.checked_at
      from l
      left join lateral (select dd.title from public.pp_ext_product_details dd
                          where dd.store = l.store_slug and dd.product_key = l.pkey order by dd.updated_at desc limit 1) d on true
      left join lateral (select y.price, y.in_stock, y.seen_at from public.pp_ext_price_seen y
                          where y.store = l.store_slug and y.product_key = l.pkey order by y.seen_at desc limit 1) ps on true
      left join lateral (select z.price, z.availability, z.checked_at from public.pp_retailer_prices z
                          where z.product_id = l.product_id and lower(z.retailer) = lower(l.sname) order by z.checked_at desc limit 1) rp on true
  ), p as (   -- this store's newest price in the last 7 days (extension page read or Admin price)
    select x.*,
           case when x.ps_price > 0 and coalesce(x.in_stock, true) and x.seen_at > now() - interval '7 days'
                 and (x.checked_at is null or x.seen_at >= x.checked_at) then x.ps_price
                when x.rp_price > 0 and x.availability = 'in_stock' and x.checked_at > now() - interval '7 days' then x.rp_price
                when x.ps_price > 0 and coalesce(x.in_stock, true) and x.seen_at > now() - interval '7 days' then x.ps_price end as cur,
           greatest(x.seen_at, x.checked_at) as last_price_at
      from x
  ), m as (
    select product_id, percentile_cont(0.5) within group (order by cur) as med, count(*) as n
      from p where cur > 0 group by product_id
  )
  insert into la_now
  -- different model on the store page
  select p.product_id, p.store_slug, 'mismatch',
         jsonb_build_object('url', p.url, 'title', coalesce(p.ptitle, p.captured_title), 'catalog', p.pname,
                            'why', public.pp_la_other_model(p.pname, coalesce(p.ptitle, p.captured_title)))
    from p where public.pp_la_other_model(p.pname, coalesce(p.ptitle, p.captured_title)) is not null
  union all
  -- price far from the other stores
  select p.product_id, p.store_slug, 'price',
         jsonb_build_object('url', p.url, 'price', p.cur, 'median', round(m.med::numeric), 'stores', m.n)
    from p join m on m.product_id = p.product_id
   where p.cur > 0 and m.n >= 3 and (p.cur < 0.6 * m.med or p.cur > 1.6 * m.med)
  union all
  select p.product_id, p.store_slug, 'oos',
         jsonb_build_object('url', p.url, 'seen_at', greatest(case when p.in_stock = false then p.seen_at end,
                                                              case when p.availability = 'out_of_stock' then p.checked_at end))
    from p
   where p.cur is null
     and ((p.in_stock = false and p.seen_at > now() - interval '7 days')
       or (p.availability = 'out_of_stock' and p.checked_at > now() - interval '7 days'))
  union all
  select p.product_id, p.store_slug, 'dead',
         jsonb_build_object('url', p.url, 'title', p.ptitle, 'src', 'title')
    from p where p.ptitle ~* '(buy undefined|undefined online|page not found|\m404\M|no longer available|product not found|something went wrong)'
  union all
  select p.product_id, p.store_slug, 'stale',
         jsonb_build_object('url', p.url, 'last', p.last_price_at)
    from p where p.last_price_at is null or p.last_price_at < now() - interval '14 days';

  -- weekly auto test said "dead": keep it until the page shows a price again or the link is changed
  delete from public.pp_link_audit a
   where a.issue = 'dead' and a.detail->>'src' = 'test'
     and (not exists (select 1 from public.pp_product_store_listings l
                       where l.product_id = a.product_id and l.store_slug = a.store_slug and l.active
                         and coalesce(nullif(l.direct_url, ''), l.affiliate_url) = a.detail->>'url')
          or exists (select 1 from public.pp_product_store_listings l
                       join public.pp_ext_store_rules r on r.store_slug = l.store_slug
                       join public.pp_ext_price_seen y on y.store = l.store_slug
                        and y.product_key = public.pp_la_key(coalesce(nullif(l.direct_url, ''), l.affiliate_url), r.key_regex)
                      where l.product_id = a.product_id and l.store_slug = a.store_slug
                        and y.price > 0 and y.seen_at > a.last_seen));

  -- what is no longer true goes away (fixed links clear themselves); ignored ones stay ignored while still true
  delete from public.pp_link_audit a
   where not (a.issue = 'dead' and a.detail->>'src' = 'test')
     and not exists (select 1 from la_now n where n.product_id = a.product_id and n.store_slug = a.store_slug and n.issue = a.issue);

  insert into public.pp_link_audit (product_id, store_slug, issue, detail)
  select distinct on (product_id, store_slug, issue) product_id, store_slug, issue, detail from la_now
  on conflict (product_id, store_slug, issue) do update
    set detail = excluded.detail, last_seen = now(),
        status = case when pp_link_audit.detail->>'url' is distinct from excluded.detail->>'url' then 'open' else pp_link_audit.status end;

  select coalesce(jsonb_object_agg(issue, n), '{}'::jsonb) into c
    from (select issue, count(*) n from public.pp_link_audit where status = 'open' group by 1) s;
  insert into public.pp_link_audit_runs (kind, counts) values ('audit', c);
  delete from public.pp_link_audit_runs where ran_at < now() - interval '120 days';
  return c;
end;
$$;
revoke all on function public.pp_link_audit_run() from public, anon, authenticated;

-- Admin: the list (+ run it now when asked)
create or replace function public.pp_admin_link_audit(p_run boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.pp_price_admins where user_id = auth.uid()) then
    raise exception 'PricePulse admin access required';
  end if;
  if p_run then perform public.pp_link_audit_run(); end if;
  return jsonb_build_object(
    'rows', coalesce((select jsonb_agg(jsonb_build_object('product_id', product_id, 'store_slug', store_slug, 'issue', issue,
              'detail', detail, 'status', status, 'first_seen', first_seen) order by first_seen desc) from public.pp_link_audit), '[]'::jsonb),
    'audit_at', (select max(ran_at) from public.pp_link_audit_runs where kind = 'audit'),
    'test_at', (select max(ran_at) from public.pp_link_audit_runs where kind = 'test'),
    'runs', coalesce((select jsonb_agg(jsonb_build_object('kind', kind, 'ran_at', ran_at, 'counts', counts) order by ran_at desc)
              from (select * from public.pp_link_audit_runs where kind = 'test' or ran_at > now() - interval '8 days' order by ran_at desc limit 20) r), '[]'::jsonb));
end;
$$;
revoke all on function public.pp_admin_link_audit(boolean) from public, anon;
grant execute on function public.pp_admin_link_audit(boolean) to authenticated;

-- Admin: ignore / open again
create or replace function public.pp_admin_link_audit_set(p_product text, p_store text, p_issue text, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.pp_price_admins where user_id = auth.uid()) then
    raise exception 'PricePulse admin access required';
  end if;
  if p_status not in ('open', 'ignored') then raise exception 'bad status'; end if;
  update public.pp_link_audit set status = p_status
   where product_id = p_product and store_slug = p_store and issue = p_issue;
end;
$$;
revoke all on function public.pp_admin_link_audit_set(text, text, text, text) from public, anon;
grant execute on function public.pp_admin_link_audit_set(text, text, text, text) to authenticated;

-- Admin: weekly auto test result from the extension. p_rows = [{"product_id","store_slug","url","s":"ok"|"oos"|"noprice"}]
create or replace function public.pp_admin_link_audit_report(p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare r jsonb; c jsonb;
begin
  if not exists (select 1 from public.pp_price_admins where user_id = auth.uid()) then
    raise exception 'PricePulse admin access required';
  end if;
  for r in select * from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) loop
    if r->>'s' = 'noprice' then
      insert into public.pp_link_audit (product_id, store_slug, issue, detail)
      values (r->>'product_id', r->>'store_slug', 'dead', jsonb_build_object('url', r->>'url', 'src', 'test'))
      on conflict (product_id, store_slug, issue) do update set last_seen = now(), detail = excluded.detail;
    elsif r->>'s' = 'ok' then
      delete from public.pp_link_audit where product_id = r->>'product_id' and store_slug = r->>'store_slug' and issue = 'dead';
    end if;
  end loop;
  select jsonb_build_object(
           'checked', jsonb_array_length(coalesce(p_rows, '[]'::jsonb)),
           'ok', (select count(*) from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) e where e->>'s' = 'ok'),
           'oos', (select count(*) from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) e where e->>'s' = 'oos'),
           'noprice', (select count(*) from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) e where e->>'s' = 'noprice'))
    into c;
  insert into public.pp_link_audit_runs (kind, counts) values ('test', c);
  return c;
end;
$$;
revoke all on function public.pp_admin_link_audit_report(jsonb) from public, anon;
grant execute on function public.pp_admin_link_audit_report(jsonb) to authenticated;

-- every night 03:15 India time (21:45 UTC)
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'pp-link-audit') then perform cron.unschedule('pp-link-audit'); end if;
    perform cron.schedule('pp-link-audit', '45 21 * * *', $job$ select public.pp_link_audit_run() $job$);
  else
    raise notice 'pg_cron is off: Admin "Run audit now" still works.';
  end if;
end;
$$;

select public.pp_link_audit_run();
