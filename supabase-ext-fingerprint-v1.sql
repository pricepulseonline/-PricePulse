-- PricePulse V447 P2 FINGERPRINT (Find page without the extension, e.g. on phones)
-- pp_fp_key(title) = the product's model key from a store title: model codes + model words (Pro / Max / Note / Nord ...),
-- no brand, no colour, no RAM / storage ("REDMI Note 15 SE 5G (Blue, 128 GB)" -> "15|note se"). No model number = null.
-- pp_ext_price_by_fp(title) = every store page PricePulse extension users saw with the same key in the last 7 days
-- (newest price per store page, all variants: the site keeps the one that fits, newest first) + the other-store prices the extension found live for those pages.
-- It only finds CANDIDATES: the site then checks each one with the full fingerprint (ppLinkKit.same: brand + model + variant).
-- Never "verified" (the site shows "Seen Xh ago"). No user data. Run once in the Supabase SQL editor. Safe to re-run.

create or replace function public.pp_fp_key(t text)
returns text
language plpgsql
immutable
as $$
declare
  s text; parts text[]; c text; w text[]; full_w text[]; x text; nx text; n int; i int;
  codes text[] := '{}'; quals text[] := '{}';
  qual_list text[] := array['pro','max','plus','ultra','lite','mini','fe','neo','prime','air','edge','se','ce','power','play','turbo','go','note','fold','flip','slim','nxt','nord','gt','r','xl','xr','xs'];
  unit_re text := '^\d+(\.\d+)?(gb|tb|mb|mah|mp|hz|khz|ghz|w|wh|kw|kg|g|gm|gms|mg|ml|l|ltr|cm|mm|inch|inches|in|k|p|fps|v|mbps|rpm|cc|gsm|pcs|x|th|nd|rd|st|m|ft|db|bit|nm|h|hr|hrs?|hours?|mins?|days?|months?|years?|yrs?)$';
  unit_word text := '^(watts?|litres?|liters?|gb|tb|mb|mah|mp|hz|ghz|w|wh|kg|g|gm|mg|ml|l|ltr|litre|cm|mm|inch|inches|in|k|p|fps|v|mbps|rpm|cc|pcs|pieces|count|hours?|hrs?|months?|years?|days?|mins?|stars?|blades?|tons?|doors?|speeds?|ports?|layers?|modes?|burners?|jars?|channels?)$';   -- V2.1.76: "5 Star", "3 Blade" are specs, not model numbers
