-- PricePulse Pro payments with Cashfree (12 Dec 2026). Run in Supabase SQL Editor AFTER supabase-plans-v3.sql,
-- supabase-emails-v1.sql and supabase-trial-admin-v1.sql. Safe to run again.
--
-- How a payment works (nothing here can be called by a shopper to "make" a payment):
--   1) site -> Edge Function pp-pay {action:"create", offer}: the function reads the PRICE from the plan data "membership"
--      (never from the browser), saves the order here (status 'created') and asks Cashfree for a payment session.
--   2) shopper pays in the Cashfree window.
--   3) Cashfree webhook -> pp-pay/webhook (signature checked) and/or the site asks pp-pay {action:"status"}:
--      the function asks Cashfree for the order again, checks amount + currency, then calls pp_pay_mark_paid.
--   4) pp_pay_mark_paid locks the order row: Pro is added ONCE (a 2nd call does nothing), receipt mail queued.
--
-- Setting "payments" (public, Admin > PricePulse Pro > Payments):  {"on": false, "env": "sandbox"}
--   on   false = checkout shows "launching soon" (admins can still test)      env  "sandbox" (test money) / "production"

insert into public.pp_site_settings(key, value, is_public, updated_at)
values ('payments', '{"on": false, "env": "sandbox"}'::jsonb, true, now())
on conflict (key) do nothing;

create table if not exists public.pp_pay_orders (
  order_id     text primary key,                 -- our id, also used at Cashfree (PPP-...)
  user_id      uuid not null references auth.users(id) on delete cascade,
  offer        text not null,                    -- pro_3m / pro_12m (plan data "membership".offers)
  amount       numeric(10,2) not null,           -- from the plan data at the time of the order
  months       integer not null,
  env          text not null,                    -- sandbox / production
  status       text not null default 'created' check (status in ('created','paid','failed','expired')),
  cf_order_id  text,
  cf_payment_id text,
  paid_at      timestamptz,
  applied      boolean not null default false,   -- Pro added for this order (once)
  info         jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists pp_pay_orders_user_idx on public.pp_pay_orders(user_id, created_at desc);
alter table public.pp_pay_orders enable row level security;   -- no policies: only the functions below and the Edge Function (service role) touch it

-- the shopper's own order (site polls it after the Cashfree window closes)
create or replace function public.pp_my_pay_order(p_order text)
returns jsonb language sql security definer stable set search_path = public as $$
  select coalesce((select jsonb_build_object('ok', true, 'status', o.status, 'applied', o.applied, 'offer', o.offer, 'amount', o.amount)
                     from public.pp_pay_orders o where o.order_id = p_order and o.user_id = auth.uid()),
                  jsonb_build_object('ok', false));
$$;
revoke all on function public.pp_my_pay_order(text) from public, anon;
grant execute on function public.pp_my_pay_order(text) to authenticated;

-- mark an order paid and add Pro ONCE. Only the Edge Function (service role) may call it, after Cashfree confirmed it.
create or replace function public.pp_pay_mark_paid(p_order text, p_cf_payment_id text default null, p_info jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  o public.pp_pay_orders;
  mem public.pp_pro_memberships;
begin
  select * into o from public.pp_pay_orders where order_id = p_order for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'no order'); end if;
  if o.applied then return jsonb_build_object('ok', true, 'already', true); end if;
  mem := public.pp_apply_plan_offer(o.user_id, o.offer, o.order_id);
  update public.pp_pay_orders
     set status = 'paid', applied = true, paid_at = now(), cf_payment_id = coalesce(p_cf_payment_id, cf_payment_id),
         info = info || coalesce(p_info, '{}'::jsonb), updated_at = now()
   where order_id = o.order_id;
  perform public.pp_email_receipt(o.user_id, 'Pro · ' || o.months || ' months', o.amount, o.order_id, mem.expires_at);
  return jsonb_build_object('ok', true, 'expires_at', mem.expires_at);
end;
$$;
revoke all on function public.pp_pay_mark_paid(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.pp_pay_mark_paid(text, text, jsonb) to service_role;

-- Admin: last payments (Admin > PricePulse Pro > Payments)
create or replace function public.pp_admin_pay_orders(p_limit integer default 30)
returns table(order_id text, email text, offer text, amount numeric, env text, status text, applied boolean, created_at timestamptz, paid_at timestamptz)
language plpgsql security definer stable set search_path = public as $$
begin
  if not exists (select 1 from public.pp_price_admins where user_id = auth.uid()) then raise exception 'PricePulse admin access required'; end if;
  return query select o.order_id, u.email::text, o.offer, o.amount, o.env, o.status, o.applied, o.created_at, o.paid_at
    from public.pp_pay_orders o left join auth.users u on u.id = o.user_id
   order by o.created_at desc limit greatest(1, least(coalesce(p_limit, 30), 200));
end;
$$;
revoke all on function public.pp_admin_pay_orders(integer) from public, anon;
grant execute on function public.pp_admin_pay_orders(integer) to authenticated;

-- orders left open (window closed, never paid) become 'expired' after a day; runs with the hourly plan job
create or replace function public.pp_pay_expire_old()
returns integer language sql security definer set search_path = public as $$
  with x as (update public.pp_pay_orders set status = 'expired', updated_at = now()
              where status = 'created' and created_at < now() - interval '1 day' returning 1)
  select count(*)::integer from x;
$$;
revoke all on function public.pp_pay_expire_old() from public, anon, authenticated;

-- The Edge Function pp-pay runs as service_role. In this project service_role has no rights by default on these
-- (error "permission denied for table pp_site_settings"), so it gets exactly what it needs, nothing more:
grant select on public.pp_site_settings to service_role;
grant select on public.pp_price_admins to service_role;
grant select on public.profiles to service_role;
grant select, insert, update on public.pp_pay_orders to service_role;
grant execute on function public.pp_public_settings() to service_role;
grant execute on function public.pp_pay_expire_old() to service_role;
grant execute on function public.pp_pay_mark_paid(text, text, jsonb) to service_role;
