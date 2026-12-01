-- PricePulse V443 (Find page, link search without the extension, e.g. on phones):
-- what PricePulse extension users saw for this exact store page in the last 7 days (V446, was 48 hours).
-- Finds the saved page by the link's host + product code (ASIN, Flipkart itm/pid, Croma/Vijay Sales/Reliance number ...).
-- Returns the page title + photo + its newest seen price, and the other-store prices the extension found live for it.
-- Never "verified" (the site shows "Seen Xh ago"). No user data. Run once in the Supabase SQL editor. Safe to re-run.
create or replace function public.pp_ext_price_by_link(p_url text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare h text; toks text[]; d record; ps record; v jsonb;
begin
  if p_url is null or p_url !~* '^https://' or length(p_url) > 2000 then return jsonb_build_object('ok', false); end if;
  h := lower(regexp_replace(substring(p_url from '^https?://([^/?#]+)'), '^(www|m)\.', ''));
  toks := array(select distinct upper(m[1]) from regexp_matches(p_url, '([A-Za-z0-9]{5,})', 'g') m);
  if h is null or coalesce(array_length(toks, 1), 0) = 0 then return jsonb_build_object('ok', false); end if;

  select dd.store, dd.product_key, dd.title,
         case when jsonb_typeof(dd.images) = 'array' then dd.images->>0 end as img
    into d
    from public.pp_ext_product_details dd
   where upper(dd.product_key) = any(toks)
     and lower(regexp_replace(substring(dd.url from '^https?://([^/?#]+)'), '^(www|m)\.', '')) = h
   order by length(dd.product_key) desc, dd.updated_at desc
   limit 1;
  if not found then return jsonb_build_object('ok', false); end if;

  select x.price, x.mrp, x.in_stock, x.seen_at, x.image_url into ps
    from public.pp_ext_price_seen x
   where x.store = d.store and x.product_key = d.product_key
   order by x.seen_at desc limit 1;

  select coalesce(jsonb_agg(jsonb_build_object('store', c.ts, 'title', c.title, 'url', c.url, 'price', c.price,
           'mrp', c.mrp, 'seen_at', c.seen_at)), '[]'::jsonb)
    into v
    from (select distinct on (lc.target_store) lc.target_store as ts, lc.title, lc.url, lc.price, lc.mrp, lc.seen_at
            from public.pp_ext_live_cache lc
           where lc.store = d.store and lc.product_key = d.product_key and lc.match = 'exact'
             and lc.price > 0 and lc.url ~ '^https://' and lc.seen_at > now() - interval '7 days'
           order by lc.target_store, lc.seen_at desc) c;

  return jsonb_build_object('ok', true, 'store', d.store, 'title', d.title,
    'image', coalesce(nullif(ps.image_url, ''), d.img),
    'price', case when ps.seen_at > now() - interval '7 days' and coalesce(ps.in_stock, true) and ps.price > 0 then ps.price end,
    'mrp', ps.mrp, 'seen_at', ps.seen_at, 'rows', v);
end;
$$;
revoke all on function public.pp_ext_price_by_link(text) from public;
grant execute on function public.pp_ext_price_by_link(text) to anon, authenticated;
