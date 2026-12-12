-- PricePulse (6 Dec 2026): the extension shows the SAME product photo as the site (one rule for both).
-- Run in Supabase SQL Editor. Safe to run again.
-- Site rule: curated main photo (Admin) > live photo > catalog photo, then our own stored copy of it (pp_image_mirror).
-- Before: the extension's "Best deals" / "Similar" / Alerts / Wishlist used only image_url, so many cards showed letters.

create or replace function public.pp_photo_of(p public.pp_catalog_products)
returns text language sql stable security definer set search_path = public as $$
  with u as (
    select nullif(trim(coalesce(
      case when p.metadata -> 'site_images' ->> 'mode' = 'curated' then nullif(p.metadata -> 'site_images' -> 'primary' ->> 'url', '') end,
      nullif(p.live_image_url, ''), nullif(p.image_url, ''), '')), '') as url)
  select coalesce(
    (select m.stored_url from public.pp_image_mirror m, u where m.src_url = u.url and m.verdict in ('ok', 'dup') and m.stored_url <> ''),
    (select url from u))
$$;
revoke all on function public.pp_photo_of(public.pp_catalog_products) from public, anon, authenticated;

-- photos for a list of products (extension Alerts / Wishlist)
create or replace function public.pp_photos(p_ids text[])
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(p.product_id, public.pp_photo_of(p)), '{}'::jsonb)
  from public.pp_catalog_products p where p.product_id = any(coalesce(p_ids, '{}')) and cardinality(p_ids) <= 200
$$;
revoke all on function public.pp_photos(text[]) from public;
grant execute on function public.pp_photos(text[]) to anon, authenticated;
