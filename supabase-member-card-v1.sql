-- PricePulse member card (12 Dec 2026): member number + member since + founding member, for the "My membership" page.
-- Safe to run again. Changes no plan, price or payment.
-- member_no = fixed number given once, in the order people first PAID for Pro (PP · 0001, 0002 ...). It never changes later.
-- 12 Dec 2026 (owner): the free month gets NO number (card shows "PRO GUEST"); the number comes with the first payment.
-- Founding member = member_no up to "founding_limit" in the "membership" setting (1000 when not set).

alter table public.pp_pro_memberships add column if not exists member_no integer;
create unique index if not exists pp_pro_memberships_member_no_key on public.pp_pro_memberships(member_no) where member_no is not null;
create sequence if not exists public.pp_member_no_seq;

-- give a number the first time a membership is active and NOT the free month
create or replace function public.pp_member_no_assign() returns trigger language plpgsql as $$
begin
  if new.member_no is null and new.activated_at is not null and new.status = 'active'
     and coalesce(new.activation_source, '') <> 'trial' then
    new.member_no := nextval('public.pp_member_no_seq');
  end if;
  return new;
end $$;
drop trigger if exists pp_member_no_assign on public.pp_pro_memberships;
create trigger pp_member_no_assign before insert or update on public.pp_pro_memberships
  for each row execute function public.pp_member_no_assign();

-- free month accounts that got a number earlier: take it back (the number comes with the first payment)
update public.pp_pro_memberships set member_no = null where member_no is not null and activation_source = 'trial';

-- people who are already members: number them in the order they joined
do $$
declare r record;
begin
  for r in select user_id from public.pp_pro_memberships where member_no is null and activated_at is not null and status = 'active' and coalesce(activation_source, '') <> 'trial' order by activated_at, user_id loop
    update public.pp_pro_memberships set member_no = nextval('public.pp_member_no_seq') where user_id = r.user_id and member_no is null;
  end loop;
end $$;

-- the signed-in member's own card
create or replace function public.pp_get_my_member_card()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((
    select jsonb_build_object('ok', true, 'no', m.member_no, 'since', m.activated_at,
      'founding', m.member_no <= coalesce((select nullif(s.value->>'founding_limit','')::int from public.pp_site_settings s where s.key = 'membership'), 1000))
    from public.pp_pro_memberships m where m.user_id = auth.uid() and m.member_no is not null
  ), jsonb_build_object('ok', false));
$$;
revoke all on function public.pp_get_my_member_card() from public, anon;
grant execute on function public.pp_get_my_member_card() to authenticated;