begin
  if t is null or length(t) > 600 then return null; end if;
  s := lower(t);
  -- store wrapping ("Buy X Online - Croma") is not the product
  s := regexp_replace(s, '\s*[-|–—:]\s*(croma|amazon\.in|flipkart(\.com)?|reliance digital|vijay sales|tata cliq|snapdeal|myntra|ajio|nykaa|purplle|jiomart)\y.*$', '');
  s := regexp_replace(s, '^\s*(buy|shop|order)\s+', '');
  s := regexp_replace(s, '^\s*brand\s+new\s+', '');
  -- the title's core: no brackets, cut at "|", " - ", "," (at least 3 words)
  c := regexp_replace(regexp_replace(s, '\(.*?\)|\[.*?\]', ' ', 'g'), '\s+', ' ', 'g');
  parts := array(select btrim(p) from regexp_split_to_table(c, '\s[|–—-]\s|\||,') p where btrim(p) <> '');
  c := coalesce(parts[1], '');
  i := 2;
  while i <= coalesce(array_length(parts, 1), 0) and array_length(regexp_split_to_array(btrim(c), '\s+'), 1) < 3 loop
    c := c || ' ' || parts[i]; i := i + 1;
  end loop;
  -- words (same clean-up as the extension's tokens())
  c := regexp_replace(c, '\y([a-z])-(\d{2,}[a-z0-9]*)\y', '\1\2', 'g');   -- V2.1.76: "A-158WA" = "A158WA"
  -- V2.1.82: one store writes a model code in one piece ("B640WGG9DF", also the words of a link), another splits it ("B640WGG-9DF") = one key
  c := regexp_replace(c, '\y(?=[a-z0-9]{4,8}-[a-z0-9]{2,4}\y)([a-z]{1,5}\d{2,}[a-z0-9]*)-(?!\d+(gb|tb|mb|mah|mp|hz|w|wh|kg|g|gm|mg|ml|l|mm|cm|k|p|v|in|inch|m|h|hr|x)\y)(\d{1,2}[a-z]{1,3})\y', '\1\2', 'g');
  c := regexp_replace(c, '\d+(\.\d+)?\s*%', ' ', 'g');   -- "90% less fat" is not a model number
  c := regexp_replace(c, '\yw/', ' with ', 'g');   -- "480 w/ 60H" = with, not 480 W
  c := regexp_replace(c, 'air[\s-]?fryers?', 'airfryer', 'g');
  c := regexp_replace(c, '\y([a-z]+\d+[a-z0-9]*)/\d{1,3}\y', '\1', 'g');
  c := regexp_replace(c, '(\d\s?(gb|tb))\s*\+\s*(?=\d)', '\1 ', 'g');   -- "8GB+256GB" is RAM + storage, not Plus
  c := regexp_replace(c, '(\d)\s*\+\s*(?=\d+\s?(gb|tb))', '\1gb ', 'g');
  c := regexp_replace(c, '\y(spf\s?\d+)\s*\++', '\1 ', 'g');
  c := regexp_replace(c, '\ypa\s*\++', 'pa ', 'g');
  c := regexp_replace(c, '\+', ' plus ', 'g');
  c := regexp_replace(c, '[^a-z0-9.]+', ' ', 'g');
  c := regexp_replace(c, '(\D)\.|\.(\D)', '\1 \2', 'g');
  w := array(select x2 from regexp_split_to_table(btrim(c), '\s+') x2 where x2 <> '');
  n := coalesce(array_length(w, 1), 0);
  for i in 1..n loop
    x := w[i]; nx := coalesce(w[i + 1], '');
    continue when x = 'ultra' and nx = 'hd';   -- V2.1.76: "Ultra HD" is the picture, not the Ultra model
    if x ~ '\d' then
      continue when x ~ unit_re or (x ~ '^\d+(\.\d+)?$' and nx ~ unit_word);
      continue when x ~ '^(4g|5g|3g|lte)$' or x ~ '^spf\d+$' or (x ~ '^\d+$' and i > 1 and w[i - 1] = 'spf');
      continue when x ~ '^(19|20)\d{2}$' and n > 3;
      continue when length(x) > 12;
      continue when x ~ '^\d{2,3}$' and s ~ ('\y' || x || '(\.\d+)?\s?("|inch|in\y)');   -- V2.1.76: '55"' is the screen size
      codes := codes || replace(x, '.', '');
    elsif x = any(qual_list) then
      quals := quals || x;
    end if;
  end loop;
  -- V2.1.73: the model in the first brackets ("Nothing Phone (4a)") when the name has none
  if coalesce(array_length(codes, 1), 0) = 0 then
    x := btrim(coalesce(substring(s from '\(([^)]{1,6})\)'), ''));
    if x ~ '^[a-z]?\d{1,3}[a-z]{0,2}$' and x !~ unit_re and x !~ '^(19|20)\d{2}$' then codes := codes || x; end if;
  end if;
  -- "Philips 6.2 L Air Fryer, NA231/00": a letters+digits code from the rest of the title
  if coalesce(array_length(codes, 1), 0) = 0 then
    full_w := array(select x2 from regexp_split_to_table(btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(s, '\y([a-z])-(\d{2,}[a-z0-9]*)\y', '\1\2', 'g'), '\y(?=[a-z0-9]{4,8}-[a-z0-9]{2,4}\y)([a-z]{1,5}\d{2,}[a-z0-9]*)-(?!\d+(gb|tb|mb|mah|mp|hz|w|wh|kg|g|gm|mg|ml|l|mm|cm|k|p|v|in|inch|m|h|hr|x)\y)(\d{1,2}[a-z]{1,3})\y', '\1\2', 'g'), '\y([a-z]+\d+[a-z0-9]*)/\d{1,3}\y', '\1', 'g'), '[^a-z0-9.]+', ' ', 'g')), '\s+') x2 where x2 <> '');
    codes := array(select distinct replace(y, '.', '') from unnest(full_w) y
                    where y ~ '^[a-z]{1,4}\d{3,}[a-z0-9]*$' and length(y) <= 12 and y !~ unit_re);
  end if;
  if coalesce(array_length(codes, 1), 0) = 0 then return null; end if;
  return array_to_string(array(select distinct z from unnest(codes) z order by z), ' ') || '|' ||
         array_to_string(array(select distinct z from unnest(quals) z order by z), ' ');
end;
$$;

create index if not exists pp_ext_product_details_fp_idx on public.pp_ext_product_details (public.pp_fp_key(title));
-- V2.1.76 / V2.1.82: the key rules changed = the index is built again with the new keys
reindex index public.pp_ext_product_details_fp_idx;

create or replace function public.pp_ext_price_by_fp(p_title text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare k text; v jsonb;
begin
  k := public.pp_fp_key(p_title);
  if k is null then return '[]'::jsonb; end if;
  select coalesce(jsonb_agg(jsonb_build_object('store', r.store, 'title', r.title, 'url', r.url, 'price', r.price,
           'mrp', r.mrp, 'seen_at', r.seen_at, 'image', r.image, 'src', r.src) order by r.seen_at desc), '[]'::jsonb)
    into v
    from (
      select distinct on (a.store, a.url) a.* from (
        -- store pages with the same key: their newest seen price
        select d.store, d.title, d.url, ps.price, ps.mrp, ps.seen_at,
               coalesce(nullif(ps.image_url, ''), case when jsonb_typeof(d.images) = 'array' then d.images->>0 end) as image, 'page' as src
          from public.pp_ext_product_details d
          join lateral (select x.price, x.mrp, x.in_stock, x.seen_at, x.image_url from public.pp_ext_price_seen x
                         where x.store = d.store and x.product_key = d.product_key order by x.seen_at desc limit 1) ps on true
         where public.pp_fp_key(d.title) = k and d.url ~ '^https://'
           and ps.seen_at > now() - interval '7 days' and coalesce(ps.in_stock, true) and ps.price > 0
        union all
        -- other stores the extension found live (exact) for those pages
        select lc.target_store, lc.title, lc.url, lc.price, lc.mrp, lc.seen_at, null, 'live'
          from public.pp_ext_product_details d
          join public.pp_ext_live_cache lc on lc.store = d.store and lc.product_key = d.product_key
         where public.pp_fp_key(d.title) = k and lc.match = 'exact' and lc.price > 0 and lc.url ~ '^https://'
           and lc.seen_at > now() - interval '7 days' and public.pp_fp_key(lc.title) = k
      ) a
      order by a.store, a.url, a.seen_at desc
      limit 80
    ) r;
  return v;
end;
$$;
revoke all on function public.pp_ext_price_by_fp(text) from public;
grant execute on function public.pp_ext_price_by_fp(text) to anon, authenticated;
