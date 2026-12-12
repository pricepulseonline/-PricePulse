-- PricePulse 4 Dec 2026 · Product photos on our own storage + photo quality check (Edge Function "image-mirror")
-- The function is started by triggers the moment a photo is saved or changed (Admin, extension, API - any source). No timer.
-- Run once in Supabase SQL Editor. Safe to run again.

-- 1) the public bucket (same one Admin uploads use)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pp-product-images', 'pp-product-images', true, 5242880, array['image/png','image/jpeg','image/webp','image/svg+xml'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "pp_product_images_public_read" on storage.objects;
create policy "pp_product_images_public_read" on storage.objects for select to anon, authenticated using (bucket_id = 'pp-product-images');

-- 2) original photo URL -> our copy + verdict (ok / dup = shown; small / banner = not shown in the gallery; fail = tried again next time)
create table if not exists public.pp_image_mirror (
  src_url      text primary key,
  stored_url   text not null default '',
  verdict      text not null default 'ok',
  width        integer,
  height       integer,
  bytes        integer,
  content_hash text,
  created_at   timestamptz not null default now()
);
alter table public.pp_image_mirror enable row level security;
revoke all on public.pp_image_mirror from anon, authenticated;
grant all on public.pp_image_mirror to service_role;
grant select on public.pp_catalog_products to service_role; /* the Edge Function reads the product photos */
do $$ declare f regprocedure; begin for f in select oid::regprocedure from pg_proc where proname = 'pp_ext_details_public' loop execute 'grant execute on function ' || f || ' to service_role'; end loop; end $$; /* ...and the store photos */

-- 3) what the site reads (one small JSON, no 1000-row limit):  {"m": {original: our copy}, "x": [photos not to show]}
create or replace function public.pp_image_mirror_map() returns jsonb
language sql stable security definer set search_path = public as $fn$
  select jsonb_build_object(
    'm', coalesce((select jsonb_object_agg(src_url, stored_url) from public.pp_image_mirror where verdict in ('ok','dup') and stored_url <> ''), '{}'::jsonb),
    'x', coalesce((select jsonb_agg(src_url) from public.pp_image_mirror where verdict in ('small','banner')), '[]'::jsonb));
$fn$;
revoke all on function public.pp_image_mirror_map() from public;
grant execute on function public.pp_image_mirror_map() to anon, authenticated;

-- 4) triggers: a product photo saved/changed, or new store photos read by the extension -> copy + check them now
create or replace function public.pp_image_mirror_kick() returns trigger
language plpgsql security definer set search_path = public as $fn$
declare v_body jsonb;
begin
  if tg_table_name = 'pp_catalog_products' then
    if tg_op = 'INSERT'
       or new.image_url is distinct from old.image_url
       or new.live_image_url is distinct from old.live_image_url
       or (new.metadata -> 'site_images') is distinct from (old.metadata -> 'site_images') then
      v_body := jsonb_build_object('product_id', new.product_id);
    end if;
  elsif jsonb_typeof(new.images) = 'array' and jsonb_array_length(new.images) > 0
        and (tg_op = 'INSERT' or new.images is distinct from old.images) then
    v_body := jsonb_build_object('urls', new.images);
  end if;
  if v_body is not null then
    begin
      perform net.http_post(url := 'https://akdrydxbvdtadmcphhxj.supabase.co/functions/v1/image-mirror',
        headers := '{"Content-Type":"application/json"}'::jsonb, body := v_body, timeout_milliseconds := 5000);
    exception when others then null; /* never block saving */
    end;
  end if;
  return new;
end $fn$;

drop trigger if exists pp_image_mirror_kick on public.pp_catalog_products;
create trigger pp_image_mirror_kick after insert or update of image_url, live_image_url, metadata on public.pp_catalog_products
  for each row execute function public.pp_image_mirror_kick();

drop trigger if exists pp_image_mirror_kick on public.pp_ext_product_details;
create trigger pp_image_mirror_kick after insert or update of images on public.pp_ext_product_details
  for each row execute function public.pp_image_mirror_kick();

-- Check after the first fill:
--   select verdict, count(*), pg_size_pretty(sum(bytes)::bigint) from public.pp_image_mirror group by 1;
