-- PricePulse AI master switch + spend breakdown (16 Nov 2026) - run ONCE in Supabase > SQL Editor. Safe to run again.
-- Adds "by_kind" to the Admin summary: calls and rupees per use (visitors, bot, admin test, fill, offer, caption, reel, photo).
create or replace function public.pp_ai_admin_summary()
returns jsonb language plpgsql security definer set search_path = public as $$
declare m timestamptz := date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
        d timestamptz := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
begin
  if not public.pp_ext_is_admin() then return jsonb_build_object('ok', false, 'error', 'not admin'); end if;
  return jsonb_build_object('ok', true,
    'settings', (select to_jsonb(s) from public.pp_ai_settings s where id = 1),
    'month', (select jsonb_build_object('links', count(*), 'ok', count(*) filter (where ok), 'searches', coalesce(sum(searches),0), 'rs', round(coalesce(sum(cost_inr),0),2), 'priced_rows', coalesce(sum(priced),0), 'rows', coalesce(sum(rows),0)) from public.pp_ai_usage where created_at >= m),
    'today', (select jsonb_build_object('links', count(*), 'rs', round(coalesce(sum(cost_inr),0),2)) from public.pp_ai_usage where created_at >= d),
    'by_kind', coalesce((select jsonb_agg(x order by x.all_rs desc) from (
        select coalesce(kind,'compare') as kind,
               count(*) as all_n,
               round(coalesce(sum(cost_inr),0),2) as all_rs,
               round(coalesce(sum(cost_inr) filter (where created_at >= m),0),2) as month_rs,
               round(coalesce(sum(cost_inr) filter (where created_at >= d),0),2) as today_rs
        from public.pp_ai_usage group by 1) x), '[]'::jsonb),
    'cache', (select count(*) from public.pp_ai_link_cache),
    'last', coalesce((select jsonb_agg(x) from (select id, created_at, kind, model, url, rows, priced, searches, cost_inr, ok, note from public.pp_ai_usage order by id desc limit 25) x), '[]'::jsonb));
end $$;
revoke all on function public.pp_ai_admin_summary() from public, anon;
grant execute on function public.pp_ai_admin_summary() to authenticated;
