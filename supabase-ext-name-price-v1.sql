-- PricePulse V433 (Step 5): shared cache for a product NAME (typed, or read from a screenshot).
-- Prices that any shopper's PricePulse extension saw in the last 7 days (V446, was 48 hours), found by the product title.
-- These are NEVER "verified": the site shows them as "Seen Xh ago".
-- Returns only store, title, url, price, mrp, seen time, photo (no user data). V440: + photo. Run once in the Supabase SQL editor. Safe to re-run.
create or replace function public.pp_ext_price_by_name(p_q text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare q text; toks text[]; v jsonb;
begin
  -- "256 GB" and "256GB" are the same word; decimals (6.3 inch) are not model numbers
  q := btrim(regexp_replace(regexp_replace(regexp_replace(lower(coalesce(p_q, '')), '[0-9]+\.[0-9]+', ' ', 'g'), '([0-9]+) *(gb|tb)', '\1\2', 'g'), '[^a-z0-9]+', ' ', 'g'));
  if length(q) < 3 or length(q) > 80 then return '[]'::jsonb; end if;
  toks := array(select distinct t from unnest(string_to_array(q, ' ')) t where t <> '');
  -- at least 2 words and a model number (same rule as the site's name match)
  if coalesce(array_length(toks, 1), 0) < 2 or array_length(toks, 1) > 8
     or not exists (select 1 from unnest(toks) t where t ~ '[0-9]') then return '[]'::jsonb; end if;

  with d as (   -- store pages the extension saved, whose title has every word (whole words only)
    select dd.store, dd.product_key, dd.url, dd.title, case when jsonb_typeof(dd.images) = 'array' then dd.images->>0 end as img
      from public.pp_ext_product_details dd
     where dd.title is not null and dd.url ~ '^https://'
       and (select bool_and(regexp_replace(regexp_replace(lower(dd.title), '[0-9]+\.[0-9]+', ' ', 'g'), '([0-9]+) *(gb|tb)', '\1\2', 'g') ~ ('(^|[^a-z0-9])' || t || '($|[^a-z0-9])')) from unnest(toks) t)
     limit 200
  ), seen as (  -- newest price seen on each of those pages
    select d.store, d.title, d.url, ps.price, ps.mrp, ps.seen_at, 'seen'::text as src,
           coalesce(nullif(ps.image_url, ''), d.img) as image
      from d
      join lateral (select x.price, x.mrp, x.in_stock, x.seen_at, x.image_url from public.pp_ext_price_seen x
                     where x.store = d.store and x.product_key = d.product_key
                     order by x.seen_at desc limit 1) ps on true
     where coalesce(ps.in_stock, true) and ps.price > 0 and ps.seen_at > now() - interval '7 days'
  ), live as (  -- other-store prices the extension found live (exact match only)
    select distinct on (c.target_store, c.url) c.target_store as store, c.title, c.url, c.price, c.mrp, c.seen_at, 'live'::text as src,
           null::text as image
      from public.pp_ext_live_cache c
     where c.match = 'exact' and c.price > 0 and c.url ~ '^https://' and c.title is not null
       and c.seen_at > now() - interval '7 days'
       and (select bool_and(regexp_replace(regexp_replace(lower(c.title), '[0-9]+\.[0-9]+', ' ', 'g'), '([0-9]+) *(gb|tb)', '\1\2', 'g') ~ ('(^|[^a-z0-9])' || t || '($|[^a-z0-9])')) from unnest(toks) t)
     order by c.target_store, c.url, c.seen_at desc
  )
  select coalesce(jsonb_agg(jsonb_build_object('store', store, 'title', title, 'url', url, 'price', price,
           'mrp', mrp, 'seen_at', seen_at, 'src', src, 'image', image) order by price), '[]'::jsonb)
    into v
    from (select * from seen union all select * from live order by price limit 60) r;
  return v;
end;
$$;
revoke all on function public.pp_ext_price_by_name(text) from public;
grant execute on function public.pp_ext_price_by_name(text) to anon, authenticated;
