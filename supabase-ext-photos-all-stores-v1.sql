-- PricePulse 4 Dec 2026 · Product page photos from ALL stores (was: only the first store's photos).
-- Same function as in supabase-ext-details-v260.sql (that file has this change too). Run once in Supabase SQL Editor.

create or replace function public.pp_ext_details_public(p_product_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  r record; k text; v jsonb; src text;
  v_fields jsonb := '{}'::jsonb;       -- field -> {"v": value, "s": [stores]}
  v_bad text[] := '{}';                -- fields where stores disagree
  v_specs jsonb := '{}'::jsonb;
  v_badspec text[] := '{}';
  v_cat jsonb := '[]'::jsonb;
  v_stores text[] := '{}';
  v_admin text[] := '{}';
  v_n integer := 0;
  v_img jsonb := '[]'::jsonb;
begin
  if p_product_id is null or length(p_product_id) > 120 then return jsonb_build_object('ok', false); end if;
  for r in
    select distinct d.*
      from public.pp_product_store_listings l
      join public.pp_ext_product_details d on d.store = l.store_slug
       and (public.pp_ext_url_has(l.direct_url, d.product_key) or public.pp_ext_url_has(l.affiliate_url, d.product_key))
     where l.product_id = p_product_id and l.active and l.match_status = 'match'
     order by d.store, d.product_key
  loop
    v_n := v_n + 1;
    if not (r.store = any(v_stores)) then v_stores := v_stores || r.store; end if;
    for k, v in select * from jsonb_each(r.fields) loop
      src := r.sources ->> k;
      if src = 'admin' then
        v_fields := v_fields || jsonb_build_object(k, jsonb_build_object('v', v, 's', jsonb_build_array('PricePulse')));
        v_admin := v_admin || k;
      elsif k = any(v_admin) then null;
      elsif v_fields ? k then
        if (v_fields -> k -> 'v') <> v then v_bad := v_bad || k;
        elsif not ((v_fields -> k -> 's') ? r.store) then
          v_fields := jsonb_set(v_fields, array[k,'s'], (v_fields -> k -> 's') || to_jsonb(r.store));
        end if;
      else
        v_fields := v_fields || jsonb_build_object(k, jsonb_build_object('v', v, 's', jsonb_build_array(r.store)));
      end if;
    end loop;
    for k, v in select * from jsonb_each(r.specs) loop
      if k = any(v_badspec) then null;
      elsif v_specs ? k then
        if (v_specs -> k -> 'v') <> v then v_badspec := v_badspec || k; v_specs := v_specs - k;
        elsif not ((v_specs -> k -> 's') ? r.store) then
          v_specs := jsonb_set(v_specs, array[k,'s'], (v_specs -> k -> 's') || to_jsonb(r.store));
        end if;
      elsif (select count(*) from jsonb_object_keys(v_specs)) < 120 then
        v_specs := v_specs || jsonb_build_object(k, jsonb_build_object('v', v, 's', jsonb_build_array(r.store)));
      end if;
    end loop;
    if jsonb_array_length(v_cat) = 0 and jsonb_array_length(r.category) > 0 then v_cat := r.category; end if;
    -- 4 Dec 2026: photos of ALL stores together (was: only the first store's), each link once, max 24; the site keeps the best 4
    for src in select e.value #>> '{}' from jsonb_array_elements(coalesce(r.images,'[]'::jsonb)) e loop
      if src is not null and jsonb_array_length(v_img) < 24 and not (v_img ? src) then v_img := v_img || to_jsonb(src); end if;
    end loop;
  end loop;
  -- disagreeing fields: dropped (an Admin-approved value was already protected above)
  for k in select unnest(v_bad) loop
    if not (k = any(v_admin)) then v_fields := v_fields - k; end if;
  end loop;
  if v_n = 0 then return jsonb_build_object('ok', true, 'fields', '{}'::jsonb, 'specs', '{}'::jsonb, 'category', '[]'::jsonb, 'stores', '[]'::jsonb); end if;
  return jsonb_build_object('ok', true, 'fields', v_fields, 'specs', v_specs, 'category', v_cat, 'stores', to_jsonb(v_stores), 'images', v_img);
end;
$$;

grant execute on function public.pp_ext_details_public(text) to anon, authenticated, service_role;
