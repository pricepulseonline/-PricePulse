-- PricePulse 7 Dec 2026: a store's own logo is never a product photo (OnePlus puts its logo in og:image).
-- 1) remove logo / banner pictures already saved as product photos (they show again as empty -> Find page / extension fill them)
update public.pp_ext_wishlist set image = null
 where image ~* '(^|[/_.=-])(logo|logos|banner|sprite|icons?|favicon|placeholder)([/_.-]|$)';
update public.pp_deal_alerts set product_image = null
 where ext_url is not null and product_image ~* '(^|[/_.=-])(logo|logos|banner|sprite|icons?|favicon|placeholder)([/_.-]|$)';

-- 2) photo fill: never saves a logo, and a saved logo counts as "no photo"
create or replace function public.pp_fill_ext_photo(p_url text, p_image text)
returns integer language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); u text := public.pp_url_norm(p_url); img text := left(coalesce(p_image, ''), 500); n integer := 0; k integer;
  bad text := '(^|[/_.=-])(logo|logos|banner|sprite|icons?|favicon|placeholder)([/_.-]|$)';
begin
  if uid is null or u !~ '^https://' or img !~ '^https://' then return 0; end if;
  if img ~* '(media-amazon|ssl-images-amazon|images-amazon)\.' then return 0; end if;
  if img ~* bad then return 0; end if;
  update public.pp_ext_wishlist set image = img
   where user_id = uid and (coalesce(image, '') = '' or image ~* bad) and public.pp_url_norm(url) = u;
  get diagnostics k = row_count; n := n + k;
  update public.pp_deal_alerts set product_image = img
   where user_id = uid and (coalesce(product_image, '') = '' or product_image ~* bad) and public.pp_url_norm(ext_url) = u;
  get diagnostics k = row_count; n := n + k;
  return n;
end $$;
revoke all on function public.pp_fill_ext_photo(text, text) from public, anon;
grant execute on function public.pp_fill_ext_photo(text, text) to authenticated;
