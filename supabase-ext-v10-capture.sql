-- PricePulse SQL v10 - run ONCE in Supabase > SQL Editor. Safe to run again.
-- Extension (Admin mode) can now write what it reads on a store page into an UNVERIFIED listing
-- (captured title, image, price seen). Nothing is confirmed or published by this: the listing stays
-- "unverified" until you press Confirm in Admin > Extension: price checks > To confirm.

create or replace function public.pp_ext_listing_capture(
  p_key text, p_store text, p_code text, p_url text, p_title text, p_image text,
  p_price numeric, p_mrp numeric, p_in_stock boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare v_uid uuid; v_n int;
begin
  v_uid := public.pp_ext_admin_user(p_key);
  if v_uid is null then return jsonb_build_object('status','denied'); end if;
  if p_store is null or p_store !~ '^[a-z0-9-]{2,40}$' or p_code is null or p_code !~ '^[A-Za-z0-9_-]{3,120}$' then
    return jsonb_build_object('status','bad');
  end if;
  if p_url is null or length(p_url) > 600 or not public.pp_ext_store_url_ok(p_store, p_url)
     or not public.pp_ext_url_has(p_url, p_code) then
    return jsonb_build_object('status','bad');
  end if;
  update public.pp_product_store_listings l set
    captured_title = left(p_title, 300),
    captured_image_url = case when p_image ~ '^https://' and length(p_image) <= 600 then p_image else l.captured_image_url end,
    last_capture = jsonb_build_object('title', left(p_title, 300), 'price', p_price, 'mrp', p_mrp,
                                      'in_stock', coalesce(p_in_stock, true), 'by', 'extension'),
    last_captured_at = now(), updated_by = v_uid, updated_at = now()
  where l.store_slug = p_store and l.active and l.match_status <> 'match'
    and (public.pp_ext_url_has(l.direct_url, p_code) or public.pp_ext_url_has(l.affiliate_url, p_code));
  get diagnostics v_n = row_count;
  return jsonb_build_object('status', case when v_n > 0 then 'captured' else 'none' end, 'n', v_n);
end;
$$;
revoke all on function public.pp_ext_listing_capture(text,text,text,text,text,text,numeric,numeric,boolean) from public;
grant execute on function public.pp_ext_listing_capture(text,text,text,text,text,text,numeric,numeric,boolean) to anon, authenticated;
