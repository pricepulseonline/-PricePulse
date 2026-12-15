-- PricePulse Pro GIFT offers + Master switch removed (15 Dec 2026). Run in Supabase SQL Editor AFTER supabase-emails-v1.sql,
-- then run supabase-autopay-v1.sql once more (its pp_get_my_plan / test tools read the gift tables). Safe to run again.
--
-- GIFT (owner, 14-15 Dec 2026): Admin > PricePulse Pro > Gift Pro offers. A named gift ("Diwali gift", "Holi gift") of N days for
--   everyone / only Free accounts / only paid Pro members / one account / the Admin list, open to claim till a date.
--   A paid member (has a member number) gets his own popup, welcome card and mail: "+N days", old date -> new date. The shopper sees a popup with the gift's name and
--   presses Claim: not Pro = Pro (PRO GUEST) for N days; Pro already (paid or free) = N days added after the current end.
--   A welcome popup + a mail with the gift's name go out at once. Pro ends by itself after the days (no Admin step).
--   Once per gift per account. A gift never uses up the AutoPay free month (trial_at is not touched).
-- MASTER switch (Activate All / Deactivate All / Individual) is GONE: a gift does that job with a popup, a mail and an end date.

-- ---------------------------------------------------------------------------------------------------------------
-- 1) Pro = the person's own membership row (no Master switch). ONE rule; the 2 old names call it.
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.pp_plan_pro_active(p_uid uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select coalesce((select m.status = 'active' and (m.expires_at is null or m.expires_at > now())
                     from public.pp_pro_memberships m where m.user_id = p_uid), false);
$$;
revoke all on function public.pp_plan_pro_active(uuid) from public, anon, authenticated;
create or replace function public.pp_pro_effective_active_for_user(target_user uuid)
returns boolean language sql security definer stable set search_path = public as $$ select public.pp_plan_pro_active(target_user); $$;
revoke all on function public.pp_pro_effective_active_for_user(uuid) from public, anon, authenticated;
create or replace function public.pp_is_pro_effectively_active(target_user uuid)
returns boolean language sql security definer stable set search_path = public as $$ select public.pp_plan_pro_active(target_user); $$;
revoke all on function public.pp_is_pro_effectively_active(uuid) from public, anon, authenticated;

drop function if exists public.pp_get_pro_master_control();
drop function if exists public.pp_admin_get_pro_master_control();
drop function if exists public.pp_admin_set_pro_master_control(boolean);
drop function if exists public.pp_admin_set_pro_master_mode(text);
drop table if exists public.pp_pro_master_control;
-- "Give free month now" (one account, no card): a gift to one account does it now
drop function if exists public.pp_admin_give_trial(uuid, integer);

-- ---------------------------------------------------------------------------------------------------------------
-- 2) gifts
-- ---------------------------------------------------------------------------------------------------------------
create table if not exists public.pp_pro_gifts (
  id          bigint generated always as identity primary key,
  name        text not null check (length(trim(name)) between 2 and 40),   -- shown in the popup and the mail: "Diwali gift"
  days        integer not null check (days between 1 and 365),
  audience    text not null,                                                -- all / free / pro / one / list (check below)
  user_id     uuid references auth.users(id) on delete cascade,             -- audience 'one'
  claim_until timestamptz not null,                                         -- after this the popup is gone
  active      boolean not null default true,                                -- false = ended early by Admin
  created_by  uuid,
  created_at  timestamptz not null default now(),
  ended_at    timestamptz
);
-- who gets it: all = everyone | free = accounts with no Pro now | pro = paid Pro members (Pro on + member number) |
--               one = one account | list = the Admin free month list (pp_trial_list)
alter table public.pp_pro_gifts drop constraint if exists pp_pro_gifts_audience_check;
alter table public.pp_pro_gifts add constraint pp_pro_gifts_audience_check check (audience in ('all','free','pro','one','list'));
alter table public.pp_pro_gifts enable row level security;   -- no policies: only the functions below touch it
create table if not exists public.pp_pro_gift_claims (
  gift_id    bigint not null references public.pp_pro_gifts(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  claimed_at timestamptz not null default now(),
  pro_until  timestamptz,
  primary key (gift_id, user_id)
);
alter table public.pp_pro_gift_claims enable row level security;

-- the gift this account can claim now (the newest one), or nothing
create or replace function public.pp_gift_open_for(p_uid uuid)
returns setof public.pp_pro_gifts language sql security definer stable set search_path = public as $$
  select g.* from public.pp_pro_gifts g
   where p_uid is not null and g.active and g.claim_until > now()
     and (g.audience = 'all' or (g.audience = 'one' and g.user_id = p_uid)
          or (g.audience = 'free' and not public.pp_plan_pro_active(p_uid))
          or (g.audience = 'pro' and public.pp_plan_pro_active(p_uid)
              and exists (select 1 from public.pp_pro_memberships m where m.user_id = p_uid and m.member_no is not null))
          or (g.audience = 'list' and exists (select 1 from public.pp_trial_list l where l.user_id = p_uid)))
     and not exists (select 1 from public.pp_pro_gift_claims c where c.gift_id = g.id and c.user_id = p_uid)
     -- Pro with no end date (set by hand): days cannot be added, so no popup
     and not exists (select 1 from public.pp_pro_memberships m where m.user_id = p_uid and m.status = 'active' and m.expires_at is null)
   order by g.created_at desc limit 1;
$$;
revoke all on function public.pp_gift_open_for(uuid) from public, anon, authenticated;

-- site: {id, name, days, claim_until, pro, member, until} or null
--   pro = Pro is on now (the days are added) | member = a paid member (own popup) | until = Pro runs till (old date -> new date)
create or replace function public.pp_my_gift()
returns jsonb language sql security definer stable set search_path = public as $$
  select (select jsonb_build_object('id', g.id, 'name', g.name, 'days', g.days, 'claim_until', g.claim_until,
                                     'pro', public.pp_plan_pro_active(auth.uid()),
                                     'member', public.pp_plan_pro_active(auth.uid()) and exists (select 1 from public.pp_pro_memberships m where m.user_id = auth.uid() and m.member_no is not null),
                                     'until', (select m.expires_at from public.pp_pro_memberships m where m.user_id = auth.uid() and m.status = 'active' and m.expires_at > now()))
            from public.pp_gift_open_for(auth.uid()) g);
$$;
revoke all on function public.pp_my_gift() from public, anon;
grant execute on function public.pp_my_gift() to authenticated;

-- site: claim it. Not Pro = Pro (PRO GUEST) for the days; Pro = the days added after the current end. Mail at once.
create or replace function public.pp_claim_gift(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  g public.pp_pro_gifts;
  mem public.pp_pro_memberships;
  v_on boolean;
  v_from timestamptz;
begin
  if uid is null then return jsonb_build_object('ok', false, 'why', 'signin'); end if;
  perform pg_advisory_xact_lock(hashtext('pp_gift:' || uid::text));
  select * into g from public.pp_gift_open_for(uid);
  if g.id is null or g.id <> p_id then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  insert into public.pp_pro_memberships(user_id, status, claimed_at, updated_at)
  values (uid, 'pending', now(), now()) on conflict (user_id) do nothing;
  select * into mem from public.pp_pro_memberships where user_id = uid for update;
  v_on := mem.status = 'active' and (mem.expires_at is null or mem.expires_at > now());
  if v_on then
    v_from := mem.expires_at;
    -- Pro with no end date stays as it is; a gift guest's next gift takes over the name shown
    update public.pp_pro_memberships
       set expires_at = expires_at + make_interval(days => g.days),
           activation_ref = case when activation_ref like 'gift:%' then 'gift:' || g.id else activation_ref end, updated_at = now()
     where user_id = uid returning * into mem;
  else
    -- a past paying member keeps their member pass; anyone else is a PRO GUEST (like the free month, no member number)
    update public.pp_pro_memberships
       set status = 'active', activated_at = coalesce(activated_at, now()), expires_at = now() + make_interval(days => g.days),
           activation_source = case when member_no is null then 'trial' else 'plan-offer' end,
           activation_ref = 'gift:' || g.id, updated_at = now()
     where user_id = uid returning * into mem;
  end if;
  insert into public.pp_pro_gift_claims(gift_id, user_id, pro_until) values (g.id, uid, mem.expires_at);
  perform public.pp_plan_fit_alerts(uid);
  perform public.pp_email_gift(uid, g.name, g.days, mem.expires_at, v_on, g.id, v_from);
  return jsonb_build_object('ok', true, 'id', g.id, 'name', g.name, 'days', g.days, 'until', mem.expires_at, 'was_pro', v_on,
    'from', v_from, 'member', v_on and mem.member_no is not null);
end;
$$;
revoke all on function public.pp_claim_gift(bigint) from public, anon;
grant execute on function public.pp_claim_gift(bigint) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 3) Admin
-- ---------------------------------------------------------------------------------------------------------------
-- one account: by email, or by p_uid (Admin > Test tools "Send a test gift")
drop function if exists public.pp_admin_gift_create(text, integer, text, text, integer);
create or replace function public.pp_admin_gift_create(p_name text, p_days integer, p_audience text, p_email text default null, p_claim_days integer default 7, p_uid uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := p_uid; v_id bigint;
begin
  if not public.pp_is_price_admin() then raise exception 'PricePulse admin access required'; end if;
  if length(trim(coalesce(p_name, ''))) not between 2 and 40 then raise exception 'Name: 2 to 40 letters'; end if;
  if coalesce(p_days, 0) not between 1 and 365 then raise exception 'Days: 1 to 365'; end if;
  if coalesce(p_claim_days, 0) not between 1 and 90 then raise exception 'Open to claim: 1 to 90 days'; end if;
  if p_audience not in ('all', 'free', 'pro', 'one', 'list') then raise exception 'unknown audience'; end if;
  if p_audience = 'one' and v_uid is null then
    select id into v_uid from auth.users where lower(email) = lower(trim(coalesce(p_email, ''))) limit 1;
    if v_uid is null then raise exception 'No account with this email'; end if;
  end if;
  if p_audience <> 'one' then v_uid := null; end if;
  insert into public.pp_pro_gifts(name, days, audience, user_id, claim_until, created_by)
  values (trim(p_name), p_days, p_audience, v_uid, now() + make_interval(days => p_claim_days), auth.uid())
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;
revoke all on function public.pp_admin_gift_create(text, integer, text, text, integer, uuid) from public, anon;
grant execute on function public.pp_admin_gift_create(text, integer, text, text, integer, uuid) to authenticated;

create or replace function public.pp_admin_gift_list(p_limit integer default 30)
returns table(id bigint, name text, days integer, audience text, email text, claim_until timestamptz, active boolean, created_at timestamptz, claims bigint)
language plpgsql security definer stable set search_path = public as $$
begin
  if not public.pp_is_price_admin() then raise exception 'PricePulse admin access required'; end if;
  return query select g.id, g.name, g.days, g.audience, u.email::text, g.claim_until, g.active and g.claim_until > now(), g.created_at,
      (select count(*) from public.pp_pro_gift_claims c where c.gift_id = g.id)
    from public.pp_pro_gifts g left join auth.users u on u.id = g.user_id
   order by g.created_at desc limit greatest(1, least(coalesce(p_limit, 30), 200));
end;
$$;
revoke all on function public.pp_admin_gift_list(integer) from public, anon;
grant execute on function public.pp_admin_gift_list(integer) to authenticated;

-- end a gift early: the popup is gone at once; Pro already claimed keeps its days
create or replace function public.pp_admin_gift_end(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.pp_is_price_admin() then raise exception 'PricePulse admin access required'; end if;
  update public.pp_pro_gifts set active = false, ended_at = now() where id = p_id and active;
  return jsonb_build_object('ok', true, 'ended', found);
end;
$$;
revoke all on function public.pp_admin_gift_end(bigint) from public, anon;
grant execute on function public.pp_admin_gift_end(bigint) to authenticated;
