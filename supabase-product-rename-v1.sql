-- PricePulse: Product ID rename (17 Nov 2026) - run ONCE in Supabase > SQL Editor. Safe to run again.
-- Admin > Edit Product ab Product ID badalne deta hai. Ye function ek hi transaction me
-- har pp_ table ke product_id / product_key column me purana id naye id se badal deta hai.
-- p_apply = false (default) -> DRY RUN: sirf batata hai kahan kitni rows badlengi, kuch nahi badalta.
-- p_apply = true -> asli badlav. Koi bhi error aaye to poora badlav wapas (rollback).
create or replace function public.pp_admin_rename_product(p_old text, p_new text, p_apply boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r record;
  v jsonb;
  n bigint;
  report jsonb := '[]'::jsonb;
  total bigint := 0;
begin
  if not public.pp_ext_is_admin() then return jsonb_build_object('ok', false, 'error', 'not admin'); end if;
  p_old := lower(trim(coalesce(p_old, '')));
  p_new := lower(trim(coalesce(p_new, '')));
  if p_new !~ '^[a-z0-9-]+$' then return jsonb_build_object('ok', false, 'error', 'New ID can only have a-z, 0-9 and "-".'); end if;
  if p_old = p_new then return jsonb_build_object('ok', false, 'error', 'New ID is the same as the old one.'); end if;
  if not exists (select 1 from public.pp_catalog_products where product_id = p_old) then
    return jsonb_build_object('ok', false, 'error', 'Old product ID not found in catalog.');
  end if;
  if exists (select 1 from public.pp_catalog_products where product_id = p_new) then
    return jsonb_build_object('ok', false, 'error', 'New ID is already used by another product.');
  end if;

  -- naye id ke naam se kahin purani rows na hon (warna do products mix ho jayenge)
  for r in
    select c.table_name, c.column_name
    from information_schema.columns c
    join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
    where c.table_schema = 'public' and c.table_name like 'pp\_%' and c.column_name in ('product_id', 'product_key')
      and c.data_type in ('text', 'character varying') and c.table_name <> 'pp_catalog_products'
  loop
    execute format('select count(*) from public.%I where %I = $1', r.table_name, r.column_name) into n using p_new;
    if n > 0 then
      return jsonb_build_object('ok', false, 'error', format('New ID already has %s row(s) in %s.%s. Choose another ID.', n, r.table_name, r.column_name));
    end if;
  end loop;

  -- 1) catalog: naya row copy (purani row ke saath FK chalte rehne ke liye), identity_key unique ho to takraav se bachne ke liye pehle purana thoda badlo
  select to_jsonb(c) into v from public.pp_catalog_products c where c.product_id = p_old;
  if p_apply then
    update public.pp_catalog_products set identity_key = identity_key || ' ~renaming' where product_id = p_old;
    insert into public.pp_catalog_products
      select (jsonb_populate_record(null::public.pp_catalog_products, v || jsonb_build_object('product_id', p_new, 'updated_at', now()))).*;
  end if;
  report := report || jsonb_build_array(jsonb_build_object('table', 'pp_catalog_products', 'column', 'product_id', 'rows', 1));
  total := total + 1;

  -- 2) baaki saari tables
  for r in
    select c.table_name, c.column_name
    from information_schema.columns c
    join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
    where c.table_schema = 'public' and c.table_name like 'pp\_%' and c.column_name in ('product_id', 'product_key')
      and c.data_type in ('text', 'character varying') and c.table_name <> 'pp_catalog_products'
    order by c.table_name, c.column_name
  loop
    execute format('select count(*) from public.%I where %I = $1', r.table_name, r.column_name) into n using p_old;
    if n > 0 then
      if p_apply then
        execute format('update public.%I set %I = $1 where %I = $2', r.table_name, r.column_name, r.column_name) using p_new, p_old;
      end if;
      report := report || jsonb_build_array(jsonb_build_object('table', r.table_name, 'column', r.column_name, 'rows', n));
      total := total + n;
    end if;
  end loop;

  -- 3) purani catalog row hatao (ab uske children naye id par hain)
  if p_apply then
    delete from public.pp_catalog_products where product_id = p_old;
  end if;

  return jsonb_build_object('ok', true, 'applied', p_apply, 'old', p_old, 'new', p_new, 'total_rows', total, 'tables', report);
end $$;
revoke all on function public.pp_admin_rename_product(text, text, boolean) from public, anon;
grant execute on function public.pp_admin_rename_product(text, text, boolean) to authenticated;
