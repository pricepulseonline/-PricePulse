-- PricePulse (6 Dec 2026): a saved product from the extension (Wishlist / Deal alert) with NO photo gets one.
-- Run in Supabase SQL Editor. Safe to run again.
-- How: Wishlist + Deal alerts open such a product on the Find page. The Find page compares the other stores and shows
-- a photo from there; that photo is saved to the user's OWN row, only when the row has no photo yet.
-- Amazon photos are never saved (Associates rule) - only a photo from another store.
-- Also fixes the extension's own "fill the photo" step for Wishlist rows (the table had no update right).

-- extension: a user may fill ONLY the photo of their own Wishlist row
grant update (image) on public.pp_ext_wishlist to authenticated;
drop policy if exists "Users can fill photo of own ext wishlist" on public.pp_ext_wishlist;
create policy "Users can fill photo of own ext wishlist" on public.pp_ext_wishlist
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create or replace function public.pp_url_norm(t text) returns text
language sql immutable as $$ select lower(regexp_replace(regexp_replace(coalesce(t, ''), '[?#].*$', ''), '/+$', '')) $$;

-- Find page: one call fills both lists for this link (same link with or without ?query / trailing slash)
create or replace function public.pp_fill_ext_photo(p_url text, p_image text)
returns integer language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); u text := public.pp_url_norm(p_url); img text := left(coalesce(p_image, ''), 500); n integer := 0; k integer;
begin
  if uid is null or u !~ '^https://' or img !~ '^https://' then return 0; end if;
  if img ~* '(media-amazon|ssl-images-amazon|images-amazon)\.' then return 0; end if;
  update public.pp_ext_wishlist set image = img
   where user_id = uid and coalesce(image, '') = '' and public.pp_url_norm(url) = u;
  get diagnostics k = row_count; n := n + k;
  update public.pp_deal_alerts set product_image = img
   where user_id = uid and coalesce(product_image, '') = '' and public.pp_url_norm(ext_url) = u;
  get diagnostics k = row_count; n := n + k;
  return n;
end $$;
revoke all on function public.pp_fill_ext_photo(text, text) from public, anon;
grant execute on function public.pp_fill_ext_photo(text, text) to authenticated;
