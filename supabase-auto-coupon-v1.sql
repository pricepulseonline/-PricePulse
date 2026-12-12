-- PricePulse P1 AUTO COUPON (7 Dec 2026) - run once in Supabase SQL editor.
-- Extension 2.2.6 tries this store's PricePulse coupons in the store's own coupon box at checkout (only after the shopper
-- clicks "Try N coupons"). Most stores work with the extension's generic finder; these optional columns are for a store
-- whose box / Apply button / total / Remove button the finder misses. Admin > Extension: stores > "Auto coupon".

alter table public.pp_ext_store_rules
  add column if not exists coupon_on boolean not null default true,  -- false = never offer auto coupon on this store
  add column if not exists coupon_input text,                         -- CSS selector of the coupon code box
  add column if not exists coupon_apply text,                         -- CSS selector of its Apply button
  add column if not exists coupon_total text,                         -- CSS selector of the order total amount
  add column if not exists coupon_remove text;                        -- CSS selector of "Remove" for an applied coupon

-- Public list for the extension: only stores with auto coupon OFF or with at least one selector set.
create or replace function public.pp_ext_coupon_config()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'slug', r.store_slug, 'on', r.coupon_on,
           'input', r.coupon_input, 'apply', r.coupon_apply, 'total', r.coupon_total, 'remove', r.coupon_remove)
         order by r.store_slug), '[]'::jsonb)
  from public.pp_ext_store_rules r
  where r.coupon_on = false
     or coalesce(r.coupon_input, r.coupon_apply, r.coupon_total, r.coupon_remove) is not null;
$$;

revoke all on function public.pp_ext_coupon_config() from public;
grant execute on function public.pp_ext_coupon_config() to anon, authenticated;
