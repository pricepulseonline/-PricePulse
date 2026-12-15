-- PricePulse free month control + test tools (12 Dec 2026). Run in Supabase SQL Editor AFTER supabase-plans-v3.sql
-- and supabase-emails-v1.sql, BEFORE supabase-autopay-v1.sql. Safe to run again (then run supabase-autopay-v1.sql again too).
-- 14 Dec 2026: the free month comes with AutoPay. pp_trial_check, pp_get_my_plan, pp_admin_trial_status and pp_admin_test
-- live in supabase-autopay-v1.sql now; pp_start_trial (free month without a card, by itself) is gone.
--
--   Plan data "membership" gets 2 keys (Admin > PricePulse Pro > Free month):
--     trial_on   true / false        the free month is offered at all
--     trial_for  'all'               every account, once (and once per device)
--                'invited'           only accounts that joined with an invite (referral) code
--                'list'              only accounts the admin put on the free month list
--

-- 1) the 2 new keys (existing values are kept)
update public.pp_site_settings
   set value = jsonb_build_object('trial_on', true, 'trial_for', 'all') || value, updated_at = now()
 where key = 'membership';

-- 2) the free month list
create table if not exists public.pp_trial_list (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now(),
  added_by uuid
);
alter table public.pp_trial_list enable row level security;   -- no policies: only the functions below touch it

create or replace function public.pp_is_price_admin()
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.pp_price_admins where user_id = auth.uid());
$$;
revoke all on function public.pp_is_price_admin() from public, anon;
grant execute on function public.pp_is_price_admin() to authenticated;

-- 3) - 6) pp_trial_check, pp_get_my_plan, pp_admin_trial_status: supabase-autopay-v1.sql.

-- 7) Admin: the free month list (add / remove one account, read the list)
create or replace function public.pp_admin_trial_list_set(p_uid uuid, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.pp_is_price_admin() then raise exception 'PricePulse admin access required'; end if;
  if p_uid is null then raise exception 'user required'; end if;
  if p_on then insert into public.pp_trial_list(user_id, added_by) values (p_uid, auth.uid()) on conflict (user_id) do nothing;
  else delete from public.pp_trial_list where user_id = p_uid; end if;
  return public.pp_admin_trial_status(p_uid);
end;
$$;
revoke all on function public.pp_admin_trial_list_set(uuid, boolean) from public, anon;
grant execute on function public.pp_admin_trial_list_set(uuid, boolean) to authenticated;

create or replace function public.pp_admin_trial_list()
returns table(user_id uuid, email text, added_at timestamptz, used boolean)
language plpgsql security definer stable set search_path = public as $$
begin
  if not public.pp_is_price_admin() then raise exception 'PricePulse admin access required'; end if;
  return query select l.user_id, u.email::text, l.added_at,
    exists (select 1 from public.pp_pro_memberships m where m.user_id = l.user_id and (m.trial_at is not null or m.activated_at is not null))
    from public.pp_trial_list l join auth.users u on u.id = l.user_id order by l.added_at desc;
end;
$$;
revoke all on function public.pp_admin_trial_list() from public, anon;
grant execute on function public.pp_admin_trial_list() to authenticated;

-- 8) "Give free month now" is gone (15 Dec 2026): a gift to one account does it (supabase-gift-pro-v1.sql).

-- 9) Admin test tools (pp_admin_test): supabase-autopay-v1.sql.

-- 10) Admin: find an account by email (for the test tools)
create or replace function public.pp_admin_find_user(p_email text)
returns uuid language plpgsql security definer stable set search_path = public as $$
declare v uuid;
begin
  if not public.pp_is_price_admin() then raise exception 'PricePulse admin access required'; end if;
  select id into v from auth.users where lower(email) = lower(trim(p_email)) limit 1;
  return v;
end;
$$;
revoke all on function public.pp_admin_find_user(text) from public, anon;
grant execute on function public.pp_admin_find_user(text) to authenticated;

-- 11) The Master switch is gone (15 Dec 2026, supabase-gift-pro-v1.sql).
