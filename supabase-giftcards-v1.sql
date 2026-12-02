-- PricePulse Gift Cards V1 (20 Nov 2026) - run in Supabase SQL Editor. Safe to run again.
-- Money rule (user, 20 Nov): vendor discount  ->  first the payment gateway fee + GST comes out
--   ->  from what is left we keep our profit  ->  the rest is the shopper's discount.
-- Everything is set from Admin > Wallet & Rewards > Gift cards. Nothing is hidden on its own.
-- Vendor-proof: our brands (pp_gift_brands) are separate from vendor offers (pp_gift_offers).
--   A new vendor = new rows in pp_gift_offers for the same brand. The site and Admin do not change.
-- The vendor's buying discount never goes to the browser; the site only gets final prices.

-- ---------- tables ----------
create table if not exists public.pp_gift_vendors(
  code text primary key, name text not null, enabled boolean not null default true, note text, updated_at timestamptz not null default now());

create table if not exists public.pp_gift_brands(
  id text primary key,                      -- our own key (slug)
  name text not null,
  product_type text not null default 'Gift cards',
  redeem text not null default 'ONLINE',    -- ONLINE / OFFLINE / ONLINE_AND_OFFLINE
  expiry_months int,
  categories text[] not null default '{}',
  logo_url text, thumb_url text, how_to_use text, terms text,
  hidden boolean not null default false,    -- only Admin hides a brand
  pinned int not null default 0,            -- higher = shown first
  profit_override numeric,                  -- this brand's profit %, null = use festival/default
  preferred_vendor text,                    -- null = best active vendor
  updated_at timestamptz not null default now());

create table if not exists public.pp_gift_offers(
  vendor text not null references public.pp_gift_vendors(code) on update cascade,
  vendor_brand_id text not null,
  brand_id text not null references public.pp_gift_brands(id) on delete cascade,
  buy_disc numeric not null default 0,      -- vendor's discount % to us
  denom_type text not null default 'FIXED', -- FIXED / FLEXIBLE
  min_value numeric, max_value numeric,
  denoms int[] not null default '{}',
  status text not null default 'ACTIVE',
  raw jsonb,
  updated_at timestamptz not null default now(),
  primary key(vendor, vendor_brand_id));
create index if not exists pp_gift_offers_brand on public.pp_gift_offers(brand_id);
-- V4 (30 Nov): SDK and API are separate. buy_disc = Hubble "Client %" (to us, used only by own/API checkout and our margin);
-- user_disc = Hubble "User %" (what the shopper gets in partner checkout, the only % the site shows in SDK mode)
alter table public.pp_gift_offers add column if not exists user_disc numeric;
alter table public.pp_gift_offers add column if not exists synced_at timestamptz;

create table if not exists public.pp_gift_pay_methods(
  code text primary key, label text not null, enabled boolean not null default true, sort int not null default 0,
  gw_pct numeric not null default 0,        -- what the gateway really takes, % of the amount paid
  gw_fixed numeric not null default 0,      -- plus fixed Rs per payment
  gw_gst_pct numeric not null default 18,   -- GST on the gateway fee
  free_upto numeric,                        -- e.g. UPI: no fee when the card value is up to this amount
  shopper_fee_pct numeric,                  -- null = AUTO (shopper price covers the real fee). A number = fixed fee shown to shopper (Save8 style), we absorb the rest
  updated_at timestamptz not null default now());

create table if not exists public.pp_gift_config(
  id int primary key default 1 check (id=1),
  default_profit_pct numeric not null default 1,   -- our profit, % of card value
  ref_amount numeric not null default 1000,        -- amount used for "Up to X% off" on cards
  updated_at timestamptz not null default now());
-- V2 (22 Nov): how buying works. off = "Opens soon" + Notify me; sdk = partner checkout (Hubble SDK); own = our checkout (later)
alter table public.pp_gift_config add column if not exists buy_mode text not null default 'off';
alter table public.pp_gift_config add column if not exists sdk_env text not null default 'staging';      -- staging / production / demo (our own fake checkout, no money)
alter table public.pp_gift_config drop column if exists sdk_brand_link;
alter table public.pp_gift_config add column if not exists hubble_sync jsonb;  -- V4: last Hubble brand sync (when, from where, counts)  -- V3 (30 Nov): Hubble link is built in gift-sdk (/buy/{brandId})

-- V3 (30 Nov): Hubble JWT SSO signs the login in gift-sdk; the old one-time token table is gone
drop table if exists public.pp_gift_sso;
-- V2: gift card orders seen by PricePulse (partner checkout reports them; later our own checkout writes them)
create table if not exists public.pp_gift_orders(
  id bigserial primary key, user_id uuid not null, brand_id text not null, amount numeric, pay numeric,
  mode text not null default 'sdk', status text not null default 'reported', ref text, info jsonb,
  created_at timestamptz not null default now());
create index if not exists pp_gift_orders_user on public.pp_gift_orders(user_id, created_at desc);

create table if not exists public.pp_gift_campaigns(
  id bigserial primary key, name text not null,
  starts_at timestamptz not null, ends_at timestamptz not null,
  profit_pct numeric not null,               -- profit during the festival
  categories text[],                         -- null = all brands
  brand_ids text[],                          -- null = all brands (brand list wins over categories)
  enabled boolean not null default true, created_at timestamptz not null default now());

alter table public.pp_gift_vendors enable row level security;
alter table public.pp_gift_brands enable row level security;
alter table public.pp_gift_offers enable row level security;
alter table public.pp_gift_pay_methods enable row level security;
alter table public.pp_gift_config enable row level security;
alter table public.pp_gift_campaigns enable row level security;
alter table public.pp_gift_orders enable row level security;

insert into public.pp_gift_config(id) values(1) on conflict (id) do nothing;
insert into public.pp_gift_vendors(code,name) values('hubble','Hubble') on conflict (code) do nothing;
-- Starting values only - change them in Admin from your Cashfree contract.
insert into public.pp_gift_pay_methods(code,label,sort,gw_pct,gw_fixed,gw_gst_pct,free_upto,enabled) values
 ('upi','UPI',1,0,0,18,null,true),('debit','Debit card',2,0.9,0,18,null,true),('credit','Credit card',3,1.95,0,18,null,true),('netbanking','Net banking',4,1.95,0,18,null,false)
on conflict (code) do nothing;

-- ---------- the one price function ----------
create or replace function public.pp_gift_offer_for(p_brand text)
returns public.pp_gift_offers language sql stable security definer set search_path=public as $$
  select o.* from public.pp_gift_offers o join public.pp_gift_vendors v on v.code=o.vendor and v.enabled
  join public.pp_gift_brands b on b.id=o.brand_id
  where o.brand_id=p_brand and o.status='ACTIVE'
  order by (o.vendor=b.preferred_vendor) desc nulls last, o.buy_disc desc limit 1;
$$;

create or replace function public.pp_gift_profit_for(p_brand text)
returns numeric language sql stable security definer set search_path=public as $$
  select coalesce(
    (select profit_override from public.pp_gift_brands where id=p_brand),
    (select c.profit_pct from public.pp_gift_campaigns c, public.pp_gift_brands b
       where b.id=p_brand and c.enabled and now() between c.starts_at and c.ends_at
         and (c.brand_ids is null or p_brand=any(c.brand_ids))
         and (c.categories is null or b.categories && c.categories)
       order by (c.brand_ids is not null) desc, (c.categories is not null) desc, c.created_at desc limit 1),
    (select default_profit_pct from public.pp_gift_config where id=1));
$$;

-- Returns one row per enabled payment method for a card value p_amount.
-- pay = what the shopper pays; profit/gw_cost/buy_cost = for Admin only.
create or replace function public.pp_gift_calc(p_brand text, p_amount numeric)
returns table(method text, label text, sort int, pay numeric, saving numeric, saving_pct numeric, available boolean,
              buy_cost numeric, gw_cost numeric, profit numeric, profit_pct_used numeric, vendor text)
language plpgsql stable security definer set search_path=public as $$
declare o public.pp_gift_offers; pr numeric; c numeric; t numeric; m record; r numeric; fx numeric; p numeric; base numeric; gw numeric;
begin
  o := public.pp_gift_offer_for(p_brand);
  if o.brand_id is null or coalesce(p_amount,0)<=0 then return; end if;
  pr := coalesce(public.pp_gift_profit_for(p_brand),0);
  c := p_amount*(1-o.buy_disc/100.0);          -- what the vendor charges us
  t := p_amount*pr/100.0;                       -- our profit target
  base := c+t;                                  -- price before any gateway fee
  for m in select * from public.pp_gift_pay_methods where enabled order by sort loop
    r := case when m.free_upto is not null and p_amount<=m.free_upto then 0 else m.gw_pct/100.0*(1+m.gw_gst_pct/100.0) end;
    fx := case when m.free_upto is not null and p_amount<=m.free_upto then 0 else m.gw_fixed*(1+m.gw_gst_pct/100.0) end;
    if m.shopper_fee_pct is null then
      p := (base+fx)/(1-r);                     -- gateway fee comes out of the vendor discount first
      if p>p_amount then p := greatest((c+fx)/(1-r), least(p_amount, p)); end if;  -- profit shrinks before the shopper pays more than face value
    else
      p := base*(1+m.shopper_fee_pct/100.0);    -- fixed fee shown to shopper (Save8 style)
    end if;
    p := ceil(p*100)/100.0;
    gw := round(p*r+fx,2);
    method:=m.code; label:=m.label; sort:=m.sort; pay:=round(p,2);
    saving:=round(p_amount-p,2); saving_pct:=round((p_amount-p)/p_amount*100,2);
    available:= p<=p_amount;
    buy_cost:=round(c,2); gw_cost:=gw; profit:=round(p-c-gw,2); profit_pct_used:=pr; vendor:=o.vendor;
    return next;
  end loop;
end $$;
revoke all on function public.pp_gift_calc(text,numeric) from public, anon, authenticated;
revoke all on function public.pp_gift_offer_for(text) from public, anon, authenticated;
revoke all on function public.pp_gift_profit_for(text) from public, anon, authenticated;

-- ---------- for the site (no vendor rates, no profit) ----------
create or replace function public.pp_gift_brands_public()
returns table(id text,name text,product_type text,badge_disc numeric,redeem text,denom_type text,expiry_months int,
  min_value numeric,max_value numeric,denoms int[],categories text[],logo_url text,thumb_url text,how_to_use text,terms text,pinned int)
language sql stable security definer set search_path=public as $$
  with b as (
    select b.*, o.denom_type, o.min_value, o.max_value, o.denoms,
      (select case when (cardinality(o.denoms)>0 and o.denom_type='FIXED')
                   then coalesce((select d from unnest(o.denoms) d where d>=cf.ref_amount order by d limit 1),(select max(d) from unnest(o.denoms) d))
                   else greatest(coalesce(o.min_value,cf.ref_amount), least(coalesce(o.max_value,cf.ref_amount), cf.ref_amount)) end
         from public.pp_gift_config cf where cf.id=1) as ref
    from public.pp_gift_brands b, lateral public.pp_gift_offer_for(b.id) o
    where not b.hidden and o.brand_id is not null)
  select b.id,b.name,b.product_type,
    greatest(0,coalesce((select max(x.saving_pct) from public.pp_gift_calc(b.id,b.ref) x where x.available),0)) as badge_disc,
    b.redeem,b.denom_type,b.expiry_months,b.min_value,b.max_value,b.denoms,b.categories,b.logo_url,b.thumb_url,b.how_to_use,b.terms,b.pinned
  from b order by b.pinned desc, badge_disc desc, b.name;
$$;
revoke all on function public.pp_gift_brands_public() from public;
grant execute on function public.pp_gift_brands_public() to anon, authenticated;

create or replace function public.pp_gift_quote(p_brand text, p_amount numeric)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare o public.pp_gift_offers; b public.pp_gift_brands;
begin
  select * into b from public.pp_gift_brands where id=p_brand and not hidden;
  if b.id is null then return jsonb_build_object('ok',false,'error','not found'); end if;
  o := public.pp_gift_offer_for(p_brand);
  if o.brand_id is null then return jsonb_build_object('ok',false,'error','not available'); end if;
  if p_amount is null or p_amount<=0 or (o.min_value is not null and p_amount<o.min_value) or (o.max_value is not null and p_amount>o.max_value)
     or (o.denom_type='FIXED' and cardinality(o.denoms)>0 and not (p_amount::int=any(o.denoms))) then
    return jsonb_build_object('ok',false,'error','amount');
  end if;
  return jsonb_build_object('ok',true,'amount',p_amount,'methods',coalesce((select jsonb_agg(jsonb_build_object(
      'method',x.method,'label',x.label,'pay',x.pay,'saving',x.saving,'saving_pct',x.saving_pct,'available',x.available) order by x.sort)
    from public.pp_gift_calc(p_brand,p_amount) x),'[]'::jsonb));
end $$;
revoke all on function public.pp_gift_quote(text,numeric) from public;
grant execute on function public.pp_gift_quote(text,numeric) to anon, authenticated;

-- ---------- Admin (uses the existing pp_ext_is_admin()) ----------
create or replace function public.pp_gift_admin_load()
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare cf public.pp_gift_config;
begin
  if not public.pp_ext_is_admin() then return jsonb_build_object('ok',false,'error','not admin'); end if;
  select * into cf from public.pp_gift_config where id=1;
  return jsonb_build_object('ok',true,
    'config',to_jsonb(cf),
    'methods',(select coalesce(jsonb_agg(to_jsonb(m) order by m.sort),'[]') from public.pp_gift_pay_methods m),
    'vendors',(select coalesce(jsonb_agg(to_jsonb(v) order by v.code),'[]') from public.pp_gift_vendors v),
    'campaigns',(select coalesce(jsonb_agg(to_jsonb(c) order by c.starts_at desc),'[]') from public.pp_gift_campaigns c),
    'orders',jsonb_build_object('today',(select count(*) from public.pp_gift_orders where created_at>=date_trunc('day',now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'),
                                'month',(select count(*) from public.pp_gift_orders where created_at>=date_trunc('month',now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')),
    'brands',(select coalesce(jsonb_agg(jsonb_build_object(
        'id',b.id,'name',b.name,'type',b.product_type,'redeem',b.redeem,'categories',b.categories,'hidden',b.hidden,'pinned',b.pinned,
        'profit_override',b.profit_override,'preferred_vendor',b.preferred_vendor,
        'offers',(select coalesce(jsonb_agg(jsonb_build_object('vendor',o.vendor,'vendor_brand_id',o.vendor_brand_id,'buy_disc',o.buy_disc,'user_disc',o.user_disc,'status',o.status,'updated_at',o.updated_at) order by o.buy_disc desc),'[]') from public.pp_gift_offers o where o.brand_id=b.id),
        'calc',(select coalesce(jsonb_agg(jsonb_build_object('method',x.method,'pay',x.pay,'saving_pct',x.saving_pct,'gw_cost',x.gw_cost,'profit',x.profit,'available',x.available,'vendor',x.vendor,'profit_pct_used',x.profit_pct_used) order by x.sort),'[]') from public.pp_gift_calc(b.id,cf.ref_amount) x)
      ) order by b.pinned desc, b.name),'[]') from public.pp_gift_brands b));
end $$;
revoke all on function public.pp_gift_admin_load() from public, anon;
grant execute on function public.pp_gift_admin_load() to authenticated;

create or replace function public.pp_gift_admin_save(p jsonb)
returns jsonb language plpgsql security definer set search_path=public as $$
declare k text := p->>'kind'; n numeric;
begin
  if not public.pp_ext_is_admin() then return jsonb_build_object('ok',false,'error','not admin'); end if;
  if k='config' then
    if (p->>'buy_mode') is not null and (p->>'buy_mode') not in ('off','sdk') then return jsonb_build_object('ok',false,'error','Own checkout is not ready yet'); end if;
    if (p->>'sdk_env') is not null and (p->>'sdk_env') not in ('staging','production','demo') then return jsonb_build_object('ok',false,'error','bad environment'); end if;
    update public.pp_gift_config set default_profit_pct=coalesce((p->>'default_profit_pct')::numeric,default_profit_pct),
      ref_amount=coalesce((p->>'ref_amount')::numeric,ref_amount),
      buy_mode=coalesce(p->>'buy_mode',buy_mode), sdk_env=coalesce(p->>'sdk_env',sdk_env),
      updated_at=now() where id=1;
  elsif k='method' then
    update public.pp_gift_pay_methods set
      enabled=coalesce((p->>'enabled')::boolean,enabled),
      gw_pct=coalesce((p->>'gw_pct')::numeric,gw_pct), gw_fixed=coalesce((p->>'gw_fixed')::numeric,gw_fixed),
      gw_gst_pct=coalesce((p->>'gw_gst_pct')::numeric,gw_gst_pct),
      free_upto=case when p ? 'free_upto' then nullif(p->>'free_upto','')::numeric else free_upto end,
      shopper_fee_pct=case when p ? 'shopper_fee_pct' then nullif(p->>'shopper_fee_pct','')::numeric else shopper_fee_pct end,
      updated_at=now() where code=p->>'code';
  elsif k='brand' then
    update public.pp_gift_brands set
      hidden=coalesce((p->>'hidden')::boolean,hidden), pinned=coalesce((p->>'pinned')::int,pinned),
      profit_override=case when p ? 'profit_override' then nullif(p->>'profit_override','')::numeric else profit_override end,
      preferred_vendor=case when p ? 'preferred_vendor' then nullif(p->>'preferred_vendor','') else preferred_vendor end,
      updated_at=now() where id=p->>'id';
  elsif k='vendor' then
    insert into public.pp_gift_vendors(code,name,enabled) values(lower(p->>'code'),coalesce(p->>'name',p->>'code'),coalesce((p->>'enabled')::boolean,true))
    on conflict (code) do update set name=coalesce(excluded.name,pp_gift_vendors.name), enabled=coalesce((p->>'enabled')::boolean,pp_gift_vendors.enabled), updated_at=now();
  elsif k='campaign' then
    if (p->>'id') is null then
      insert into public.pp_gift_campaigns(name,starts_at,ends_at,profit_pct,categories,brand_ids,enabled)
      values(p->>'name',(p->>'starts_at')::timestamptz,(p->>'ends_at')::timestamptz,(p->>'profit_pct')::numeric,
        (select nullif(array_agg(x),'{}') from jsonb_array_elements_text(coalesce(p->'categories','[]')) x),
        (select nullif(array_agg(x),'{}') from jsonb_array_elements_text(coalesce(p->'brand_ids','[]')) x),
        coalesce((p->>'enabled')::boolean,true));
    else
      update public.pp_gift_campaigns set enabled=coalesce((p->>'enabled')::boolean,enabled) where id=(p->>'id')::bigint;
    end if;
  elsif k='campaign_delete' then
    delete from public.pp_gift_campaigns where id=(p->>'id')::bigint;
  else return jsonb_build_object('ok',false,'error','unknown kind'); end if;
  return jsonb_build_object('ok',true);
exception when others then return jsonb_build_object('ok',false,'error',sqlerrm);
end $$;
revoke all on function public.pp_gift_admin_save(jsonb) from public, anon;
grant execute on function public.pp_gift_admin_save(jsonb) to authenticated;

-- ---------- seed: Hubble catalogue (20 Nov 2026), 478 active brands ----------
-- Re-running does NOT touch your Admin settings (hidden, pinned, profit, vendor); it only refreshes names/images and Hubble rates.
insert into public.pp_gift_brands(id,name,product_type,redeem,expiry_months,categories,logo_url,thumb_url) values
('machaan','Machaan','Gift cards','OFFLINE',3,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/machaan/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/machaan/square-thumbnail/active.webp'),
('zoom_car','Zoom Car','Gift cards','ONLINE',6,array['Travel And Transport']::text[],'https://cdn.myhubble.money/voucher-products/zoom_car/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/zoom_car/square-thumbnail/active.webp'),
('pvr','PVR','Gift cards','ONLINE_AND_OFFLINE',12,array['Entertainment']::text[],'https://cdn.myhubble.money/voucher-products/pvr/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/pvr/square-thumbnail/active.webp'),
('snitch','Snitch','Gift cards','ONLINE',12,array['Hidden Gems','Fashion','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/snitch/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/snitch/square-thumbnail/active.webp'),
('pegion','Pigeon','Gift cards','OFFLINE',12,array['Accessories']::text[],'https://cdn.myhubble.money/voucher-products/pegion/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/pegion/square-thumbnail/active.webp'),
('planetfashion','Planet Fashion','Gift cards','OFFLINE',12,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/planetfashion/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/planetfashion/square-thumbnail/active.webp'),
('spar','Spar Hypermart','Gift cards','OFFLINE',12,array['Grocery']::text[],'https://cdn.myhubble.money/voucher-products/spar/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/spar/square-thumbnail/active.webp'),
('unipin-e-gift','UniPin','Gift cards','ONLINE',12,array['Gaming']::text[],'https://cdn.myhubble.money/voucher-products/unipin-e-gift/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/unipin-e-gift/square-thumbnail/active.webp'),
('itc-hotels','ITC Hotels','Gift cards','OFFLINE',12,array['Hotels']::text[],'https://cdn.myhubble.money/voucher-products/itc-hotels/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/itc-hotels/square-thumbnail/active.webp'),
('freecultr','Freecultr','Gift cards','ONLINE',6,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/freecultr/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/freecultr/square-thumbnail/active.webp'),
('bikanervala','Bikanervala','Gift cards','OFFLINE',6,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/bikanervala/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/bikanervala/square-thumbnail/active.webp'),
('instafab_plus','Instafab Plus','Gift cards','ONLINE',6,array['Fashion','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/instafab_plus/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/instafab_plus/square-thumbnail/active.webp'),
('cinepolis','Cinepolis','Gift cards','ONLINE',12,array['Entertainment','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/cinepolis/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/cinepolis/square-thumbnail/active.webp'),
('naturals','Naturals Salons','Gift cards','ONLINE_AND_OFFLINE',12,array['Beauty','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/naturals/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/naturals/square-thumbnail/active.webp'),
('costa-coffee','Costa Coffee','Gift cards','OFFLINE',6,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/costa-coffee/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/costa-coffee/square-thumbnail/active.webp'),
('bookmyshow','BookMyShow','Gift cards','ONLINE',6,array['Entertainment']::text[],'https://cdn.myhubble.money/voucher-products/bookmyshow/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/bookmyshow/square-thumbnail/active.webp'),
('nat-habit','Nat Habit','Gift cards','ONLINE',6,array['Beauty']::text[],'https://cdn.myhubble.money/voucher-products/nat-habit/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/nat-habit/square-thumbnail/active.webp'),
('dabba_co','Dabba & Co','Gift cards','ONLINE',12,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/dabba_co/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/dabba_co/square-thumbnail/active.webp'),
('miraggio','Miraggio','Gift cards','ONLINE',12,array['Fashion','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/miraggio/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/miraggio/square-thumbnail/active.webp'),
('pcj-diamond-jewellery','PCJ Diamond Jewellery','Gift cards','ONLINE_AND_OFFLINE',6,array['Jewellery','Offline Brands']::text[],'https://cdn.myhubble.money/voucher-products/pcj-diamond-jewellery/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/pcj-diamond-jewellery/square-thumbnail/active.webp'),
('tira','Tira','Gift cards','ONLINE_AND_OFFLINE',12,array['Beauty']::text[],'https://cdn.myhubble.money/voucher-products/tira/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/tira/square-thumbnail/active.webp'),
('rainbow_6mobile','Rainbow Six Mobile','Gift cards','ONLINE',6,array['Gaming','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/rainbow_6mobile/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/rainbow_6mobile/square-thumbnail/active.webp'),
('sweet-bengal','Sweet Bengal','Gift cards','OFFLINE',3,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/sweet-bengal/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/sweet-bengal/square-thumbnail/active.webp'),
('new_balance','New Balance','Gift cards','OFFLINE',6,array['Footware','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/new_balance/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/new_balance/square-thumbnail/active.webp'),
('natures-basket','Nature''s Basket','Gift cards','OFFLINE',12,array['Grocery']::text[],'https://cdn.myhubble.money/voucher-products/natures-basket/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/natures-basket/square-thumbnail/active.webp'),
('playo','Playo','Gift cards','ONLINE',null,array['Fitness','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/playo/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/playo/square-thumbnail/active.webp'),
('behrouz-biryani','Behrouz Biryani','Gift cards','ONLINE',12,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/behrouz-biryani/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/behrouz-biryani/square-thumbnail/active.webp'),
('forever-new','Forever New','Gift cards','ONLINE_AND_OFFLINE',12,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/forever-new/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/forever-new/square-thumbnail/active.webp'),
('max-fashion-online','Max Fashion','Gift cards','ONLINE',12,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/max-fashion-online/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/max-fashion-online/square-thumbnail/active.webp'),
('blossom_extracts','Blossoms & extracts','Gift cards','ONLINE',2,array['Beauty','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/blossom_extracts/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/blossom_extracts/square-thumbnail/active.webp'),
('trends-footwear','Trends Footwear','Gift cards','OFFLINE',12,array['Footware']::text[],'https://cdn.myhubble.money/voucher-products/trends-footwear/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/trends-footwear/square-thumbnail/active.webp'),
('urban_company','Urban Company','Gift cards','ONLINE',12,array['New Brands']::text[],'https://cdn.myhubble.money/voucher-products/urban_company/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/urban_company/square-thumbnail/active.webp'),
('live-mint','Live Mint','Subscriptions','ONLINE',6,'{}'::text[],'https://cdn.myhubble.money/voucher-products/live-mint/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/live-mint/square-thumbnail/active.webp'),
('eatsure1','Wendy''s','Gift cards','ONLINE',12,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/eatsure1/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/eatsure1/square-thumbnail/active.webp'),
('xbox_premium','Xbox Premium Game Pass','Gift cards','ONLINE',null,array['Gaming','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/xbox_premium/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/xbox_premium/square-thumbnail/active.webp'),
('axora','Axora Life','Gift cards','ONLINE',12,array['Jewellery','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/axora/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/axora/square-thumbnail/active.webp'),
('matrix','Matrix','Gift cards','ONLINE',6,array['New Brands']::text[],'https://cdn.myhubble.money/voucher-products/matrix/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/matrix/square-thumbnail/active.webp'),
('shellfuel','Shell Fuel','Gift cards','ONLINE',1,array['Travel And Transport','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/shellfuel/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/shellfuel/square-thumbnail/active.webp'),
('versace','Versace-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/versace/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/versace/square-thumbnail/active.webp'),
('timesprime_prive','Times Prime Prive','Memberships','ONLINE',6,'{}'::text[],'https://cdn.myhubble.money/voucher-products/timesprime_prive/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/timesprime_prive/square-thumbnail/active.webp'),
('apollo-diagnostics','Apollo Diagnostics','Gift cards','ONLINE',6,array['Pharmacy','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/apollo-diagnostics/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/apollo-diagnostics/square-thumbnail/active.webp'),
('myntra','Myntra','Gift cards','ONLINE',12,array['Diwali Special','Fashion','Rakhi Special']::text[],'https://cdn.myhubble.money/voucher-products/myntra/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/myntra/square-thumbnail/active.webp'),
('dpauls','Dpauls','Gift cards','ONLINE',11,array['Travel And Transport']::text[],'https://cdn.myhubble.money/voucher-products/dpauls/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/dpauls/square-thumbnail/active.webp'),
('home-center-online','Home Center','Gift cards','ONLINE',6,array['Home Decor','Furnishing']::text[],'https://cdn.myhubble.money/voucher-products/home-center-online/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/home-center-online/square-thumbnail/active.webp'),
('appleresller','Apple Premium Reseller','Gift cards','ONLINE',12,array['Electronics','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/appleresller/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/appleresller/square-thumbnail/active.webp'),
('blue-tokai','Blue Tokai','Gift cards','ONLINE_AND_OFFLINE',12,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/blue-tokai/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/blue-tokai/square-thumbnail/active.webp'),
('jos-alukkas-coin','Jos Alukkas Coin','Gift cards','OFFLINE',12,array['Diwali Special','Jewellery']::text[],'https://cdn.myhubble.money/voucher-products/jos-alukkas-coin/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/jos-alukkas-coin/square-thumbnail/active.webp'),
('soch','SOCH','Gift cards','OFFLINE',6,array['Fashion','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/soch/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/soch/square-thumbnail/active.webp'),
('tumi','Tumi-Luxe Brand Card','Gift cards','OFFLINE',12,array['Luxury','Hand Bags']::text[],'https://cdn.myhubble.money/voucher-products/tumi/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/tumi/square-thumbnail/active.webp'),
('lulu-hypermarket','Lulu Hypermarket','Gift cards','OFFLINE',12,array['Grocery','Offline Brands']::text[],'https://cdn.myhubble.money/voucher-products/lulu-hypermarket/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/lulu-hypermarket/square-thumbnail/active.webp'),
('cafe-coffee-day','Cafe Coffee Day','Gift cards','OFFLINE',12,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/cafe-coffee-day/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/cafe-coffee-day/square-thumbnail/active.webp'),
('candere-gold-coin','Candere Gold Coin','Gift cards','ONLINE',6,array['Jewellery']::text[],'https://cdn.myhubble.money/voucher-products/candere-gold-coin/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/candere-gold-coin/square-thumbnail/active.webp'),
('zepto','Zepto','Gift cards','ONLINE',12,array['Grocery','One Stop Shops','Quick Commerce']::text[],'https://cdn.myhubble.money/voucher-products/zepto/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/zepto/square-thumbnail/active.webp'),
('american-eagle','American Eagle','Gift cards','OFFLINE',12,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/american-eagle/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/american-eagle/square-thumbnail/active.webp'),
('ratnadeep','Ratnadeep','Gift cards','OFFLINE',12,array['Grocery']::text[],'https://cdn.myhubble.money/voucher-products/ratnadeep/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/ratnadeep/square-thumbnail/active.webp'),
('tim_hortons','Tim Hortons','Gift cards','OFFLINE',6,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/tim_hortons/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/tim_hortons/square-thumbnail/active.webp'),
('zomato','Zomato','Gift cards','ONLINE',12,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/zomato/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/zomato/square-thumbnail/active.webp'),
('neemans','Neemans','Gift cards','ONLINE',6,array['Hidden Gems','Footware','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/neemans/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/neemans/square-thumbnail/active.webp'),
('flipkart','Flipkart','Gift cards','ONLINE',12,array['Electronics','Diwali Special','One Stop Shops']::text[],'https://cdn.myhubble.money/voucher-products/flipkart/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/flipkart/square-thumbnail/active.webp'),
('iocl','IOCL','Gift cards','OFFLINE',null,array['New Brands']::text[],'https://cdn.myhubble.money/voucher-products/iocl/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/iocl/square-thumbnail/active.webp'),
('fastrack','Fastrack','Gift cards','OFFLINE',6,array['Watches']::text[],'https://cdn.myhubble.money/voucher-products/fastrack/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/fastrack/square-thumbnail/active.webp'),
('giva','Giva','Gift cards','ONLINE_AND_OFFLINE',6,array['Diwali Special','Jewellery','Rakhi Special']::text[],'https://cdn.myhubble.money/voucher-products/giva/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/giva/square-thumbnail/active.webp'),
('cgh_earth','CGH Earth','Gift cards','ONLINE',12,array['Hotels','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/cgh_earth/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/cgh_earth/square-thumbnail/active.webp'),
('white-crow','White Crow','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/white-crow/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/white-crow/square-thumbnail/active.webp'),
('miniklub','MiniKlub','Gift cards','OFFLINE',12,array['Kids','Emerging Brands']::text[],'https://cdn.myhubble.money/voucher-products/miniklub/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/miniklub/square-thumbnail/active.webp'),
('ajio-luxe','AJIO LUXE','Gift cards','ONLINE',12,array['Luxury','Fashion']::text[],'https://cdn.myhubble.money/voucher-products/ajio-luxe/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/ajio-luxe/square-thumbnail/active.webp'),
('ketan-diamonds-diamond-only','Ketan Diamonds Diamond Only','Gift cards','ONLINE',6,array['Jewellery']::text[],'https://cdn.myhubble.money/voucher-products/ketan-diamonds-diamond-only/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/ketan-diamonds-diamond-only/square-thumbnail/active.webp'),
('hopintown-plus','HopInTown Plus','Gift cards','ONLINE',3,array['Travel And Transport']::text[],'https://cdn.myhubble.money/voucher-products/hopintown-plus/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/hopintown-plus/square-thumbnail/active.webp'),
('pepperfry','Pepperfry','Gift cards','ONLINE',12,array['Home Decor','Furnishing']::text[],'https://cdn.myhubble.money/voucher-products/pepperfry/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/pepperfry/square-thumbnail/active.webp'),
('cultfit','CultFit','Memberships','ONLINE',12,'{}'::text[],'https://cdn.myhubble.money/voucher-products/cultfit/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/cultfit/square-thumbnail/active.webp'),
('baskin-robbins','Baskin Robbins','Gift cards','OFFLINE',3,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/baskin-robbins/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/baskin-robbins/square-thumbnail/active.webp'),
('ketan_diamonds_gold_coin','Ketan Diamonds Gold Coin','Gift cards','ONLINE',6,array['Jewellery']::text[],'https://cdn.myhubble.money/voucher-products/ketan_diamonds_gold_coin/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/ketan_diamonds_gold_coin/square-thumbnail/active.webp'),
('mediwheel','Mediwheel','Gift cards','ONLINE',12,array['Pharmacy']::text[],'https://cdn.myhubble.money/voucher-products/mediwheel/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/mediwheel/square-thumbnail/active.webp'),
('bgmi_unipin','BGMI UniPin','Gift cards','ONLINE',12,array['Gaming','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/bgmi_unipin/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/bgmi_unipin/square-thumbnail/active.webp'),
('thinsane_pizza','Thinsane Pizza','Gift cards','ONLINE',12,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/thinsane_pizza/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/thinsane_pizza/square-thumbnail/active.webp'),
('joyalukkas-diamond','Joyalukkas Diamond','Gift cards','OFFLINE',12,array['Jewellery']::text[],'https://cdn.myhubble.money/voucher-products/joyalukkas-diamond/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/joyalukkas-diamond/square-thumbnail/active.webp'),
('armani-exchange','Armani Exchange-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/armani-exchange/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/armani-exchange/square-thumbnail/active.webp'),
('amazon-prime-12-months','Amazon Prime 12 Months','Subscriptions','ONLINE',12,'{}'::text[],'https://cdn.myhubble.money/voucher-products/amazon-prime-12-months/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/amazon-prime-12-months/square-thumbnail/active.webp'),
('gupta-distributors','Gupta Distributors','Gift cards','OFFLINE',12,array['Electronics']::text[],'https://cdn.myhubble.money/voucher-products/gupta-distributors/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/gupta-distributors/square-thumbnail/active.webp'),
('bgmi','BGMI UC Official Voucher','Gift cards','ONLINE',null,array['Gaming','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/bgmi/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/bgmi/square-thumbnail/active.webp'),
('fnp','Ferns N Petals','Gift cards','ONLINE',3,array['Accessories']::text[],'https://cdn.myhubble.money/voucher-products/fnp/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/fnp/square-thumbnail/active.webp'),
('makemytrip','MakeMyTrip','Gift cards','ONLINE',12,array['Travel And Transport']::text[],'https://cdn.myhubble.money/voucher-products/makemytrip/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/makemytrip/square-thumbnail/active.webp'),
('subway','Subway','Gift cards','OFFLINE',6,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/subway/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/subway/square-thumbnail/active.webp'),
('helios','Helios','Gift cards','OFFLINE',6,array['Luxury','Watches']::text[],'https://cdn.myhubble.money/voucher-products/helios/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/helios/square-thumbnail/active.webp'),
('goibibo','Goibibo Hotel','Gift cards','ONLINE',12,array['Hotels','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/goibibo/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/goibibo/square-thumbnail/active.webp'),
('wow-chicken','Wow Chicken','Gift cards','OFFLINE',12,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/wow-chicken/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/wow-chicken/square-thumbnail/active.webp'),
('kimirica','Kimirica','Gift cards','ONLINE',6,array['Luxury','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/kimirica/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/kimirica/square-thumbnail/active.webp'),
('micheal-kors','Michael Kors-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury','Hand Bags']::text[],'https://cdn.myhubble.money/voucher-products/micheal-kors/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/micheal-kors/square-thumbnail/active.webp'),
('grt-jwel-card','GRT Jewellers','Gift cards','OFFLINE',12,array['Jewellery']::text[],'https://cdn.myhubble.money/voucher-products/grt-jwel-card/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/grt-jwel-card/square-thumbnail/active.webp'),
('wakefit','Wakefit','Gift cards','ONLINE',12,array['Furnishing']::text[],'https://cdn.myhubble.money/voucher-products/wakefit/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/wakefit/square-thumbnail/active.webp'),
('rangriti','Rangriti','Gift cards','ONLINE',12,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/rangriti/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/rangriti/square-thumbnail/active.webp'),
('foxtale','Foxtale','Gift cards','ONLINE',6,array['Beauty','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/foxtale/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/foxtale/square-thumbnail/active.webp'),
('firstcry','Firstcry','Gift cards','ONLINE_AND_OFFLINE',12,array['Kids']::text[],'https://cdn.myhubble.money/voucher-products/firstcry/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/firstcry/square-thumbnail/active.webp'),
('swiggy-one-lite','Swiggy One','Memberships','ONLINE',3,'{}'::text[],'https://cdn.myhubble.money/voucher-products/swiggy-one-lite/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/swiggy-one-lite/square-thumbnail/active.webp'),
('urban-ladder','Urban Ladder','Gift cards','ONLINE',12,array['Home Decor','Furnishing']::text[],'https://cdn.myhubble.money/voucher-products/urban-ladder/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/urban-ladder/square-thumbnail/active.webp'),
('cleartrip','Cleartrip','Gift cards','ONLINE',12,array['Travel And Transport']::text[],'https://cdn.myhubble.money/voucher-products/cleartrip/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/cleartrip/square-thumbnail/active.webp'),
('campus','Campus','Gift cards','OFFLINE',6,array['Footware']::text[],'https://cdn.myhubble.money/voucher-products/campus/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/campus/square-thumbnail/active.webp'),
('flower-aura','Flower Aura','Gift cards','ONLINE',6,array['Accessories','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/flower-aura/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/flower-aura/square-thumbnail/active.webp'),
('lego','Lego','Gift cards','OFFLINE',6,array['Kids','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/lego/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/lego/square-thumbnail/active.webp'),
('future-world','Future World','Gift cards','OFFLINE',6,array['Electronics']::text[],'https://cdn.myhubble.money/voucher-products/future-world/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/future-world/square-thumbnail/active.webp'),
('blinkit','Blinkit','Gift cards','ONLINE',12,array['Grocery','One Stop Shops','Quick Commerce']::text[],'https://cdn.myhubble.money/voucher-products/blinkit/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/blinkit/square-thumbnail/active.webp'),
('steam-wallet','Steam wallet','Gift cards','ONLINE',12,array['Gaming']::text[],'https://cdn.myhubble.money/voucher-products/steam-wallet/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/steam-wallet/square-thumbnail/active.webp'),
('manyavar','Manyavar','Gift cards','ONLINE',6,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/manyavar/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/manyavar/square-thumbnail/active.webp'),
('mokobara','Mokobara','Gift cards','ONLINE_AND_OFFLINE',6,array['Hidden Gems','Accessories']::text[],'https://cdn.myhubble.money/voucher-products/mokobara/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/mokobara/square-thumbnail/active.webp'),
('luzo','Luzo','Gift cards','ONLINE',6,array['Beauty','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/luzo/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/luzo/square-thumbnail/active.webp'),
('netmeds','Netmeds','Gift cards','ONLINE',6,array['Pharmacy']::text[],'https://cdn.myhubble.money/voucher-products/netmeds/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/netmeds/square-thumbnail/active.webp'),
('amazon-fresh','Amazon Fresh','Gift cards','ONLINE',12,array['Grocery']::text[],'https://cdn.myhubble.money/voucher-products/amazon-fresh/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/amazon-fresh/square-thumbnail/active.webp'),
('minecraft_minecoins','Minecraft Minecoins','Gift cards','ONLINE',null,array['New Brands']::text[],'https://cdn.myhubble.money/voucher-products/minecraft_minecoins/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/minecraft_minecoins/square-thumbnail/active.webp'),
('dominos','Dominos','Gift cards','ONLINE',6,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/dominos/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/dominos/square-thumbnail/active.webp'),
('district_pass','District Pass','Gift cards','ONLINE',6,array['New Brands']::text[],'https://cdn.myhubble.money/voucher-products/district_pass/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/district_pass/square-thumbnail/active.webp'),
('kalyan-jewellers','Kalyan Jewellers','Gift cards','OFFLINE',12,array['Diwali Special','Jewellery','Offline Brands']::text[],'https://cdn.myhubble.money/voucher-products/kalyan-jewellers/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/kalyan-jewellers/square-thumbnail/active.webp'),
('simon-carter','Simon Carter','Gift cards','OFFLINE',12,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/simon-carter/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/simon-carter/square-thumbnail/active.webp'),
('phone_pe','PhonePe','Gift cards','ONLINE',6,'{}'::text[],'https://cdn.myhubble.money/voucher-products/phone_pe/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/phone_pe/square-thumbnail/active.webp'),
('taneira','Taneira','Gift cards','OFFLINE',6,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/taneira/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/taneira/square-thumbnail/active.webp'),
('eatsure','EatSure','Gift cards','ONLINE',12,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/eatsure/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/eatsure/square-thumbnail/active.webp'),
('daliy-objects','Daily Objects','Gift cards','ONLINE',3,array['Hidden Gems','Diwali Special','Accessories','Rakhi Special','Emerging Brands']::text[],'https://cdn.myhubble.money/voucher-products/daliy-objects/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/daliy-objects/square-thumbnail/active.webp'),
('zee5-1-year','ZEE5','Subscriptions','ONLINE',6,'{}'::text[],'https://cdn.myhubble.money/voucher-products/zee5-1-year/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/zee5-1-year/square-thumbnail/active.webp'),
('indriya_gold','INDRIYA - Gold Jewellery','Gift cards','OFFLINE',7,array['Jewellery','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/indriya_gold/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/indriya_gold/square-thumbnail/active.webp'),
('philips','Philips','Gift cards','ONLINE',6,array['Electronics','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/philips/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/philips/square-thumbnail/active.webp'),
('indriya_studded','INDRIYA - Studded Jewellery','Gift cards','OFFLINE',7,array['Jewellery','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/indriya_studded/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/indriya_studded/square-thumbnail/active.webp'),
('bb-now','BB Now','Gift cards','ONLINE',6,array['Grocery','Quick Commerce']::text[],'https://cdn.myhubble.money/voucher-products/bb-now/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/bb-now/square-thumbnail/active.webp'),
('itc-hotel-spa','ITC Hotels Spa','Gift cards','OFFLINE',12,array['Luxury','Beauty']::text[],'https://cdn.myhubble.money/voucher-products/itc-hotel-spa/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/itc-hotel-spa/square-thumbnail/active.webp'),
('marriot-spa','Marriot Spa','Gift cards','OFFLINE',12,array['Beauty']::text[],'https://cdn.myhubble.money/voucher-products/marriot-spa/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/marriot-spa/square-thumbnail/active.webp'),
('o2-spa-salon','O2 Spa Salon','Gift cards','OFFLINE',6,array['Beauty']::text[],'https://cdn.myhubble.money/voucher-products/o2-spa-salon/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/o2-spa-salon/square-thumbnail/active.webp'),
('ajio','AJIO','Gift cards','ONLINE_AND_OFFLINE',12,array['Diwali Special','Fashion','Rakhi Special']::text[],'https://cdn.myhubble.money/voucher-products/ajio/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/ajio/square-thumbnail/active.webp'),
('mmt-hotel','MakeMyTrip Hotel','Gift cards','ONLINE',3,array['Travel And Transport','Hotels']::text[],'https://cdn.myhubble.money/voucher-products/mmt-hotel/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/mmt-hotel/square-thumbnail/active.webp'),
('reliance-smart-bazaar','Reliance Smart Bazaar','Gift cards','OFFLINE',6,array['Grocery']::text[],'https://cdn.myhubble.money/voucher-products/reliance-smart-bazaar/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/reliance-smart-bazaar/square-thumbnail/active.webp'),
('bliss','Blissclub','Gift cards','ONLINE',12,array['Hidden Gems','Fashion','Emerging Brands']::text[],'https://cdn.myhubble.money/voucher-products/bliss/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/bliss/square-thumbnail/active.webp'),
('moba-legend','Moba Legends','Gift cards','ONLINE',6,array['Gaming']::text[],'https://cdn.myhubble.money/voucher-products/moba-legend/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/moba-legend/square-thumbnail/active.webp'),
('amazon-pay','Amazon Pay','Gift cards','ONLINE_AND_OFFLINE',12,array['Diwali Special','One Stop Shops']::text[],'https://cdn.myhubble.money/voucher-products/amazon-pay/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/amazon-pay/square-thumbnail/active.webp'),
('wow-momo','Wow Momo','Gift cards','OFFLINE',6,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/wow-momo/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/wow-momo/square-thumbnail/active.webp'),
('timesprime_power','Times Prime Power','Memberships','ONLINE',6,'{}'::text[],'https://cdn.myhubble.money/voucher-products/timesprime_power/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/timesprime_power/square-thumbnail/active.webp'),
('boditive','Boditive','Gift cards','ONLINE',12,array['New Brands']::text[],'https://cdn.myhubble.money/voucher-products/boditive/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/boditive/square-thumbnail/active.webp'),
('biba','BIBA','Gift cards','ONLINE',6,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/biba/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/biba/square-thumbnail/active.webp'),
('sterling-holiday-resorts','Sterling Holiday Resorts','Gift cards','ONLINE',12,array['Hotels']::text[],'https://cdn.myhubble.money/voucher-products/sterling-holiday-resorts/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/sterling-holiday-resorts/square-thumbnail/active.webp'),
('swiggy-instamart','Swiggy Instamart','Gift cards','ONLINE',6,array['Grocery','One Stop Shops']::text[],'https://cdn.myhubble.money/voucher-products/swiggy-instamart/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/swiggy-instamart/square-thumbnail/active.webp'),
('tanishq','Tanishq','Gift cards','OFFLINE',6,array['Diwali Special','Jewellery','Offline Brands']::text[],'https://cdn.myhubble.money/voucher-products/tanishq/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/tanishq/square-thumbnail/active.webp'),
('imagine_apple_premium','Imagine Apple Premium','Gift cards','ONLINE',12,array['Electronics']::text[],'https://cdn.myhubble.money/voucher-products/imagine_apple_premium/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/imagine_apple_premium/square-thumbnail/active.webp'),
('vijay-sales','Vijay Sales','Gift cards','OFFLINE',6,array['Electronics','Offline Brands']::text[],'https://cdn.myhubble.money/voucher-products/vijay-sales/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/vijay-sales/square-thumbnail/active.webp'),
('buywithemi','BuyWithEMI','Gift cards','ONLINE',12,array['Electronics','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/buywithemi/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/buywithemi/square-thumbnail/active.webp'),
('lenskart','Lenskart','Gift cards','ONLINE_AND_OFFLINE',6,array['Accessories']::text[],'https://cdn.myhubble.money/voucher-products/lenskart/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/lenskart/square-thumbnail/active.webp'),
('taj-spa-experiences-2','Taj Dining','Gift cards','OFFLINE',12,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/taj-spa-experiences-2/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/taj-spa-experiences-2/square-thumbnail/active.webp'),
('jiostarterpack','Jio Starter Pack','Gift cards','ONLINE',6,array['New Brands']::text[],'https://cdn.myhubble.money/voucher-products/jiostarterpack/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/jiostarterpack/square-thumbnail/active.webp'),
('gaana','Gaana','Gift cards','ONLINE',12,array['Entertainment']::text[],'https://cdn.myhubble.money/voucher-products/gaana/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/gaana/square-thumbnail/active.webp'),
('the-body-shop','The Body Shop','Gift cards','ONLINE_AND_OFFLINE',12,array['Beauty']::text[],'https://cdn.myhubble.money/voucher-products/the-body-shop/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/the-body-shop/square-thumbnail/active.webp'),
('victorias-secret-beauty','Victoria''s Secret Beauty','Gift cards','OFFLINE',6,array['Beauty']::text[],'https://cdn.myhubble.money/voucher-products/victorias-secret-beauty/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/victorias-secret-beauty/square-thumbnail/active.webp'),
('brooks-brothers','Brooks Brothers-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/brooks-brothers/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/brooks-brothers/square-thumbnail/active.webp'),
('rarez','Rare''z','Gift cards','ONLINE',6,array['Fashion','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/rarez/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/rarez/square-thumbnail/active.webp'),
('chumbak','Chumbak','Gift cards','OFFLINE',3,array['Accessories','Offline Brands','Emerging Brands']::text[],'https://cdn.myhubble.money/voucher-products/chumbak/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/chumbak/square-thumbnail/active.webp'),
('danube-buildmart','DANUBE BUILDMART','Gift cards','ONLINE',12,array['Furnishing']::text[],'https://cdn.myhubble.money/voucher-products/danube-buildmart/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/danube-buildmart/square-thumbnail/active.webp'),
('pure_home_living','Pure Home+Living','Gift cards','OFFLINE',6,array['Home Decor','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/pure_home_living/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/pure_home_living/square-thumbnail/active.webp'),
('fashion-factory','Fashion Factory','Gift cards','OFFLINE',6,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/fashion-factory/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/fashion-factory/square-thumbnail/active.webp'),
('coach','Coach-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury','Hand Bags']::text[],'https://cdn.myhubble.money/voucher-products/coach/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/coach/square-thumbnail/active.webp'),
('bata','Bata','Gift cards','OFFLINE',6,array['Footware','Offline Brands']::text[],'https://cdn.myhubble.money/voucher-products/bata/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/bata/square-thumbnail/active.webp'),
('myntra-luxe','Myntra LUXE','Gift cards','ONLINE',12,array['Luxury','Fashion']::text[],'https://cdn.myhubble.money/voucher-products/myntra-luxe/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/myntra-luxe/square-thumbnail/active.webp'),
('amazon-prime','Amazon Prime','Subscriptions','ONLINE',12,'{}'::text[],'https://cdn.myhubble.money/voucher-products/amazon-prime/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/amazon-prime/square-thumbnail/active.webp'),
('nykaa-men','Nykaa Man','Gift cards','ONLINE_AND_OFFLINE',12,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/nykaa-men/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/nykaa-men/square-thumbnail/active.webp'),
('trends-women','Trends Women','Gift cards','OFFLINE',6,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/trends-women/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/trends-women/square-thumbnail/active.webp'),
('nykaa-fashion','Nykaa Fashion','Gift cards','ONLINE_AND_OFFLINE',12,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/nykaa-fashion/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/nykaa-fashion/square-thumbnail/active.webp'),
('ferragamo','Ferragamo','Gift cards','OFFLINE',12,array['Luxury','Footware']::text[],'https://cdn.myhubble.money/voucher-products/ferragamo/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/ferragamo/square-thumbnail/active.webp'),
('tata-cliq-luxury','Tata Cliq Luxury','Gift cards','ONLINE',12,array['Luxury','Fashion']::text[],'https://cdn.myhubble.money/voucher-products/tata-cliq-luxury/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/tata-cliq-luxury/square-thumbnail/active.webp'),
('auricel','Auricel','Gift cards','ONLINE',6,array['Footware','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/auricel/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/auricel/square-thumbnail/active.webp'),
('athome','@Home','Gift cards','OFFLINE',12,array['Furnishing']::text[],'https://cdn.myhubble.money/voucher-products/athome/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/athome/square-thumbnail/active.webp'),
('rare_ones','Rare Ones','Gift cards','ONLINE',6,array['Fashion','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/rare_ones/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/rare_ones/square-thumbnail/active.webp'),
('joyalukkas','Joyalukkas','Gift cards','OFFLINE',12,array['Diwali Special','Offline Brands']::text[],'https://cdn.myhubble.money/voucher-products/joyalukkas/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/joyalukkas/square-thumbnail/active.webp'),
('cultfit_fixed','CultFit Fixed','Gift cards','ONLINE',12,'{}'::text[],'https://cdn.myhubble.money/voucher-products/cultfit_fixed/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/cultfit_fixed/square-thumbnail/active.webp'),
('aldo','ALDO','Gift cards','OFFLINE',6,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/aldo/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/aldo/square-thumbnail/active.webp'),
('vitamin-haat','Vitamin Haat','Gift cards','ONLINE',6,array['Pharmacy']::text[],'https://cdn.myhubble.money/voucher-products/vitamin-haat/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/vitamin-haat/square-thumbnail/active.webp'),
('skullcandy','Skullcandy','Gift cards','ONLINE',6,array['Electronics']::text[],'https://cdn.myhubble.money/voucher-products/skullcandy/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/skullcandy/square-thumbnail/active.webp'),
('ease-my-trip','EaseMyTrip','Gift cards','ONLINE',12,array['Travel And Transport']::text[],'https://cdn.myhubble.money/voucher-products/ease-my-trip/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/ease-my-trip/square-thumbnail/active.webp'),
('speedo','Speedo','Gift cards','ONLINE',12,array['Fitness']::text[],'https://cdn.myhubble.money/voucher-products/speedo/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/speedo/square-thumbnail/active.webp'),
('malabar-diamonds','Malabar Diamonds','Gift cards','ONLINE_AND_OFFLINE',6,array['Jewellery','Offline Brands']::text[],'https://cdn.myhubble.money/voucher-products/malabar-diamonds/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/malabar-diamonds/square-thumbnail/active.webp'),
('dominosfixed','Dominos Fixed','Gift cards','ONLINE',6,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/dominosfixed/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/dominosfixed/square-thumbnail/active.webp'),
('pantaloons','Pantaloons','Gift cards','OFFLINE',12,array['Diwali Special','Offline Brands','Fashion']::text[],'https://cdn.myhubble.money/voucher-products/pantaloons/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/pantaloons/square-thumbnail/active.webp'),
('super-dry','Superdry-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/super-dry/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/super-dry/square-thumbnail/active.webp'),
('solara','Solara','Gift cards','ONLINE',6,array['Accessories','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/solara/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/solara/square-thumbnail/active.webp'),
('pmj_jewellers','PMJ Jewellers','Gift cards','OFFLINE',6,array['Jewellery','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/pmj_jewellers/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/pmj_jewellers/square-thumbnail/active.webp'),
('fitpass','FitPass','Memberships','ONLINE',6,'{}'::text[],'https://cdn.myhubble.money/voucher-products/fitpass/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/fitpass/square-thumbnail/active.webp'),
('epic-on','Epic On','Subscriptions','ONLINE',12,'{}'::text[],'https://cdn.myhubble.money/voucher-products/epic-on/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/epic-on/square-thumbnail/active.webp'),
('jio-mart','Jio Mart','Gift cards','ONLINE',12,array['Grocery','Quick Commerce']::text[],'https://cdn.myhubble.money/voucher-products/jio-mart/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/jio-mart/square-thumbnail/active.webp'),
('easemytriphotel','EaseMyTrip Hotel','Gift cards','ONLINE',12,array['Travel And Transport']::text[],'https://cdn.myhubble.money/voucher-products/easemytriphotel/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/easemytriphotel/square-thumbnail/active.webp'),
('google-play','Google Play','Gift cards','ONLINE',12,array['Gaming']::text[],'https://cdn.myhubble.money/voucher-products/google-play/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/google-play/square-thumbnail/active.webp'),
('cloud-tailor','Cloud tailor','Gift cards','ONLINE',12,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/cloud-tailor/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/cloud-tailor/square-thumbnail/active.webp'),
('easemytripholiday','EaseMyTrip Holiday','Gift cards','ONLINE_AND_OFFLINE',12,array['Travel And Transport']::text[],'https://cdn.myhubble.money/voucher-products/easemytripholiday/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/easemytripholiday/square-thumbnail/active.webp'),
('health-and-glow','Health & Glow','Gift cards','OFFLINE',12,array['Beauty']::text[],'https://cdn.myhubble.money/voucher-products/health-and-glow/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/health-and-glow/square-thumbnail/active.webp'),
('unlimited','Unlimited','Gift cards','OFFLINE',12,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/unlimited/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/unlimited/square-thumbnail/active.webp'),
('campus-sutra_2','Cahoot','Gift cards','ONLINE',6,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/campus-sutra_2/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/campus-sutra_2/square-thumbnail/active.webp'),
('vrott','VROTT','Subscriptions','ONLINE',6,'{}'::text[],'https://cdn.myhubble.money/voucher-products/vrott/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/vrott/square-thumbnail/active.webp'),
('reliance-digital','Reliance Digital','Gift cards','OFFLINE',6,array['Electronics']::text[],'https://cdn.myhubble.money/voucher-products/reliance-digital/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/reliance-digital/square-thumbnail/active.webp'),
('jos-alukkas-jewellery','Jos Alukkas Jewellery','Gift cards','OFFLINE',12,array['Jewellery']::text[],'https://cdn.myhubble.money/voucher-products/jos-alukkas-jewellery/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/jos-alukkas-jewellery/square-thumbnail/active.webp'),
('mmt-holidays','MakeMyTrip Holidays','Gift cards','ONLINE',12,array['Hotels']::text[],'https://cdn.myhubble.money/voucher-products/mmt-holidays/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/mmt-holidays/square-thumbnail/active.webp'),
('fricken','Fricken','Gift cards','ONLINE',12,array['Food','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/fricken/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/fricken/square-thumbnail/active.webp'),
('ixigo_hotel','Ixigo Hotels','Gift cards','ONLINE',6,array['Hotels','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/ixigo_hotel/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/ixigo_hotel/square-thumbnail/active.webp'),
('valentino','Valentino Luxe Gift Card','Gift cards','OFFLINE',12,'{}'::text[],'https://cdn.myhubble.money/voucher-products/valentino/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/valentino/square-thumbnail/active.webp'),
('trends-junior','Trends Junior','Gift cards','OFFLINE',6,array['Kids','Fashion']::text[],'https://cdn.myhubble.money/voucher-products/trends-junior/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/trends-junior/square-thumbnail/active.webp'),
('bakingo','Bakingo','Gift cards','ONLINE',6,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/bakingo/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/bakingo/square-thumbnail/active.webp'),
('zudio','Zudio','Gift cards','OFFLINE',12,array['Fashion','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/zudio/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/zudio/square-thumbnail/active.webp'),
('bigbasket','BigBasket','Gift cards','ONLINE',12,array['Grocery','Quick Commerce']::text[],'https://cdn.myhubble.money/voucher-products/bigbasket/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/bigbasket/square-thumbnail/active.webp'),
('nautica','Nautica','Gift cards','OFFLINE',6,array['Fashion','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/nautica/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/nautica/square-thumbnail/active.webp'),
('just-lil-things','Just Lil Things','Gift cards','ONLINE',12,array['Hidden Gems','Jewellery']::text[],'https://cdn.myhubble.money/voucher-products/just-lil-things/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/just-lil-things/square-thumbnail/active.webp'),
('libas','Libas','Gift cards','ONLINE',6,array['Fashion','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/libas/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/libas/square-thumbnail/active.webp'),
('taj-spa-experiences','Taj Spa','Gift cards','OFFLINE',12,array['Beauty']::text[],'https://cdn.myhubble.money/voucher-products/taj-spa-experiences/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/taj-spa-experiences/square-thumbnail/active.webp'),
('toscano','Toscano','Gift cards','OFFLINE',12,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/toscano/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/toscano/square-thumbnail/active.webp'),
('the-collective','The Collective','Gift cards','ONLINE_AND_OFFLINE',6,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/the-collective/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/the-collective/square-thumbnail/active.webp'),
('max-fashion-offline','Max Fashion (In store)','Gift cards','OFFLINE',12,array['Offline Brands','Fashion']::text[],'https://cdn.myhubble.money/voucher-products/max-fashion-offline/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/max-fashion-offline/square-thumbnail/active.webp'),
('tanishq-gold-coin','Tanishq Gold Coin','Gift cards','OFFLINE',6,array['Jewellery','Offline Brands']::text[],'https://cdn.myhubble.money/voucher-products/tanishq-gold-coin/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/tanishq-gold-coin/square-thumbnail/active.webp'),
('estele','Estele','Gift cards','ONLINE',6,array['Jewellery']::text[],'https://cdn.myhubble.money/voucher-products/estele/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/estele/square-thumbnail/active.webp'),
('barbeque-nation','Barbeque Nation','Gift cards','OFFLINE',6,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/barbeque-nation/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/barbeque-nation/square-thumbnail/active.webp'),
('bpcl','BPCL','Gift cards','ONLINE',null,array['New Brands']::text[],'https://cdn.myhubble.money/voucher-products/bpcl/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/bpcl/square-thumbnail/active.webp'),
('nykaa','Nykaa','Gift cards','ONLINE_AND_OFFLINE',12,array['Beauty','Fashion','Rakhi Special']::text[],'https://cdn.myhubble.money/voucher-products/nykaa/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/nykaa/square-thumbnail/active.webp'),
('vmart','VMart','Gift cards','OFFLINE',12,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/vmart/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/vmart/square-thumbnail/active.webp'),
('bottega-veneta','Bottega Veneta-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury','Hand Bags']::text[],'https://cdn.myhubble.money/voucher-products/bottega-veneta/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/bottega-veneta/square-thumbnail/active.webp'),
('points-for-good','Points for Good','Gift cards','ONLINE',6,'{}'::text[],'https://cdn.myhubble.money/voucher-products/points-for-good/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/points-for-good/square-thumbnail/active.webp'),
('sotc','SOTC','Gift cards','OFFLINE',12,array['Hotels']::text[],'https://cdn.myhubble.money/voucher-products/sotc/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/sotc/square-thumbnail/active.webp'),
('sketchers','Skechers','Gift cards','OFFLINE',6,array['Footware']::text[],'https://cdn.myhubble.money/voucher-products/sketchers/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/sketchers/square-thumbnail/active.webp'),
('boat','Boat','Gift cards','ONLINE',12,array['Accessories','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/boat/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/boat/square-thumbnail/active.webp'),
('le_creuset','Le Creuset','Gift cards','OFFLINE',6,array['Accessories','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/le_creuset/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/le_creuset/square-thumbnail/active.webp'),
('pizza-hut','Pizza Hut','Gift cards','ONLINE_AND_OFFLINE',6,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/pizza-hut/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/pizza-hut/square-thumbnail/active.webp'),
('starbucks','Starbucks','Gift cards','ONLINE',12,array['Offline Brands','Hot Deals','Food']::text[],'https://cdn.myhubble.money/voucher-products/starbucks/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/starbucks/square-thumbnail/active.webp'),
('the-leela','Moments by The Leela','Gift cards','OFFLINE',12,array['Hotels']::text[],'https://cdn.myhubble.money/voucher-products/the-leela/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/the-leela/square-thumbnail/active.webp'),
('makhani_darbar','Makhani Darbar','Gift cards','ONLINE',12,'{}'::text[],'https://cdn.myhubble.money/voucher-products/makhani_darbar/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/makhani_darbar/square-thumbnail/active.webp'),
('smile-foundation','Smile Foundation','Gift cards','ONLINE',6,'{}'::text[],'https://cdn.myhubble.money/voucher-products/smile-foundation/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/smile-foundation/square-thumbnail/active.webp'),
('truefitt-and-hill','TrueFitt & Hill','Gift cards','OFFLINE',3,array['Beauty']::text[],'https://cdn.myhubble.money/voucher-products/truefitt-and-hill/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/truefitt-and-hill/square-thumbnail/active.webp'),
('willian-pen','William Penn','Gift cards','OFFLINE',6,array['Accessories']::text[],'https://cdn.myhubble.money/voucher-products/willian-pen/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/willian-pen/square-thumbnail/active.webp'),
('bhima-jewellers','Bhima Jewellers','Gift cards','OFFLINE',11,array['Jewellery']::text[],'https://cdn.myhubble.money/voucher-products/bhima-jewellers/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/bhima-jewellers/square-thumbnail/active.webp'),
('aeropostale','Aeropostale','Gift cards','OFFLINE',6,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/aeropostale/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/aeropostale/square-thumbnail/active.webp'),
('lifestyle-online','Lifestyle','Gift cards','ONLINE',6,array['Diwali Special','Fashion']::text[],'https://cdn.myhubble.money/voucher-products/lifestyle-online/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/lifestyle-online/square-thumbnail/active.webp'),
('beyoung','Beyoung','Gift cards','ONLINE',6,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/beyoung/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/beyoung/square-thumbnail/active.webp'),
('jimmy-choo','Jimmy Choo-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury','Footware']::text[],'https://cdn.myhubble.money/voucher-products/jimmy-choo/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/jimmy-choo/square-thumbnail/active.webp'),
('beer-cafe','Beer Cafe','Gift cards','OFFLINE',6,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/beer-cafe/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/beer-cafe/square-thumbnail/active.webp'),
('marriot-hotels','Marriot Hotels','Gift cards','OFFLINE',12,array['Hotels']::text[],'https://cdn.myhubble.money/voucher-products/marriot-hotels/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/marriot-hotels/square-thumbnail/active.webp'),
('house_of_rare','The House of Rare','Gift cards','ONLINE',6,array['Fashion','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/house_of_rare/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/house_of_rare/square-thumbnail/active.webp'),
('my-jio-store','My Jio Store','Gift cards','OFFLINE',6,array['Electronics']::text[],'https://cdn.myhubble.money/voucher-products/my-jio-store/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/my-jio-store/square-thumbnail/active.webp'),
('emporio-armani','Emporio Armani-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/emporio-armani/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/emporio-armani/square-thumbnail/active.webp'),
('hoichoi','Hoichoi','Gift cards','ONLINE',6,array['Entertainment']::text[],'https://cdn.myhubble.money/voucher-products/hoichoi/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/hoichoi/square-thumbnail/active.webp'),
('ray-ban','Ray-Ban','Gift cards','ONLINE',6,array['Accessories']::text[],'https://cdn.myhubble.money/voucher-products/ray-ban/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/ray-ban/square-thumbnail/active.webp'),
('euphoria-jewellery-e','Euphoria Gold Coin','Gift cards','ONLINE',12,array['Jewellery']::text[],'https://cdn.myhubble.money/voucher-products/euphoria-jewellery-e/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/euphoria-jewellery-e/square-thumbnail/active.webp'),
('tanishq-studded','Tanishq Studded','Gift cards','OFFLINE',6,array['Jewellery','Offline Brands']::text[],'https://cdn.myhubble.money/voucher-products/tanishq-studded/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/tanishq-studded/square-thumbnail/active.webp'),
('zee5regional','ZEE5 Regional','Gift cards','ONLINE',6,array['New Brands']::text[],'https://cdn.myhubble.money/voucher-products/zee5regional/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/zee5regional/square-thumbnail/active.webp'),
('libertyonline','Liberty Online','Gift cards','ONLINE',6,array['Footware','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/libertyonline/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/libertyonline/square-thumbnail/active.webp'),
('r-and-b','R&B','Gift cards','OFFLINE',6,array['Offline Brands','Fashion']::text[],'https://cdn.myhubble.money/voucher-products/r-and-b/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/r-and-b/square-thumbnail/active.webp'),
('lite-bite-food','Lite Bite Food','Gift cards','OFFLINE',6,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/lite-bite-food/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/lite-bite-food/square-thumbnail/active.webp'),
('yatra','Yatra','Gift cards','ONLINE',6,array['Travel And Transport']::text[],'https://cdn.myhubble.money/voucher-products/yatra/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/yatra/square-thumbnail/active.webp'),
('lulu_daily','Lulu Daily','Gift cards','OFFLINE',12,array['Grocery']::text[],'https://cdn.myhubble.money/voucher-products/lulu_daily/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/lulu_daily/square-thumbnail/active.webp'),
('kfc','KFC','Gift cards','ONLINE_AND_OFFLINE',6,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/kfc/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/kfc/square-thumbnail/active.webp'),
('kalki_fashion','Kalki','Gift cards','ONLINE_AND_OFFLINE',6,array['Fashion','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/kalki_fashion/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/kalki_fashion/square-thumbnail/active.webp'),
('replay','Replay','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/replay/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/replay/square-thumbnail/active.webp'),
('hp_pay','HP Pay','Gift cards','ONLINE',null,array['New Brands']::text[],'https://cdn.myhubble.money/voucher-products/hp_pay/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/hp_pay/square-thumbnail/active.webp'),
('tattva-spa','Tattva Spa','Gift cards','ONLINE',6,array['Beauty']::text[],'https://cdn.myhubble.money/voucher-products/tattva-spa/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/tattva-spa/square-thumbnail/active.webp'),
('aliste','Aliste','Gift cards','ONLINE',6,array['Software']::text[],'https://cdn.myhubble.money/voucher-products/aliste/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/aliste/square-thumbnail/active.webp'),
('firangibake','Firangi Bake','Gift cards','ONLINE',12,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/firangibake/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/firangibake/square-thumbnail/active.webp'),
('ea_sports','EA SPORTS FC 26','Gift cards','ONLINE',null,array['Gaming','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/ea_sports/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/ea_sports/square-thumbnail/active.webp'),
('mango','Mango','Gift cards','OFFLINE',6,array['Fashion','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/mango/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/mango/square-thumbnail/active.webp'),
('black-plus-decker','Black + Decker','Gift cards','ONLINE',6,array['Accessories']::text[],'https://cdn.myhubble.money/voucher-products/black-plus-decker/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/black-plus-decker/square-thumbnail/active.webp'),
('skinn','Skinn','Gift cards','OFFLINE',6,array['Beauty','Emerging Brands']::text[],'https://cdn.myhubble.money/voucher-products/skinn/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/skinn/square-thumbnail/active.webp'),
('givasilvercoin','Giva Silver Coin','Gift cards','ONLINE_AND_OFFLINE',6,array['Jewellery']::text[],'https://cdn.myhubble.money/voucher-products/givasilvercoin/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/givasilvercoin/square-thumbnail/active.webp'),
('lakme','Lakmé Salon','Gift cards','OFFLINE',12,array['Beauty']::text[],'https://cdn.myhubble.money/voucher-products/lakme/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/lakme/square-thumbnail/active.webp'),
('mmt-rail','MakeMyTrip Rail','Gift cards','ONLINE',12,array['Travel And Transport','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/mmt-rail/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/mmt-rail/square-thumbnail/active.webp'),
('decathlon','Decathlon','Gift cards','ONLINE_AND_OFFLINE',12,array['Fitness']::text[],'https://cdn.myhubble.money/voucher-products/decathlon/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/decathlon/square-thumbnail/active.webp'),
('igp','IGP','Gift cards','ONLINE',6,array['Accessories']::text[],'https://cdn.myhubble.money/voucher-products/igp/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/igp/square-thumbnail/active.webp'),
('giva-gold-voucher','Giva Gold Voucher','Gift cards','ONLINE_AND_OFFLINE',12,array['Jewellery']::text[],'https://cdn.myhubble.money/voucher-products/giva-gold-voucher/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/giva-gold-voucher/square-thumbnail/active.webp'),
('healthians','Healthians','Gift cards','ONLINE',6,array['Pharmacy']::text[],'https://cdn.myhubble.money/voucher-products/healthians/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/healthians/square-thumbnail/active.webp'),
('ketan-diamonds-gold-jewellery','Ketan Diamonds Gold Jewellery','Gift cards','ONLINE',6,array['Jewellery']::text[],'https://cdn.myhubble.money/voucher-products/ketan-diamonds-gold-jewellery/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/ketan-diamonds-gold-jewellery/square-thumbnail/active.webp'),
('yatrahotelandholiday','Yatra Hotels & Holidays','Gift cards','ONLINE',12,array['Travel And Transport']::text[],'https://cdn.myhubble.money/voucher-products/yatrahotelandholiday/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/yatrahotelandholiday/square-thumbnail/active.webp'),
('levis','Levi''s','Gift cards','OFFLINE',6,array['Offline Brands','Fashion']::text[],'https://cdn.myhubble.money/voucher-products/levis/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/levis/square-thumbnail/active.webp'),
('muthoot-gold-voucher','Muthoot Gold','Gift cards','ONLINE',6,array['Jewellery']::text[],'https://cdn.myhubble.money/voucher-products/muthoot-gold-voucher/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/muthoot-gold-voucher/square-thumbnail/active.webp'),
('paul-and-shark','Paul & Shark-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/paul-and-shark/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/paul-and-shark/square-thumbnail/active.webp'),
('swiggy','Swiggy','Gift cards','ONLINE',6,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/swiggy/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/swiggy/square-thumbnail/active.webp'),
('hidesign','Hidesign','Gift cards','ONLINE_AND_OFFLINE',12,array['Accessories']::text[],'https://cdn.myhubble.money/voucher-products/hidesign/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/hidesign/square-thumbnail/active.webp'),
('finusmart','Finusmart','Gift cards','ONLINE',12,array['Pharmacy']::text[],'https://cdn.myhubble.money/voucher-products/finusmart/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/finusmart/square-thumbnail/active.webp'),
('airinidia_addons','Air India Add-ons','Gift cards','ONLINE',6,array['Travel And Transport']::text[],'https://cdn.myhubble.money/voucher-products/airinidia_addons/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/airinidia_addons/square-thumbnail/active.webp'),
('malabar-jewellery','Malabar Jewellery','Gift cards','ONLINE_AND_OFFLINE',6,array['Diwali Special','Jewellery','Offline Brands']::text[],'https://cdn.myhubble.money/voucher-products/malabar-jewellery/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/malabar-jewellery/square-thumbnail/active.webp'),
('cosmus','Cosmus','Gift cards','ONLINE',6,array['Accessories']::text[],'https://cdn.myhubble.money/voucher-products/cosmus/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/cosmus/square-thumbnail/active.webp'),
('victorias-secret','Victoria''s Secret','Gift cards','OFFLINE',6,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/victorias-secret/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/victorias-secret/square-thumbnail/active.webp'),
('kalyan-gold-coin','Kalyan Gold Coin','Gift cards','OFFLINE',12,array['Jewellery','Offline Brands']::text[],'https://cdn.myhubble.money/voucher-products/kalyan-gold-coin/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/kalyan-gold-coin/square-thumbnail/active.webp'),
('xfused','Xfused','Gift cards','ONLINE',12,array['Beauty','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/xfused/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/xfused/square-thumbnail/active.webp'),
('croma','Croma','Gift cards','ONLINE_AND_OFFLINE',12,array['Electronics','Diwali Special','Rakhi Special']::text[],'https://cdn.myhubble.money/voucher-products/croma/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/croma/square-thumbnail/active.webp'),
('asia-seven-express','Asia Seven Express','Gift cards','OFFLINE',6,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/asia-seven-express/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/asia-seven-express/square-thumbnail/active.webp'),
('wow-china','Wow China','Gift cards','OFFLINE',6,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/wow-china/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/wow-china/square-thumbnail/active.webp'),
('menmoms','Me N Moms','Gift cards','ONLINE',6,array['Kids','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/menmoms/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/menmoms/square-thumbnail/active.webp'),
('brand1','Reliance Trends','Gift cards','OFFLINE',6,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/brand1/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/brand1/square-thumbnail/active.webp'),
('typsybeauty','Typsy Beauty','Gift cards','ONLINE',6,array['Beauty','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/typsybeauty/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/typsybeauty/square-thumbnail/active.webp'),
('titan-minimals','Titan Minimals','Gift cards','OFFLINE',3,array['Watches']::text[],'https://cdn.myhubble.money/voucher-products/titan-minimals/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/titan-minimals/square-thumbnail/active.webp'),
('home-center-offline','Home Center (In store)','Gift cards','OFFLINE',6,array['Offline Brands','Home Decor','Furnishing']::text[],'https://cdn.myhubble.money/voucher-products/home-center-offline/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/home-center-offline/square-thumbnail/active.webp'),
('diesel','DIESEL-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/diesel/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/diesel/square-thumbnail/active.webp'),
('goibibo_generic','Goibibo','Gift cards','ONLINE',12,array['Travel And Transport','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/goibibo_generic/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/goibibo_generic/square-thumbnail/active.webp'),
('world-of-titan','World of Titan','Gift cards','OFFLINE',6,array['Diwali Special','Rakhi Special','Watches']::text[],'https://cdn.myhubble.money/voucher-products/world-of-titan/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/world-of-titan/square-thumbnail/active.webp'),
('photojaanic','Photojaanic','Gift cards','ONLINE',6,array['Accessories']::text[],'https://cdn.myhubble.money/voucher-products/photojaanic/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/photojaanic/square-thumbnail/active.webp'),
('ixigo','Ixigo','Gift cards','ONLINE',3,array['Travel And Transport']::text[],'https://cdn.myhubble.money/voucher-products/ixigo/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/ixigo/square-thumbnail/active.webp'),
('woodland','Woodland','Gift cards','OFFLINE',3,array['Footware','Offline Brands']::text[],'https://cdn.myhubble.money/voucher-products/woodland/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/woodland/square-thumbnail/active.webp'),
('uber','Uber','Gift cards','ONLINE',6,array['Travel And Transport']::text[],'https://cdn.myhubble.money/voucher-products/uber/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/uber/square-thumbnail/active.webp'),
('marriot-spa-2','Marriot Dining','Gift cards','OFFLINE',12,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/marriot-spa-2/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/marriot-spa-2/square-thumbnail/active.webp'),
('zambar','Zambar','Gift cards','OFFLINE',6,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/zambar/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/zambar/square-thumbnail/active.webp'),
('indian-terrian','Indian Terrain','Gift cards','OFFLINE',6,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/indian-terrian/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/indian-terrian/square-thumbnail/active.webp'),
('sandro','Sandro-Luxe Gift Card','Gift cards','OFFLINE',12,'{}'::text[],'https://cdn.myhubble.money/voucher-products/sandro/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/sandro/square-thumbnail/active.webp'),
('tcns-w-egift-cards','W','Gift cards','OFFLINE',6,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/tcns-w-egift-cards/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/tcns-w-egift-cards/square-thumbnail/active.webp'),
('streetfoods-by-punjab-grill','Street Foods By Punjab Grill','Gift cards','OFFLINE',6,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/streetfoods-by-punjab-grill/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/streetfoods-by-punjab-grill/square-thumbnail/active.webp'),
('eatsure2','Sweet Truth','Gift cards','ONLINE',12,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/eatsure2/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/eatsure2/square-thumbnail/active.webp'),
('itc-hotel-fabelle','ITC Hotels Fabelle Chocolates','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/itc-hotel-fabelle/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/itc-hotel-fabelle/square-thumbnail/active.webp'),
('euphoria_silvercoin','Euphoria Silver Coin','Gift cards','ONLINE',6,array['New Brands']::text[],'https://cdn.myhubble.money/voucher-products/euphoria_silvercoin/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/euphoria_silvercoin/square-thumbnail/active.webp'),
('lohono_stays','Lohono Stays','Gift cards','ONLINE',6,array['Hotels','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/lohono_stays/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/lohono_stays/square-thumbnail/active.webp'),
('kalyan-diamond','Kalyan Diamond','Gift cards','OFFLINE',12,array['Jewellery','Offline Brands']::text[],'https://cdn.myhubble.money/voucher-products/kalyan-diamond/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/kalyan-diamond/square-thumbnail/active.webp'),
('candere_goldjwellery','Candere Gold Jewellery','Gift cards','ONLINE',6,array['Jewellery','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/candere_goldjwellery/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/candere_goldjwellery/square-thumbnail/active.webp'),
('archies','Archies','Gift cards','ONLINE_AND_OFFLINE',6,array['Accessories']::text[],'https://cdn.myhubble.money/voucher-products/archies/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/archies/square-thumbnail/active.webp'),
('reliance-jewels','Reliance Jewels','Gift cards','OFFLINE',6,array['Diwali Special','Jewellery','Offline Brands']::text[],'https://cdn.myhubble.money/voucher-products/reliance-jewels/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/reliance-jewels/square-thumbnail/active.webp'),
('milkbasket','Milkbasket','Gift cards','ONLINE',6,array['Grocery','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/milkbasket/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/milkbasket/square-thumbnail/active.webp'),
('tata-cliq','Tata Cliq','Gift cards','ONLINE',12,array['Diwali Special','Fashion']::text[],'https://cdn.myhubble.money/voucher-products/tata-cliq/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/tata-cliq/square-thumbnail/active.webp'),
('pcj-gold-jewellery','PCJ Gold Jewellery','Gift cards','OFFLINE',12,array['Jewellery','Offline Brands']::text[],'https://cdn.myhubble.money/voucher-products/pcj-gold-jewellery/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/pcj-gold-jewellery/square-thumbnail/active.webp'),
('nu-ayurveda','NU Ayurveda','Gift cards','OFFLINE',3,array['Pharmacy']::text[],'https://cdn.myhubble.money/voucher-products/nu-ayurveda/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/nu-ayurveda/square-thumbnail/active.webp'),
('joyalukkaspuregold','Joyalukkas Pure Gold','Gift cards','OFFLINE',12,array['Jewellery']::text[],'https://cdn.myhubble.money/voucher-products/joyalukkaspuregold/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/joyalukkaspuregold/square-thumbnail/active.webp'),
('forever-21','Forever 21','Gift cards','OFFLINE',6,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/forever-21/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/forever-21/square-thumbnail/active.webp'),
('resonate','Resonate','Gift cards','ONLINE',12,array['Accessories']::text[],'https://cdn.myhubble.money/voucher-products/resonate/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/resonate/square-thumbnail/active.webp'),
('apollo','Apollo','Gift cards','ONLINE_AND_OFFLINE',6,array['Pharmacy']::text[],'https://cdn.myhubble.money/voucher-products/apollo/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/apollo/square-thumbnail/active.webp'),
('eatsure3','Lunch Box','Gift cards','ONLINE',12,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/eatsure3/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/eatsure3/square-thumbnail/active.webp'),
('femmella','Femmella','Gift cards','ONLINE',6,array['Hidden Gems','Fashion']::text[],'https://cdn.myhubble.money/voucher-products/femmella/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/femmella/square-thumbnail/active.webp'),
('adidas_kids','Adidas Kids Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/adidas_kids/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/adidas_kids/square-thumbnail/active.webp'),
('duroflex','Duroflex','Gift cards','ONLINE',6,array['Furnishing','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/duroflex/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/duroflex/square-thumbnail/active.webp'),
('titaneyeplus','Titan Eye+','Gift cards','OFFLINE',null,array['Accessories']::text[],'https://cdn.myhubble.money/voucher-products/titaneyeplus/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/titaneyeplus/square-thumbnail/active.webp'),
('rareism','Rareism','Gift cards','ONLINE',6,array['Fashion','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/rareism/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/rareism/square-thumbnail/active.webp'),
('absolute-barbecues','Absolute Barbecues','Gift cards','OFFLINE',12,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/absolute-barbecues/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/absolute-barbecues/square-thumbnail/active.webp'),
('organic-india','Organic India','Gift cards','OFFLINE',6,array['Hidden Gems','Food','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/organic-india/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/organic-india/square-thumbnail/active.webp'),
('tods','Tods Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/tods/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/tods/square-thumbnail/active.webp'),
('tinder','Tinder','Gift cards','ONLINE',6,array['New Brands']::text[],'https://cdn.myhubble.money/voucher-products/tinder/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/tinder/square-thumbnail/active.webp'),
('pret_a_manger','Pret A Manger-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/pret_a_manger/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/pret_a_manger/square-thumbnail/active.webp'),
('oh-calcutta','Oh! Calcutta','Gift cards','OFFLINE',3,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/oh-calcutta/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/oh-calcutta/square-thumbnail/active.webp'),
('ea7','EA7','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/ea7/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/ea7/square-thumbnail/active.webp'),
('french_accent','French Accent','Gift cards','ONLINE',6,array['Fashion','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/french_accent/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/french_accent/square-thumbnail/active.webp'),
('chicoo','Chicco','Gift cards','OFFLINE',12,array['Kids','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/chicoo/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/chicoo/square-thumbnail/active.webp'),
('jagadamba-pearls','Sri Jagdamba Pearls','Gift cards','ONLINE',12,array['Jewellery']::text[],'https://cdn.myhubble.money/voucher-products/jagadamba-pearls/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/jagadamba-pearls/square-thumbnail/active.webp'),
('soulflower','Soulflower','Gift cards','ONLINE',6,array['Beauty','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/soulflower/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/soulflower/square-thumbnail/active.webp'),
('funblock','Funblock','Gift cards','OFFLINE',6,array['Entertainment']::text[],'https://cdn.myhubble.money/voucher-products/funblock/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/funblock/square-thumbnail/active.webp'),
('the-raymond-shop','The Raymond Shop','Gift cards','OFFLINE',6,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/the-raymond-shop/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/the-raymond-shop/square-thumbnail/active.webp'),
('muji','Muji Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/muji/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/muji/square-thumbnail/active.webp'),
('xbox_game_core','Xbox Essential Game Pass','Gift cards','ONLINE',null,array['Gaming','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/xbox_game_core/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/xbox_game_core/square-thumbnail/active.webp'),
('redbus','Redbus','Gift cards','ONLINE',12,array['Travel And Transport','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/redbus/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/redbus/square-thumbnail/active.webp'),
('westside','Westside','Gift cards','OFFLINE',12,array['Offline Brands','Fashion']::text[],'https://cdn.myhubble.money/voucher-products/westside/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/westside/square-thumbnail/active.webp'),
('bath-and-body-works','Bath & Body Works','Gift cards','OFFLINE',6,array['Beauty']::text[],'https://cdn.myhubble.money/voucher-products/bath-and-body-works/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/bath-and-body-works/square-thumbnail/active.webp'),
('reliance-smart-point','Reliance Smart Point','Gift cards','OFFLINE',6,array['Grocery']::text[],'https://cdn.myhubble.money/voucher-products/reliance-smart-point/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/reliance-smart-point/square-thumbnail/active.webp'),
('tory_burch','Tory Burch-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/tory_burch/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/tory_burch/square-thumbnail/active.webp'),
('ornaz','Ornaz','Gift cards','ONLINE',12,array['Jewellery','Offline Brands']::text[],'https://cdn.myhubble.money/voucher-products/ornaz/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/ornaz/square-thumbnail/active.webp'),
('eatsure4','The Good Bowl','Gift cards','ONLINE',12,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/eatsure4/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/eatsure4/square-thumbnail/active.webp'),
('steve-madden','Steve Madden-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury','Footware']::text[],'https://cdn.myhubble.money/voucher-products/steve-madden/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/steve-madden/square-thumbnail/active.webp'),
('sonyliv','SonyLiv','Gift cards','ONLINE',6,array['OTT','Hot Deals','Entertainment']::text[],'https://cdn.myhubble.money/voucher-products/sonyliv/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/sonyliv/square-thumbnail/active.webp'),
('xbox_ultimate','Xbox Ultimate Game Pass','Gift cards','ONLINE',null,array['Gaming','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/xbox_ultimate/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/xbox_ultimate/square-thumbnail/active.webp'),
('lifestyle-offline','Lifestyle (In store)','Gift cards','OFFLINE',12,array['Offline Brands','Fashion']::text[],'https://cdn.myhubble.money/voucher-products/lifestyle-offline/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/lifestyle-offline/square-thumbnail/active.webp'),
('scotch-and-soda','Scotch & Soda-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/scotch-and-soda/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/scotch-and-soda/square-thumbnail/active.webp'),
('zomato-fixed','Zomato Fixed','Gift cards','ONLINE',12,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/zomato-fixed/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/zomato-fixed/square-thumbnail/active.webp'),
('shilhaandara','Shilhaandara','Gift cards','OFFLINE',6,array['Hotels']::text[],'https://cdn.myhubble.money/voucher-products/shilhaandara/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/shilhaandara/square-thumbnail/active.webp'),
('taj-experiences','Taj Experiences','Gift cards','OFFLINE',12,array['Hotels']::text[],'https://cdn.myhubble.money/voucher-products/taj-experiences/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/taj-experiences/square-thumbnail/active.webp'),
('assembly','Assembly','Gift cards','ONLINE',6,array['Hidden Gems','Accessories']::text[],'https://cdn.myhubble.money/voucher-products/assembly/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/assembly/square-thumbnail/active.webp'),
('adventra','Adventra Sports','Gift cards','ONLINE',6,array['Fitness','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/adventra/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/adventra/square-thumbnail/active.webp'),
('cleartrip-hotel','ClearTrip Hotel','Gift cards','ONLINE',12,array['Travel And Transport','Hotels','Hot Deals']::text[],'https://cdn.myhubble.money/voucher-products/cleartrip-hotel/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/cleartrip-hotel/square-thumbnail/active.webp'),
('ikea','IKEA','Gift cards','ONLINE_AND_OFFLINE',12,array['Offline Brands','Hot Deals','Furnishing']::text[],'https://cdn.myhubble.money/voucher-products/ikea/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/ikea/square-thumbnail/active.webp'),
('freshmenu','FreshMenu','Gift cards','ONLINE',12,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/freshmenu/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/freshmenu/square-thumbnail/active.webp'),
('superbottoms','Superbottoms','Gift cards','ONLINE',6,array['Kids']::text[],'https://cdn.myhubble.money/voucher-products/superbottoms/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/superbottoms/square-thumbnail/active.webp'),
('veridicus','Veridicus','Gift cards','ONLINE',3,array['Pharmacy']::text[],'https://cdn.myhubble.money/voucher-products/veridicus/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/veridicus/square-thumbnail/active.webp'),
('bear_house','Bear House','Gift cards','ONLINE',6,array['Fashion','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/bear_house/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/bear_house/square-thumbnail/active.webp'),
('things2do','Things2Do','Gift cards','ONLINE',6,array['Entertainment']::text[],'https://cdn.myhubble.money/voucher-products/things2do/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/things2do/square-thumbnail/active.webp'),
('kama-ayurveda','Kama Ayurveda','Gift cards','OFFLINE',6,array['Beauty']::text[],'https://cdn.myhubble.money/voucher-products/kama-ayurveda/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/kama-ayurveda/square-thumbnail/active.webp'),
('amazon','Amazon Shopping','Gift cards','ONLINE',12,array['Electronics','Diwali Special','One Stop Shops']::text[],'https://cdn.myhubble.money/voucher-products/amazon/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/amazon/square-thumbnail/active.webp'),
('aurelia','Aurelia','Gift cards','OFFLINE',6,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/aurelia/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/aurelia/square-thumbnail/active.webp'),
('pottery_barn','Pottery Barn Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/pottery_barn/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/pottery_barn/square-thumbnail/active.webp'),
('charles-and-keith','Charles & Keith','Gift cards','OFFLINE',6,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/charles-and-keith/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/charles-and-keith/square-thumbnail/active.webp'),
('relaxo','Relaxo','Gift cards','OFFLINE',3,array['Footware','Offline Brands']::text[],'https://cdn.myhubble.money/voucher-products/relaxo/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/relaxo/square-thumbnail/active.webp'),
('balenciaga','Balenciaga Luxe Gift Card','Gift cards','OFFLINE',12,'{}'::text[],'https://cdn.myhubble.money/voucher-products/balenciaga/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/balenciaga/square-thumbnail/active.webp'),
('hamleys','Hamleys-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury','Kids','Offline Brands']::text[],'https://cdn.myhubble.money/voucher-products/hamleys/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/hamleys/square-thumbnail/active.webp'),
('time-zone','TimeZone','Gift cards','OFFLINE',2,array['Entertainment']::text[],'https://cdn.myhubble.money/voucher-products/time-zone/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/time-zone/square-thumbnail/active.webp'),
('thalaiva_biryani','Thalaiva Biryani','Gift cards','ONLINE',12,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/thalaiva_biryani/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/thalaiva_biryani/square-thumbnail/active.webp'),
('caratlane','CaratLane','Gift cards','ONLINE_AND_OFFLINE',12,array['Jewellery','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/caratlane/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/caratlane/square-thumbnail/active.webp'),
('the_biryani_life','The Biryani Life','Gift cards','ONLINE',12,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/the_biryani_life/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/the_biryani_life/square-thumbnail/active.webp'),
('faasos','Faasos','Gift cards','ONLINE',12,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/faasos/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/faasos/square-thumbnail/active.webp'),
('razer_gold','Razer Gold','Gift cards','ONLINE',12,array['Gaming']::text[],'https://cdn.myhubble.money/voucher-products/razer_gold/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/razer_gold/square-thumbnail/active.webp'),
('tego','TEGO','Gift cards','ONLINE',6,array['Fitness']::text[],'https://cdn.myhubble.money/voucher-products/tego/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/tego/square-thumbnail/active.webp'),
('milton','Milton','Gift cards','ONLINE',12,array['Accessories']::text[],'https://cdn.myhubble.money/voucher-products/milton/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/milton/square-thumbnail/active.webp'),
('cafe-delhi-heights','Cafe Delhi Heights','Gift cards','OFFLINE',6,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/cafe-delhi-heights/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/cafe-delhi-heights/square-thumbnail/active.webp'),
('nintendo','Nintendo','Gift cards','ONLINE',6,array['Gaming','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/nintendo/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/nintendo/square-thumbnail/active.webp'),
('hugo-boss','Hugo Boss-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/hugo-boss/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/hugo-boss/square-thumbnail/active.webp'),
('shiv-naresh','Shiv Naresh','Gift cards','ONLINE',6,array['Fitness']::text[],'https://cdn.myhubble.money/voucher-products/shiv-naresh/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/shiv-naresh/square-thumbnail/active.webp'),
('tripxoxo','tripXOXO','Gift cards','ONLINE',12,array['Travel And Transport','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/tripxoxo/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/tripxoxo/square-thumbnail/active.webp'),
('giva_men','GIVA Jewellery Men','Gift cards','ONLINE_AND_OFFLINE',6,array['Jewellery','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/giva_men/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/giva_men/square-thumbnail/active.webp'),
('rowan','Rowan Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/rowan/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/rowan/square-thumbnail/active.webp'),
('vaango','Vaango','Gift cards','OFFLINE',6,array['Food','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/vaango/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/vaango/square-thumbnail/active.webp'),
('third-wave-coffee','Third Wave Coffee','Gift cards','ONLINE',6,array['Offline Brands','Food','Emerging Brands']::text[],'https://cdn.myhubble.money/voucher-products/third-wave-coffee/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/third-wave-coffee/square-thumbnail/active.webp'),
('crossword','Crossword','Gift cards','ONLINE_AND_OFFLINE',12,array['Accessories']::text[],'https://cdn.myhubble.money/voucher-products/crossword/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/crossword/square-thumbnail/active.webp'),
('honest_bowl','Honest Bowl','Gift cards','ONLINE',12,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/honest_bowl/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/honest_bowl/square-thumbnail/active.webp'),
('shopy-vision','Shopy Vision','Gift cards','ONLINE',12,array['Electronics']::text[],'https://cdn.myhubble.money/voucher-products/shopy-vision/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/shopy-vision/square-thumbnail/active.webp'),
('urban_space','Urban Space','Gift cards','ONLINE',6,array['Furnishing','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/urban_space/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/urban_space/square-thumbnail/active.webp'),
('charles_tyrwhitt','Charles Tyrwhitt Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/charles_tyrwhitt/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/charles_tyrwhitt/square-thumbnail/active.webp'),
('fastrack_bags','Fastrack Bags','Gift cards','OFFLINE',6,array['Fashion','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/fastrack_bags/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/fastrack_bags/square-thumbnail/active.webp'),
('muro','Muro','Gift cards','OFFLINE',12,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/muro/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/muro/square-thumbnail/active.webp'),
('easybuy','easybuy','Gift cards','OFFLINE',6,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/easybuy/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/easybuy/square-thumbnail/active.webp'),
('myupchar-medicines','myUpchar Medicines','Gift cards','ONLINE',3,array['Pharmacy']::text[],'https://cdn.myhubble.money/voucher-products/myupchar-medicines/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/myupchar-medicines/square-thumbnail/active.webp'),
('times-prime','Times Prime Lite','Memberships','ONLINE',6,'{}'::text[],'https://cdn.myhubble.money/voucher-products/times-prime/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/times-prime/square-thumbnail/active.webp'),
('air-india','Air India','Gift cards','ONLINE',12,array['Travel And Transport']::text[],'https://cdn.myhubble.money/voucher-products/air-india/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/air-india/square-thumbnail/active.webp'),
('yyoumee','YouMee','Gift cards','OFFLINE',6,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/yyoumee/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/yyoumee/square-thumbnail/active.webp'),
('hunkemoller','Hunkemoller','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/hunkemoller/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/hunkemoller/square-thumbnail/active.webp'),
('style_bazaar','Style Bazaar','Gift cards','OFFLINE',6,array['Fashion','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/style_bazaar/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/style_bazaar/square-thumbnail/active.webp'),
('dune-london','Dune London-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury','Footware']::text[],'https://cdn.myhubble.money/voucher-products/dune-london/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/dune-london/square-thumbnail/active.webp'),
('maje','Maje Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/maje/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/maje/square-thumbnail/active.webp'),
('canali','Canali-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/canali/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/canali/square-thumbnail/active.webp'),
('ak_ok','AK OK Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/ak_ok/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/ak_ok/square-thumbnail/active.webp'),
('easydiner','EazyDiner','Memberships','ONLINE',3,'{}'::text[],'https://cdn.myhubble.money/voucher-products/easydiner/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/easydiner/square-thumbnail/active.webp'),
('glam-studios','Glam Studio','Gift cards','OFFLINE',6,array['Beauty']::text[],'https://cdn.myhubble.money/voucher-products/glam-studios/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/glam-studios/square-thumbnail/active.webp'),
('wonderchef','Wonderchef','Gift cards','ONLINE',12,array['Accessories']::text[],'https://cdn.myhubble.money/voucher-products/wonderchef/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/wonderchef/square-thumbnail/active.webp'),
('wildcraft','Wildcraft','Gift cards','OFFLINE',6,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/wildcraft/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/wildcraft/square-thumbnail/active.webp'),
('auric','Auric','Gift cards','ONLINE',6,array['Pharmacy']::text[],'https://cdn.myhubble.money/voucher-products/auric/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/auric/square-thumbnail/active.webp'),
('hotstar','JioHotstar','Subscriptions','ONLINE',3,'{}'::text[],'https://cdn.myhubble.money/voucher-products/hotstar/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/hotstar/square-thumbnail/active.webp'),
('himalaya','Himalaya','Gift cards','OFFLINE',12,array['Beauty','Offline Brands']::text[],'https://cdn.myhubble.money/voucher-products/himalaya/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/himalaya/square-thumbnail/active.webp'),
('hammer','Hammer','Gift cards','ONLINE',6,array['Electronics']::text[],'https://cdn.myhubble.money/voucher-products/hammer/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/hammer/square-thumbnail/active.webp'),
('fab-hotels','Fab Hotels','Gift cards','ONLINE',6,array['Diwali Special','Hotels']::text[],'https://cdn.myhubble.money/voucher-products/fab-hotels/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/fab-hotels/square-thumbnail/active.webp'),
('pronto','Pronto','Gift cards','ONLINE',6,array['New Brands']::text[],'https://cdn.myhubble.money/voucher-products/pronto/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/pronto/square-thumbnail/active.webp'),
('the-man-company','The Man Company','Gift cards','ONLINE',6,array['Beauty']::text[],'https://cdn.myhubble.money/voucher-products/the-man-company/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/the-man-company/square-thumbnail/active.webp'),
('powersutra','Powersutra','Gift cards','ONLINE',12,array['Fashion','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/powersutra/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/powersutra/square-thumbnail/active.webp'),
('prestige-smart-kitchen','Prestige','Gift cards','ONLINE_AND_OFFLINE',6,array['Accessories']::text[],'https://cdn.myhubble.money/voucher-products/prestige-smart-kitchen/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/prestige-smart-kitchen/square-thumbnail/active.webp'),
('liberty_shoes','Liberty Shoes','Gift cards','OFFLINE',6,array['Footware','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/liberty_shoes/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/liberty_shoes/square-thumbnail/active.webp'),
('sunglass_hut','Sunglass Hut','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/sunglass_hut/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/sunglass_hut/square-thumbnail/active.webp'),
('ovenstory','Ovenstory','Gift cards','ONLINE',12,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/ovenstory/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/ovenstory/square-thumbnail/active.webp'),
('mainland-china','Mainland China','Gift cards','OFFLINE',3,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/mainland-china/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/mainland-china/square-thumbnail/active.webp'),
('lulu_fashion','Lulu Fashion Store','Gift cards','OFFLINE',12,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/lulu_fashion/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/lulu_fashion/square-thumbnail/active.webp'),
('louis-philippe','Louis Philippe','Gift cards','OFFLINE',12,array['Offline Brands','Fashion']::text[],'https://cdn.myhubble.money/voucher-products/louis-philippe/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/louis-philippe/square-thumbnail/active.webp'),
('nykaa-luxe','Nykaa LUXE','Gift cards','ONLINE_AND_OFFLINE',12,array['Luxury','Fashion']::text[],'https://cdn.myhubble.money/voucher-products/nykaa-luxe/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/nykaa-luxe/square-thumbnail/active.webp'),
('mpj_jwellers','MPJ jewellery','Gift cards','OFFLINE',3,array['Jewellery','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/mpj_jwellers/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/mpj_jwellers/square-thumbnail/active.webp'),
('giorgio-armani','Giorgio Armani-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/giorgio-armani/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/giorgio-armani/square-thumbnail/active.webp'),
('rare_rabit','Rare Rabbit','Gift cards','ONLINE_AND_OFFLINE',9,array['Fashion','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/rare_rabit/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/rare_rabit/square-thumbnail/active.webp'),
('haute_sauce','Haute Sauce','Gift cards','ONLINE',6,array['Fashion','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/haute_sauce/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/haute_sauce/square-thumbnail/active.webp'),
('next','NEXT','Gift cards','OFFLINE',6,array['Fashion','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/next/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/next/square-thumbnail/active.webp'),
('polar-bear','Polar bear','Gift cards','OFFLINE',12,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/polar-bear/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/polar-bear/square-thumbnail/active.webp'),
('pizzahutoffline','Pizza Hut (Offline)','Gift cards','OFFLINE',6,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/pizzahutoffline/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/pizzahutoffline/square-thumbnail/active.webp'),
('mmtbus','MakeMyTrip Bus','Gift cards','ONLINE',12,array['Travel And Transport']::text[],'https://cdn.myhubble.money/voucher-products/mmtbus/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/mmtbus/square-thumbnail/active.webp'),
('call-it-spring','Call It Spring','Gift cards','OFFLINE',6,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/call-it-spring/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/call-it-spring/square-thumbnail/active.webp'),
('indriya','INDRIYA','Gift cards','OFFLINE',7,array['Jewellery','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/indriya/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/indriya/square-thumbnail/active.webp'),
('bally','Bally-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury','Footware']::text[],'https://cdn.myhubble.money/voucher-products/bally/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/bally/square-thumbnail/active.webp'),
('columbia','Columbia','Gift cards','ONLINE',6,array['Fashion','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/columbia/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/columbia/square-thumbnail/active.webp'),
('hopscotch','Hopscotch','Gift cards','ONLINE',12,array['Kids','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/hopscotch/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/hopscotch/square-thumbnail/active.webp'),
('inglot','Inglot','Gift cards','OFFLINE',6,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/inglot/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/inglot/square-thumbnail/active.webp'),
('cordelia','Cordelia','Gift cards','ONLINE',6,array['Travel And Transport','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/cordelia/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/cordelia/square-thumbnail/active.webp'),
('donatekart','Donatekart','Gift cards','ONLINE',12,'{}'::text[],'https://cdn.myhubble.money/voucher-products/donatekart/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/donatekart/square-thumbnail/active.webp'),
('linen-club','Linen Club','Gift cards','OFFLINE',12,array['Fashion']::text[],'https://cdn.myhubble.money/voucher-products/linen-club/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/linen-club/square-thumbnail/active.webp'),
('mia','Mia','Gift cards','OFFLINE',6,array['Jewellery']::text[],'https://cdn.myhubble.money/voucher-products/mia/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/mia/square-thumbnail/active.webp'),
('lionsgate_play','Lionsgate Play','Gift cards','ONLINE',6,array['Entertainment','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/lionsgate_play/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/lionsgate_play/square-thumbnail/active.webp'),
('whatsup_wellness','What''s Up Wellness','Gift cards','ONLINE',6,array['Pharmacy','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/whatsup_wellness/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/whatsup_wellness/square-thumbnail/active.webp'),
('satya-paul','Satya Paul-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/satya-paul/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/satya-paul/square-thumbnail/active.webp'),
('tgi-fridays','TGI Friday''s','Gift cards','OFFLINE',6,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/tgi-fridays/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/tgi-fridays/square-thumbnail/active.webp'),
('gobaby_travel','GoBaby Travel','Gift cards','ONLINE',1,array['Travel And Transport']::text[],'https://cdn.myhubble.money/voucher-products/gobaby_travel/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/gobaby_travel/square-thumbnail/active.webp'),
('ritu_kumar','Ritu Kumar-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/ritu_kumar/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/ritu_kumar/square-thumbnail/active.webp'),
('porter','Porter','Gift cards','ONLINE',6,array['New Brands']::text[],'https://cdn.myhubble.money/voucher-products/porter/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/porter/square-thumbnail/active.webp'),
('pcj-gold-coin-jewellery','PCJ Gold Coin Jewellery','Gift cards','OFFLINE',6,array['Jewellery','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/pcj-gold-coin-jewellery/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/pcj-gold-coin-jewellery/square-thumbnail/active.webp'),
('paul-smith','Paul Smith','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/paul-smith/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/paul-smith/square-thumbnail/active.webp'),
('wellbeing_nutrients','Wellbeing Nutrition','Gift cards','ONLINE',6,array['New Brands']::text[],'https://cdn.myhubble.money/voucher-products/wellbeing_nutrients/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/wellbeing_nutrients/square-thumbnail/active.webp'),
('punjab-grill','Punjab Grill','Gift cards','OFFLINE',6,array['Food']::text[],'https://cdn.myhubble.money/voucher-products/punjab-grill/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/punjab-grill/square-thumbnail/active.webp'),
('klook_1','Klook','Gift cards','ONLINE',6,array['Travel And Transport','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/klook_1/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/klook_1/square-thumbnail/active.webp'),
('hoora','Hoora','Gift cards','ONLINE',6,array['New Brands']::text[],'https://cdn.myhubble.money/voucher-products/hoora/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/hoora/square-thumbnail/active.webp'),
('birkenstock','Birkenstock','Gift cards','ONLINE',12,array['Footware','Emerging Brands']::text[],'https://cdn.myhubble.money/voucher-products/birkenstock/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/birkenstock/square-thumbnail/active.webp'),
('villeroy-and-boch','Villeroy & Boch-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury','Home Decor']::text[],'https://cdn.myhubble.money/voucher-products/villeroy-and-boch/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/villeroy-and-boch/square-thumbnail/active.webp'),
('reliancesmart_test1','Reliance Smart','Gift cards','OFFLINE',6,'{}'::text[],'https://cdn.myhubble.money/voucher-products/reliancesmart_test1/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/reliancesmart_test1/square-thumbnail/active.webp'),
('exitlag','ExitLag','Gift cards','ONLINE',6,array['Gaming','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/exitlag/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/exitlag/square-thumbnail/active.webp'),
('lawrence-and-mayo','Lawrence & Mayo','Gift cards','OFFLINE',6,array['Accessories']::text[],'https://cdn.myhubble.money/voucher-products/lawrence-and-mayo/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/lawrence-and-mayo/square-thumbnail/active.webp'),
('frido','Frido','Gift cards','ONLINE',6,array['Hidden Gems','Accessories']::text[],'https://cdn.myhubble.money/voucher-products/frido/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/frido/square-thumbnail/active.webp'),
('tasva','Tasva','Gift cards','OFFLINE',6,array['Fashion','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/tasva/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/tasva/square-thumbnail/active.webp'),
('district_1','District','Gift cards','ONLINE',12,array['Entertainment']::text[],'https://cdn.myhubble.money/voucher-products/district_1/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/district_1/square-thumbnail/active.webp'),
('tridom','Tridom','Gift cards','OFFLINE',6,array['Entertainment']::text[],'https://cdn.myhubble.money/voucher-products/tridom/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/tridom/square-thumbnail/active.webp'),
('cello','Cello','Gift cards','ONLINE',12,array['Accessories']::text[],'https://cdn.myhubble.money/voucher-products/cello/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/cello/square-thumbnail/active.webp'),
('hush-puppies','Hush Puppies','Gift cards','OFFLINE',6,array['Footware','Offline Brands']::text[],'https://cdn.myhubble.money/voucher-products/hush-puppies/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/hush-puppies/square-thumbnail/active.webp'),
('marks-and-spencer','Marks & Spencer','Gift cards','OFFLINE',12,array['Offline Brands','Fashion']::text[],'https://cdn.myhubble.money/voucher-products/marks-and-spencer/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/marks-and-spencer/square-thumbnail/active.webp'),
('bodycraft','BodyCraft','Gift cards','OFFLINE',6,array['Beauty']::text[],'https://cdn.myhubble.money/voucher-products/bodycraft/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/bodycraft/square-thumbnail/active.webp'),
('malabar-gold-coin','Malabar Gold Coin','Gift cards','ONLINE_AND_OFFLINE',6,array['Jewellery','Offline Brands']::text[],'https://cdn.myhubble.money/voucher-products/malabar-gold-coin/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/malabar-gold-coin/square-thumbnail/active.webp'),
('candere_diamondjwellery','Candere Diamond Jewellery','Gift cards','ONLINE',6,array['Jewellery','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/candere_diamondjwellery/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/candere_diamondjwellery/square-thumbnail/active.webp'),
('west_elm','West Elm Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/west_elm/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/west_elm/square-thumbnail/active.webp'),
('g-star-raw','G-Star Raw','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/g-star-raw/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/g-star-raw/square-thumbnail/active.webp'),
('shiva_organic','Shiva Organic','Gift cards','ONLINE',6,array['New Brands']::text[],'https://cdn.myhubble.money/voucher-products/shiva_organic/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/shiva_organic/square-thumbnail/active.webp'),
('siri-nature-roost','Siri Nature Roost','Gift cards','OFFLINE',6,array['Hotels']::text[],'https://cdn.myhubble.money/voucher-products/siri-nature-roost/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/siri-nature-roost/square-thumbnail/active.webp'),
('funcity','Funcity','Gift cards','ONLINE',6,array['Entertainment']::text[],'https://cdn.myhubble.money/voucher-products/funcity/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/funcity/square-thumbnail/active.webp'),
('mothercare','Mothercare-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury','Kids']::text[],'https://cdn.myhubble.money/voucher-products/mothercare/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/mothercare/square-thumbnail/active.webp'),
('gas-jeans','Gas-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/gas-jeans/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/gas-jeans/square-thumbnail/active.webp'),
('abraham_and_thakore','Abraham & Thakore Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury']::text[],'https://cdn.myhubble.money/voucher-products/abraham_and_thakore/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/abraham_and_thakore/square-thumbnail/active.webp'),
('kate-spade','Kate Spade-Luxe Gift Card','Gift cards','OFFLINE',12,array['Luxury','Hand Bags']::text[],'https://cdn.myhubble.money/voucher-products/kate-spade/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/kate-spade/square-thumbnail/active.webp'),
('jhari-eco-stay','Jhari Eco Stay','Gift cards','OFFLINE',6,array['Hotels']::text[],'https://cdn.myhubble.money/voucher-products/jhari-eco-stay/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/jhari-eco-stay/square-thumbnail/active.webp'),
('nua_woman','Nua Women','Gift cards','ONLINE',6,array['Beauty','New Brands']::text[],'https://cdn.myhubble.money/voucher-products/nua_woman/square-logo/active.webp','https://cdn.myhubble.money/voucher-products/nua_woman/square-thumbnail/active.webp')
on conflict (id) do nothing;  -- V4 (30 Nov): first fill only. After that Hubble sync / export import keeps brands up to date

insert into public.pp_gift_offers(vendor,vendor_brand_id,brand_id,buy_disc,denom_type,min_value,max_value,denoms) values
('hubble','01HGDE4HFKKZ2X5X6TX7GFXN32','machaan',11,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01KNC56YJMVPMCDEGK5MC2HRSV','zoom_car',7,'FIXED',500,5000,array[500,1000,2500,5000]::int[]),
('hubble','01GMAWDQS384CX0GAEPN01V3QE','pvr',18,'FLEXIBLE',100,5000,'{}'::int[]),
('hubble','01KDAVEBFV96HD25DA4QGTCM56','snitch',6.5,'FIXED',500,10000,array[500,1000,2000,2500,5000,7500,10000]::int[]),
('hubble','01JHJ4EXWZNXRF7CFN3HHKP0CE','pegion',8,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01HGATGBDY87ZN36BXACWW97MN','planetfashion',4,'FLEXIBLE',500,50000,'{}'::int[]),
('hubble','01H9HZPTDJPYNWRPX0Q0K6ER6F','spar',4.5,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01HKYV7K6X29Y80070AW8FVAD3','unipin-e-gift',6,'FIXED',75,7500,array[75,500,1900,2500,3800,7500]::int[]),
('hubble','01HEE01AX4NSP7XF0C30F5HJMX','itc-hotels',8.25,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01HGDE4GY1126XQF69RDWGCJ5C','freecultr',19,'FIXED',500,1000,array[500,1000]::int[]),
('hubble','01HG8M35TF6A76KRZ71BR6YBCD','bikanervala',13,'FIXED',500,5000,array[500,1000,5000]::int[]),
('hubble','01KG4VH32A2Y98Q79HQR9EKE9N','instafab_plus',8,'FIXED',500,2000,array[500,1000,2000]::int[]),
('hubble','01K1APG41GAZ3EB4ME2DHCF6S1','cinepolis',26,'FIXED',100,10000,array[100,200,500,1000,1500,2000,2500,3000,5000]::int[]),
('hubble','01KV2DKJ5NN01P9B8G6PGGXXSQ','naturals',17,'FIXED',10000,20000,array[10000,20000]::int[]),
('hubble','01HGDE4G3ZHNBJM8C58V6J06N4','costa-coffee',8,'FIXED',250,2000,array[250,500,1000,2000]::int[]),
('hubble','01GN6RVQDM8PR9V459Y9TBY2AT','bookmyshow',3,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01K1QZRGG7Y2PF3H2CPGAHPHXM','nat-habit',14,'FIXED',500,2000,array[500,1000,2000]::int[]),
('hubble','01KJ2TFE2VWWY7K0NBEZZG0PMC','dabba_co',11,'FIXED',500,2000,array[500,1000,1500,2000]::int[]),
('hubble','01KK3SSJEHJZZ42DCJEDJ88P5T','miraggio',12,'FLEXIBLE',500,10000,'{}'::int[]),
('hubble','01HKYV7J2J0X3HYTR847KKXGYF','pcj-diamond-jewellery',2.5,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01JSY2RXM85D5A6H4DGEEC42R8','tira',6,'FLEXIBLE',500,10000,'{}'::int[]),
('hubble','01KXX7QKQ7H596FKT0TNQNK0AA','rainbow_6mobile',9,'FIXED',295,1199,array[295,579,1199]::int[]),
('hubble','01HGDE4M08FPFJRVDWHPZQ018Q','sweet-bengal',11,'FIXED',250,5000,array[250,500,1000,2000,5000]::int[]),
('hubble','01M43XRW55M7XBRBMJE76P5P6J','new_balance',5.85,'FIXED',500,10000,array[1000,2000,3000,5000,7500,10000]::int[]),
('hubble','01H6H8CJR498FA8NSDDARZW15X','natures-basket',1,'FLEXIBLE',500,50000,'{}'::int[]),
('hubble','01KV3CJ2YGA364NEV6S0JZY7K5','playo',5.5,'FIXED',250,5000,array[250,500,1000,2000,5000]::int[]),
('hubble','01HEMYMRN6GQMKN11R7NMWDDRB','behrouz-biryani',8,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01GXTA1DK09MWEHKRHT5K53CYF','forever-new',8,'FLEXIBLE',500,10000,'{}'::int[]),
('hubble','01H260T8SKJMRQCTCGTEYJ3AF9','max-fashion-online',9,'FIXED',500,5000,array[500,1500,2000,3000,5000]::int[]),
('hubble','01M2Q35W8KHJS803M26WMDQ3MA','blossom_extracts',13,'FIXED',500,1000,array[500,1000]::int[]),
('hubble','01HKYV7K5ENR1KBXZT42ZJ41WJ','trends-footwear',5.77,'FIXED',500,9999,array[500,1000,1500,2000,2500,5000,7500,9999]::int[]),
('hubble','01M6BQ75C1CFPZ20970XX5V213','urban_company',4,'FLEXIBLE',150,10000,'{}'::int[]),
('hubble','01HZQ0TFVQT2DVP57BBVHDSDHY','live-mint',65,'FIXED',2949,2949,array[2949]::int[]),
('hubble','01HEDYKNAS3BAB11EEA3AT5P6H','eatsure1',8,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01KN46TYA20K73N1M0GHFDDCV4','xbox_premium',7,'FIXED',699,2099,array[699,2099]::int[]),
('hubble','01M3HVZCS9EK846AJJE85J7RDT','axora',8,'FIXED',500,100000,array[500,1000,2000,3000,4000,7500,10000,50000,100000]::int[]),
('hubble','01KNBNSRHQTD95PE35K33R8NWC','matrix',12,'FIXED',500,1000,array[500,1000]::int[]),
('hubble','01JXWHWSJ3JGZTASCHSSM20B63','shellfuel',2,'FIXED',100,2000,array[100,500,1000,2000]::int[]),
('hubble','01KMJBK9KVM0D1P3K1VYAWDSFA','versace',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01KR1372P40VTGZTVXKMDYYD5F','timesprime_prive',46,'FIXED',3999,3999,array[3999]::int[]),
('hubble','01KEKYE0TFK2Y9RVCETHCZJG2S','apollo-diagnostics',14,'FIXED',1000,1000,array[1000]::int[]),
('hubble','01GMAW9HTBB70C8WQQTHW6R8SR','myntra',4,'FLEXIBLE',10,10000,'{}'::int[]),
('hubble','01HGATG6SYD77WPMY9HVCV06WX','dpauls',7.5,'FIXED',1000,10000,array[1000,2000,5000,10000]::int[]),
('hubble','01H25JNT8Q5KBRPWZC1YK4T9QM','home-center-online',7,'FIXED',1000,3000,array[1000,2000,3000,5000]::int[]),
('hubble','01K9C3B3N4Z651EKQ4D2K03NZB','appleresller',4.25,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01GMMP2VYWVK9GC9XK790Q5Y7X','blue-tokai',13,'FIXED',100,2000,array[100,250,500,1000,2000]::int[]),
('hubble','01HKYV7HPR8SSEKKXPV1HP5Z9K','jos-alukkas-coin',1.25,'FLEXIBLE',500,50000,'{}'::int[]),
('hubble','01HYN8R8HB1E22FV3CM2AM68KV','soch',13,'FLEXIBLE',500,10000,'{}'::int[]),
('hubble','01H8BSTFV86V4NT3R8NWZ1SE9R','tumi',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01HGATGAXK83THACRS7SRMBCDT','lulu-hypermarket',2,'FLEXIBLE',500,10000,'{}'::int[]),
('hubble','01HGATG5S35NMPWC44R13GJQ35','cafe-coffee-day',12,'FLEXIBLE',500,5000,'{}'::int[]),
('hubble','01HKYV7GY1WZ5X4XHSCTHAW6BT','candere-gold-coin',0.3,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01JAT1K3Y5MRY65RKGR4F9R69D','zepto',1,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01HER1ZJDBP0W7MCWZXTTCNECY','american-eagle',2,'FIXED',500,9999,array[500,1000,1500,2000,2500,3000,5000,7500,9999]::int[]),
('hubble','01H9HVS489JQX6J324606MX0PK','ratnadeep',4,'FLEXIBLE',500,50000,'{}'::int[]),
('hubble','01KGYTGV4XHEGVAWN6AVEAN7FK','tim_hortons',7,'FIXED',1000,1000,array[1000]::int[]),
('hubble','01JY18WTYDBTDZS06RR30QKQZY','zomato',4,'FLEXIBLE',1001,10000,'{}'::int[]),
('hubble','01KGM63VWCYAPZYSQD7AE9KZ20','neemans',6,'FIXED',500,2000,array[500,1000,2000]::int[]),
('hubble','01GMMNJECTDZAG2YS61K58HVG8','flipkart',2,'FLEXIBLE',50,10000,'{}'::int[]),
('hubble','01KN74VHHR1E5VJSXH5FPJ8M4B','iocl',0,'FIXED',500,500,array[500]::int[]),
('hubble','01H6H6W7DAW5EK1RDBZ2GFN91P','fastrack',8,'FLEXIBLE',250,10000,'{}'::int[]),
('hubble','01H558940T2N40W4QHV3N09Q6Q','giva',13,'FLEXIBLE',500,100000,'{}'::int[]),
('hubble','01KHG1MDPJQ7Q5M3F1E5X24R79','cgh_earth',11,'FLEXIBLE',10000,100000,'{}'::int[]),
('hubble','01H8BSTGBHV1WSJ1T2XYXWTMH6','white-crow',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01HCX10T7TGVDGNCB3Z6S27EAX','miniklub',13,'FIXED',500,10000,array[500,1000,1500,2000,2500,3000,5000,7500,10000]::int[]),
('hubble','01H9G17D1SM9XFERHWQMHB7363','ajio-luxe',7,'FLEXIBLE',2000,50000,'{}'::int[]),
('hubble','01HQ5YRTHRDMXF60ZK2YRXZ6HP','ketan-diamonds-diamond-only',5,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01HKYV7HFHC3ESA58MAA2F82HV','hopintown-plus',8,'FLEXIBLE',999,999,'{}'::int[]),
('hubble','01GQJEA6K30DK27H1PKA77WFYT','pepperfry',4,'FLEXIBLE',250,10000,'{}'::int[]),
('hubble','01H9HV0CPEMB39JQFH8CVHHSWK','cultfit',8,'FLEXIBLE',250,10000,'{}'::int[]),
('hubble','01H5520GK8C9RTRN0XFMVAMT4N','baskin-robbins',11,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01HQ5YRTKV2THQCWKBNHY9H66E','ketan_diamonds_gold_coin',0.5,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01JHJ4EXWZVNHEBNCE6G8BA8WH','mediwheel',19,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01KJ0CH0K3EC2HS9Y6P1B0EZ2G','bgmi_unipin',5.5,'FIXED',75,2500,array[75,100,250,500,1000,1900,2000,2500]::int[]),
('hubble','01KJ2Y2B12W5S6C13YC1QHK7FY','thinsane_pizza',11,'FIXED',500,2000,array[500,1000,1500,2000]::int[]),
('hubble','01HKYV7HTTV80XPSTJQJFH5YPK','joyalukkas-diamond',5.5,'FIXED',500,5000,array[500,1000,5000]::int[]),
('hubble','01H778CDA4FFM16CH57MK2XMSH','armani-exchange',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01H3VE2P9K9VM7JQZQ9QDJDYEM','amazon-prime-12-months',17,'FIXED',1499,1499,array[1499]::int[]),
('hubble','01HGATG8XW7SA2CC0K0WZ1AH2K','gupta-distributors',4,'FLEXIBLE',500,10000,'{}'::int[]),
('hubble','01KVAS9RHWH51VE9C2DB6SNWJJ','bgmi',11,'FIXED',30,16300,array[30,75,750,1900,3800,7500,16300]::int[]),
('hubble','01H9G9AWZW9DQ2NG854ZN2Z4S0','fnp',11,'FIXED',500,2000,array[500,1000,2000]::int[]),
('hubble','01GTXQKWM3ZQNFH0TGXK8GKNHQ','makemytrip',6.25,'FLEXIBLE',250,250000,'{}'::int[]),
('hubble','01JA10EN4GZ3ECMXN987B15MMK','subway',10,'FLEXIBLE',100,5000,'{}'::int[]),
('hubble','01H6DRCD4SGGY0DGSKQC71XCCB','helios',8,'FLEXIBLE',500,50000,'{}'::int[]),
('hubble','01JXWHWSJ3EKEZ5MWTCBVTW76E','goibibo',14,'FLEXIBLE',250,100000,'{}'::int[]),
('hubble','01JHJ4G4QCDD9T6JD3ERMVY8B6','wow-chicken',8,'FIXED',500,1000,array[500,1000]::int[]),
('hubble','01KM36FBVJ2AFQZKY8Z4WY17YN','kimirica',16,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01H778FMZ40QZFW2T3NCG7HJJH','micheal-kors',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01HQ5YX4YYG60K3GTE2PQ6F3MS','grt-jwel-card',2.4,'FLEXIBLE',500,50000,'{}'::int[]),
('hubble','01GMMNQ3KFRH6JR7NSDP9YMK6Z','wakefit',3.5,'FLEXIBLE',500,50000,'{}'::int[]),
('hubble','01JHJ4EXWZCMNAN8T9YZRY8YJH','rangriti',7,'FIXED',500,5000,array[500,1000,1500,2000,4000,5000]::int[]),
('hubble','01JHJ4D7DWJM39JTJXQ6B2BT48','foxtale',16,'FIXED',500,5000,array[500,1000,1500,2000,2500,5000]::int[]),
('hubble','01H52ASZZ2R3272AHZE1TTZC8E','firstcry',6.5,'FIXED',250,10000,array[100,250,500,750,1000,2000,2500,3000,5000,10000]::int[]),
('hubble','01H782FT2T0XBHSDKA2QARMJZ7','swiggy-one-lite',80,'FIXED',449,449,array[449]::int[]),
('hubble','01GMMP3TMSYCPN3FYWHHM6XFJC','urban-ladder',5,'FIXED',1000,10000,array[1000,5000,10000]::int[]),
('hubble','01H25HGERX6CAXY6Q0BP1SJHJJ','cleartrip',8,'FLEXIBLE',300,10000,'{}'::int[]),
('hubble','01HQ5YRTFBA67MP4ECETSHZD46','campus',7,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01HZQ0TFGPP36RW1T825EM8P0G','flower-aura',14,'FIXED',500,2000,array[500,1000,2000]::int[]),
('hubble','01M2Q04331YYANRBSMS7927HY0','lego',3,'FIXED',500,10000,array[500,1000,2000,5000,10000]::int[]),
('hubble','01JHJ4D7DWJVJB06GHJKKQ9T4P','future-world',3,'FIXED',1000,10000,array[1000,2500,5000,7500,10000]::int[]),
('hubble','01H1VVFFAQ52F3E3SGEXEMNC84','blinkit',2.15,'FIXED',500,10000,array[500,1000,2000,2500,3000,5000,10000]::int[]),
('hubble','01HG0CKQ6HXC4B2G4Y2RRFWYTC','steam-wallet',4,'FIXED',175,500,array[150,175,250,500,1000,2500]::int[]),
('hubble','01K9D3HH3Y5K3DGAYSWBPR627G','manyavar',5.5,'FIXED',1000,10000,array[1000,2500,5000,7500,10000]::int[]),
('hubble','01K31PF8TPJ5TY4T12B33QVASM','mokobara',7.5,'FLEXIBLE',2500,30000,'{}'::int[]),
('hubble','01KVAGMRTK3KCQWMBGKWF1ZK8V','luzo',6,'FIXED',500,2000,array[500,1000,2000]::int[]),
('hubble','01H843KZF8M0EJ01TBAN5FCNKG','netmeds',9,'FIXED',500,2000,array[500,1000,2000]::int[]),
('hubble','01GYW7GQHCRCCRCH6YT9ZDVXQH','amazon-fresh',2,'FLEXIBLE',500,10000,'{}'::int[]),
('hubble','01KN1TPKDMVSAZS8H8DQS248K0','minecraft_minecoins',5,'FIXED',1169,2459,array[1169,2459]::int[]),
('hubble','01H5024DFRQJHJ3SY7W2ZN658G','dominos',17,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01KQF1G10JZ153W6425DC3AZWA','district_pass',8.5,'FIXED',999,999,array[999]::int[]),
('hubble','01H25ZHW0YWW58E18Z4SZDV06P','kalyan-jewellers',3.5,'FLEXIBLE',2000,50000,'{}'::int[]),
('hubble','01HGATGEJWKPMJ7ND9ENYY5AJA','simon-carter',2,'FIXED',500,9999,array[500,1000,1500,2000,2500,3000,5000,7500,9999]::int[]),
('hubble','01KS74E3VYAK65G7860GZRERMW','phone_pe',0,'FIXED',10,1000,array[20,50,100,250,500,1000]::int[]),
('hubble','01HGATGGM9EWH6XRJNS38WB1C6','taneira',8,'FLEXIBLE',500,49999,'{}'::int[]),
('hubble','01HEDYKNAS3BAZT0EEA3AT5P6H','eatsure',8,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01H60WWBPK61W78F2DY6GZRKGP','daliy-objects',14,'FIXED',500,1000,array[500,1000]::int[]),
('hubble','01H91AVC6MVN1XSPEJZY4FEY8D','zee5-1-year',17,'FIXED',299,1499,array[299,599,1499]::int[]),
('hubble','01M19NEEXTNDP1GW4AX67AB0XM','indriya_gold',3.45,'FLEXIBLE',1000,199000,'{}'::int[]),
('hubble','01KHG3GKDKTSPXKCAJ1K7MYXM2','philips',7,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01M19Q2SSXXGPFCKE3GPKC85HV','indriya_studded',4.75,'FLEXIBLE',1000,199000,'{}'::int[]),
('hubble','01HCC9WRR65BBHSND98YTW0R9S','bb-now',2.75,'FIXED',100,2000,array[1000,1500,3000,5000,7500,10000]::int[]),
('hubble','01KHDVBEZEQWPJS7T8KGZJHE1S','itc-hotel-spa',8.25,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01HEDZTMRAB7BH97VNMNZDB746','marriot-spa',7.5,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01HEQZS680SWTWBNXYMC8AZKST','o2-spa-salon',13,'FLEXIBLE',500,10000,'{}'::int[]),
('hubble','01GTXR3DGXS21JY869HVC64096','ajio',7.25,'FLEXIBLE',50,10000,'{}'::int[]),
('hubble','01H6HE3W2ADAM7KQPWY0DNTRVS','mmt-hotel',13.5,'FLEXIBLE',500,100000,'{}'::int[]),
('hubble','01HDEN9VCWE7PM52RNY71NYMQK','reliance-smart-bazaar',3,'FLEXIBLE',250,10000,'{}'::int[]),
('hubble','01HCWZTXHYBYPRT948PNWTWVTT','bliss',11,'FIXED',1000,5000,array[1000,2000,5000]::int[]),
('hubble','01KNBYW5TS8QVXB2JC72X248WS','moba-legend',8,'FIXED',149,14828,array[149,296,443,979,1185,3556,5932,8898,14828]::int[]),
('hubble','01HDRPKWFE2SMVM54TWD8S1927','amazon-pay',1.25,'FLEXIBLE',10,10000,'{}'::int[]),
('hubble','01HYN8Y2R3J0CG38BNXVW6X17H','wow-momo',7,'FIXED',500,2000,array[500,1000,2000]::int[]),
('hubble','01KR1372P0RP3XRDZ8BHK0853C','timesprime_power',52,'FIXED',2499,2499,array[2499]::int[]),
('hubble','01KGMKJ26VY1Y792SGNC3EQ5X3','boditive',10,'FLEXIBLE',50,200,'{}'::int[]),
('hubble','01H60W8ERJGKFKP869EPMRTZFY','biba',7,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01HGATGFKMPMFZQC8JCAG2YPXN','sterling-holiday-resorts',13,'FLEXIBLE',1000,50000,'{}'::int[]),
('hubble','01GYW8R3NW699V7MPCVJZ3SNA2','swiggy-instamart',3.5,'FIXED',50,10000,array[100,150,200,250,300,350,450,500,600,750,900,1000,1250,1500,1700,1750,2000,2500,3000,4000,5000,7500,10000]::int[]),
('hubble','01H9HTEE8S753R0T6SHAB8A35H','tanishq',2.85,'FLEXIBLE',500,100000,'{}'::int[]),
('hubble','01HGATG9DMWSZJXHHPCTVHY4YZ','imagine_apple_premium',2,'FLEXIBLE',500,75000,'{}'::int[]),
('hubble','01H2E9T73K2F1ZNEYGGAF3AJF5','vijay-sales',2,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01KJAC5221XX0QN0M2SAGYGZMF','buywithemi',2,'FLEXIBLE',2000,50000,'{}'::int[]),
('hubble','01JA10D7KDRMME37HAYY97BAYX','lenskart',10,'FIXED',1000,10000,array[1000,2000,2500,3000,5000,7500,10000]::int[]),
('hubble','01H1XMAPJMZ3E12PGH6B9HBZ6R','taj-spa-experiences-2',11,'FLEXIBLE',1000,25000,'{}'::int[]),
('hubble','01M06R73BFC6EFP6R3RQWK21JD','jiostarterpack',10,'FIXED',349,349,array[349]::int[]),
('hubble','01JJCGH3HGWKED0D1FCH41NVAC','gaana',15,'FIXED',99,599,array[99,599]::int[]),
('hubble','01GMMNZ4SYXVMCEMXG04KK2454','the-body-shop',4.5,'FIXED',500,7500,array[500,1000,2000,3000,4000,5000,7500]::int[]),
('hubble','01J52NRVZQ3VHZF89J74GJ793S','victorias-secret-beauty',9,'FIXED',500,10000,array[500,1000,1500,2000,2500,3000,7500,10000]::int[]),
('hubble','01H8BSJMFW61TCEAP1R83F6JG0','brooks-brothers',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01M5SP9QN7Q4WJ6N4EEH7KC9NP','rarez',6,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01H5580TXS0C8FVDD3P0BYV4A5','chumbak',12,'FLEXIBLE',500,10000,'{}'::int[]),
('hubble','01HKYV7GZT307QC045VHHESWTA','danube-buildmart',6.5,'FLEXIBLE',500,5000,'{}'::int[]),
('hubble','01KG9TGG742PF7JME1N9CR1ATX','pure_home_living',10,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01HZQ0TFDGRC93QJ9EWS7R8PXG','fashion-factory',1.5,'FIXED',500,5000,array[500,1000,2000,3000,5000]::int[]),
('hubble','01H778E1TAKCSZ5XX2TGDNSE0Y','coach',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01H1XK4QSDG4NWQDE7SVNG27XJ','bata',9,'FIXED',2000,5000,array[2000,3000,4000,5000]::int[]),
('hubble','01HE213J14JP117BDB2XNFTET1','myntra-luxe',4,'FLEXIBLE',10,10000,'{}'::int[]),
('hubble','01HFBM14YKNVRB92S8AP79ZFRZ','amazon-prime',17,'FIXED',599,1499,array[599,1499]::int[]),
('hubble','01GMAW2QBCBF1A41G1P3XQ5ZGE','nykaa-men',6,'FLEXIBLE',250,10000,'{}'::int[]),
('hubble','01HKYV7K3QKGX8Y098772VTDGZ','trends-women',5.77,'FIXED',500,9999,array[500,1000,1500,2000,2500,3000,5000,7500,9999]::int[]),
('hubble','01GMAW2QBCBF1A41G1P4XQ61GE','nykaa-fashion',6,'FLEXIBLE',250,10000,'{}'::int[]),
('hubble','01H8BSJNCEK4FF1V1R05EPG8PX','ferragamo',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01GRY40FFF0C7PCYJ1T80JKHZ5','tata-cliq-luxury',10.25,'FIXED',500,10000,array[500,1000,1500,2000,2500,3000,5000,7500,10000]::int[]),
('hubble','01M22XRNJ8GN4P2M77THQSCFE2','auricel',20,'FIXED',500,3000,array[500,1000,1500,2000,2500,3000]::int[]),
('hubble','01HG8M33F9WB9JT5XEQEX4B6Z3','athome',8,'FIXED',500,5000,array[500,1000,5000]::int[]),
('hubble','01M5SN84BP2XJ402TD9SDNT65B','rare_ones',6,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01H25YY2206HKAG3GDC6QSXNRP','joyalukkas',3.5,'FLEXIBLE',500,50000,'{}'::int[]),
('hubble','01M0CVM7QF9CP5GH799EKJ38EF','cultfit_fixed',8.5,'FIXED',500,5000,array[500,1000,1500,2000,2500,5000]::int[]),
('hubble','01J52NRVZQCPB1PA2E3W806FEJ','aldo',9,'FIXED',500,10000,array[500,1000,1500,2000,2500,3000,5000,7500,10000]::int[]),
('hubble','01HYNABX4VKB0H5K6WJDC3R12R','vitamin-haat',12,'FIXED',500,1000,array[500,1000]::int[]),
('hubble','01HKYVS73AKF7R5PMMJ12JT8HQ','skullcandy',9,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01GXT9EEPJ4W78J12WBPXXA5Z2','ease-my-trip',6.5,'FIXED',500,20000,array[500,1000,2500,5000,10000,20000]::int[]),
('hubble','01H6H8754VS4S5RP1H6PZF42AS','speedo',13,'FLEXIBLE',500,50000,'{}'::int[]),
('hubble','01J2BDEW9WWK93AZ7C403SHD9R','malabar-diamonds',3.5,'FIXED',2000,10000,array[2000,3000,5000,10000]::int[]),
('hubble','01K4Z032VM6CXG6QRA5YJE2QDH','dominosfixed',18.35,'FIXED',100,3000,array[100,250,500,1000,2000,3000]::int[]),
('hubble','01GN6R324Y7JYYC5RKDWW0RPTD','pantaloons',8,'FLEXIBLE',100,5000,'{}'::int[]),
('hubble','01H8BSTFNVEEVJ5W3P0FYP5B34','super-dry',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01M18SB1FR7TCCEDYMBW7CFFWX','solara',6,'FIXED',1000,10000,array[1000,2000,3500,5000,7500,10000]::int[]),
('hubble','01KGW2JA055MA0Y7JYF9SXN94Y','pmj_jewellers',2,'FIXED',2500,50000,array[2500,5000,10000,15000,25000,50000]::int[]),
('hubble','01HKYVS6S5WKD25RF98R6WNP7Z','fitpass',19,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01HKYV7H74GT9PNGZKCHK6MXVV','epic-on',6.5,'FIXED',59,499,array[59,159,299,499]::int[]),
('hubble','01J1W4D2KRHMJZKPAQWXCEMF4M','jio-mart',1,'FLEXIBLE',250,2000,'{}'::int[]),
('hubble','01K1JCF6VFGVX4D2CSMG8XV888','easemytriphotel',9.5,'FLEXIBLE',500,50000,'{}'::int[]),
('hubble','01HG0D7REV3ME9TBM1VZ2MN1CF','google-play',3,'FIXED',10,1000,array[10,25,50,100,200,250,300,500,1000]::int[]),
('hubble','01HGATG6AAK39E115RMFRX8NED','cloud-tailor',8,'FLEXIBLE',500,50000,'{}'::int[]),
('hubble','01K1B4ZV9Y6S8KK25G34WBZS9Y','easemytripholiday',11,'FLEXIBLE',500,50000,'{}'::int[]),
('hubble','01GXT8RXXMPKJQ744VSV4KJTGC','health-and-glow',10,'FLEXIBLE',500,10000,'{}'::int[]),
('hubble','01HGATGHMWEFHKAHE50KYKR46G','unlimited',6,'FLEXIBLE',100,5000,'{}'::int[]),
('hubble','01JHJ4AT3KRQB07ZQMF1HGCDSA','campus-sutra_2',11,'FIXED',500,2000,array[500,1000,2000]::int[]),
('hubble','01HZQ0TGCR88R9DS1HC5KP6JEQ','vrott',34,'FIXED',499,499,array[499]::int[]),
('hubble','01H1XKY26N13898TV295GC8ZWB','reliance-digital',1,'FLEXIBLE',250,10000,'{}'::int[]),
('hubble','01HKYV7HRJY3KN37155J6YZBDY','jos-alukkas-jewellery',3,'FLEXIBLE',500,50000,'{}'::int[]),
('hubble','01HEDZ4GZNQR2MXMK337VKVTQ1','mmt-holidays',13,'FLEXIBLE',500,100000,'{}'::int[]),
('hubble','01JXWHWSJ34FJY1B39ZRCTK6NV','fricken',11,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01KF0KHQE1ZEEQP9QEZC423K7T','ixigo_hotel',12,'FIXED',1500,2500,array[1500,2500]::int[]),
('hubble','01KPD1AA9300DY7FBJTXAHYAXH','valentino',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01HKYV7K0R448G8PRP03FHZ5FN','trends-junior',6.12,'FIXED',500,9999,array[500,1000,1500,2000,2500,3000,5000,7500,9999]::int[]),
('hubble','01HZQ0TF2QZEF2K1KFXT3VRJMD','bakingo',11,'FIXED',500,1000,array[500,1000]::int[]),
('hubble','01M77SHY57Q0FG6BGZ4HPTG1V5','zudio',3.5,'FLEXIBLE',50,49000,'{}'::int[]),
('hubble','01GN6QENQPA50CP3DJ5Y0J4KWB','bigbasket',2.75,'FLEXIBLE',50,10000,'{}'::int[]),
('hubble','01KXWS3SB0WZ09NX6TB888B4EG','nautica',5,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01JHJ5FCQVK5PGRK15VA62YMM7','just-lil-things',23,'FIXED',1000,1000,array[1000]::int[]),
('hubble','01M0QGP82Y7T9QZE45VXN6VF6T','libas',5,'FIXED',500,10000,array[500,1000,2000,2500,5000,10000]::int[]),
('hubble','01H1XMAPJMZ3E12PPW6B9HBZ6R','taj-spa-experiences',11,'FLEXIBLE',1000,25000,'{}'::int[]),
('hubble','01HEDYKNAS3BCB2GEEA3AT5P6H','toscano',13,'FLEXIBLE',999,30000,'{}'::int[]),
('hubble','01H6H8J97TB29PF60MMC83J7YD','the-collective',4,'FLEXIBLE',500,100000,'{}'::int[]),
('hubble','01H5SZ3TGMHKHFATTFT64E8FBC','max-fashion-offline',8.5,'FIXED',500,3000,array[500,1000,2000,3000]::int[]),
('hubble','01HKYV7JS0CEK1PSKHBBQC32MR','tanishq-gold-coin',1,'FLEXIBLE',500,199999,'{}'::int[]),
('hubble','01HZQ0TFARG23GCPB1J0P3B7MJ','estele',11,'FIXED',500,2000,array[500,1000,2000]::int[]),
('hubble','01H54N4SYZVFX7GCGPQPK9DJQE','barbeque-nation',6.25,'FLEXIBLE',500,10000,'{}'::int[]),
('hubble','01KN9B5Y42RHC2D15M7ST5GWXE','bpcl',0,'FIXED',500,1000,array[500,1000]::int[]),
('hubble','01GMAW2QBCBF1A41G1P2XQ4ZGE','nykaa',6,'FLEXIBLE',250,10000,'{}'::int[]),
('hubble','01H9HW09NEBE5GY1T82ETM0D71','vmart',6,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01H8BSJM4SNW4TP9PD2BE9WJ02','bottega-veneta',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01HKYV7J9M5JXXK1DP216GD6V8','points-for-good',2.5,'FIXED',500,5000,array[500,1000,2500,5000]::int[]),
('hubble','01HKYV7JFRENRNRG5CXNQXT09J','sotc',4.5,'FLEXIBLE',500,250000,'{}'::int[]),
('hubble','01H6HETVMFRB2HEM3E14Z7FZW6','sketchers',10.75,'FLEXIBLE',500,20000,'{}'::int[]),
('hubble','01JXWHWSJ3SMZ2J7CV3CX1QJQS','boat',7,'FLEXIBLE',500,5000,'{}'::int[]),
('hubble','01KEBWGDZGHWJPZP9DVQ9G5VV5','le_creuset',8,'FIXED',500,1000,array[500,1000]::int[]),
('hubble','01H6H9VA3TNS4S3GBCB9XP98GM','pizza-hut',8,'FIXED',100,10000,array[100,200,250,500,1000,2000,5000,10000]::int[]),
('hubble','01GN6QQJFZ244GN6XWE3TY82EC','starbucks',7,'FIXED',500,3000,array[500,1000,2000,3000]::int[]),
('hubble','01HKYV7JYZ0Q5DKST41H04KJND','the-leela',7,'FLEXIBLE',5000,10000,'{}'::int[]),
('hubble','01KJ2YGTAXFK0C9BZ165VKMJ9H','makhani_darbar',11,'FIXED',500,2000,array[500,1000,1500,2000]::int[]),
('hubble','01HKYVS759T3MM8EF1VGYJXR85','smile-foundation',14,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01HGDE4MJ0F8VQR7BFXKEFT0YD','truefitt-and-hill',14,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01HKYVS7D1EKKJ9W9GGEG88TM8','willian-pen',8,'FIXED',1000,10000,array[1000,2000,5000,10000]::int[]),
('hubble','01H6H7X2857KMEH1YD0F8MAGK9','bhima-jewellers',3,'FLEXIBLE',500,50000,'{}'::int[]),
('hubble','01HG8M34ZKCZR3XFYSFPG5WDHT','aeropostale',8,'FLEXIBLE',500,50000,'{}'::int[]),
('hubble','01H26096X3MES3V42TVPFB6JHA','lifestyle-online',8.25,'FIXED',1000,10000,array[1000,1500,5000,10000]::int[]),
('hubble','01HGDE4FHCV0PS28KJV0G2FKDE','beyoung',14,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01H8BSJP954VMEJB53W8NQTT6H','jimmy-choo',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01HQ5YRT89PZEYTPKBYFS2DA3E','beer-cafe',7,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01HEDZTMRAB7BH97XNMJZDB646','marriot-hotels',7.5,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01M5SJH2ZHC1G2X7S4Z6QJVV6S','house_of_rare',6,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01HDENCPMC2BBARHMPGFGCKHH6','my-jio-store',1,'FIXED',500,10000,array[500,1000,2000,2500,5000,10000]::int[]),
('hubble','01H778HBDPYP7MJWQDAAMAC4V8','emporio-armani',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01HFBM1T0MZ8C4M7PDRWRA8TKE','hoichoi',18,'FIXED',999,999,array[999]::int[]),
('hubble','01HCX0RY4FVJ7FQWS2J62H477F','ray-ban',8,'FLEXIBLE',500,10000,'{}'::int[]),
('hubble','01HQ5YX4TFMTWBX8R6CS3RHR2T','euphoria-jewellery-e',2,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01HKYV7JT9EQXPXMSYXYMQX73G','tanishq-studded',4,'FLEXIBLE',500,199999,'{}'::int[]),
('hubble','01KJW85B1DHFQCC1VV8G3MHKHK','zee5regional',18,'FIXED',699,699,array[699]::int[]),
('hubble','01K9D3HH3YZ7NZE4NVZM1H1D4J','libertyonline',7,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01J52NRVZQAQ12CFYE4ZRFGMMC','r-and-b',9,'FIXED',500,10000,array[500,1000,1500,2000,2500,3000,5000,7500,10000]::int[]),
('hubble','01HGATGAE01ZD66SKQ7HNYPCCQ','lite-bite-food',8,'FLEXIBLE',500,50000,'{}'::int[]),
('hubble','01GMMNW4PS7VCAYPJY1Z1HKTS6','yatra',5,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01KJEZERHAT9790T8853E9W5VY','lulu_daily',2,'FLEXIBLE',500,10000,'{}'::int[]),
('hubble','01H5VWQYA696TSX0FRYPF4ZY0B','kfc',6,'FIXED',100,2500,array[100,250,500,1000,2000,2500]::int[]),
('hubble','01KXJN863GEP4PHERK3N7BCHCA','kalki_fashion',13,'FIXED',500,5000,array[500,1000,2000,2500,5000]::int[]),
('hubble','01H8BSTEN05J75D0E2NT8AWV6W','replay',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01KN725WHCA8DK9J43NBNG783F','hp_pay',0,'FIXED',300,1000,array[300,500,1000]::int[]),
('hubble','01HYN8EW13RVDSKXVXV8AYPWBQ','tattva-spa',16,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01HZQ0SC8K9SSJ4KR5Q8QSG672','aliste',19,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01KJ2W00TCD9W5TM5FS4829YVJ','firangibake',11,'FIXED',500,2000,array[500,1000,1500,2000]::int[]),
('hubble','01KXWW2NTCMH1ZZ6A6JM5ZGA8X','ea_sports',3,'FIXED',950,4750,array[950,2375,4750]::int[]),
('hubble','01KP8A6477S4YXD9WPBGZFW80E','mango',4,'FIXED',500,10000,array[500,1000,2000,5000,10000]::int[]),
('hubble','01HQ5YRTBKPSDDE0B57HYAZMPD','black-plus-decker',4.5,'FIXED',1000,2000,array[1000,2000]::int[]),
('hubble','01H6HG3DQ0B87WXRQ7RQQRGG90','skinn',7,'FIXED',500,5000,array[500,1000,1500,2000,5000]::int[]),
('hubble','01K1QP5P3Q58QVQ46Q0QQ47D11','givasilvercoin',3.75,'FLEXIBLE',500,100000,'{}'::int[]),
('hubble','01H5QS8H65593Q60VBW5KQWFDB','lakme',4.5,'FLEXIBLE',750,25000,'{}'::int[]),
('hubble','01JA10EN4H65JGZ3J7TYA30ZF7','mmt-rail',1,'FLEXIBLE',250,1000,'{}'::int[]),
('hubble','01GMAWCAYTZS0D81H82AGJW7Y2','decathlon',4.5,'FIXED',250,10000,array[500,1000,2000,5000,10000]::int[]),
('hubble','01HZQ0TFRRQMGTVWG6EBFSD76G','igp',14,'FIXED',500,2000,array[500,1000,2000]::int[]),
('hubble','01HKYV7HBY8G4PJRG6Q5HDMXAS','giva-gold-voucher',4.5,'FLEXIBLE',500,100000,'{}'::int[]),
('hubble','01HCX1A9PF3F76726D5VH812M8','healthians',16,'FIXED',250,5000,array[250,500,1000,2000,5000]::int[]),
('hubble','01HQ5YRTNTWY4J7WJ68FC40S1C','ketan-diamonds-gold-jewellery',2,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01K1JPX6B44DZBGZ2J54CRHEX0','yatrahotelandholiday',10,'FLEXIBLE',1000,75000,'{}'::int[]),
('hubble','01H6H824MN5R3SNGDXCGNASRZ7','levis',10,'FLEXIBLE',1000,50000,'{}'::int[]),
('hubble','01HQ5YRTTRKW1A6WWPGVASE3MA','muthoot-gold-voucher',1.5,'FIXED',2000,5000,array[2000,5000]::int[]),
('hubble','01H8BSTE6VCCDFADJJW1ADT0QR','paul-and-shark',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01GMB2SS3ZBQXW2X3K1KW9B9XR','swiggy',3.5,'FIXED',50,10000,array[100,150,200,250,300,350,450,500,600,750,900,1000,1250,1500,1700,1750,2000,2500,3000,4000,5000,7500,10000]::int[]),
('hubble','01H60XEJSTDHVCJ19DB92CF531','hidesign',12,'FLEXIBLE',100,15000,'{}'::int[]),
('hubble','01HKYV7HA7X37K6S0KM0QCJD8S','finusmart',15,'FLEXIBLE',500,1000,'{}'::int[]),
('hubble','01KZKV8PDC3ASP1DV0H66RG3R1','airinidia_addons',14,'FIXED',500,500,array[500,1000,1500,2000]::int[]),
('hubble','01J2BDEW9WP05YADQXDMTB61P7','malabar-jewellery',2,'FIXED',2000,10000,array[2000,3000,5000,10000]::int[]),
('hubble','01HYN8PD5FJ668FA0YCQDXW51N','cosmus',12,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01J52NRVZQMK2N18A97C8YYZXP','victorias-secret',9,'FIXED',1500,10000,array[1500,5000,7500,10000]::int[]),
('hubble','01HKYV7HYFWY3YGXGBGWK9NVC4','kalyan-gold-coin',2.5,'FLEXIBLE',2000,100000,'{}'::int[]),
('hubble','01KTGB20GMC4EVFR4B4V27ZM3F','xfused',8,'FIXED',300,600,array[300,600]::int[]),
('hubble','01GMMNY2PGJVHCSFRSCX3R6G8C','croma',2,'FLEXIBLE',500,10000,'{}'::int[]),
('hubble','01HG8M35CS82W9QPCKCKD93W7K','asia-seven-express',8,'FLEXIBLE',500,50000,'{}'::int[]),
('hubble','01JHJ4G4QC4FN8BK85840G913N','wow-china',8,'FIXED',500,2000,array[500,1000,2000]::int[]),
('hubble','01M2Q7JAQBD8NYZQT6H8FF5WC2','menmoms',9,'FIXED',500,1000,array[500,1000,2000]::int[]),
('hubble','01JGTQ4JMGMEAHKZVQSKYPJYZ7','brand1',6,'FIXED',500,9999,array[500,1000,1500,2000,2500,3000,5000,7500,9999]::int[]),
('hubble','01KKH200GDKE0V917QTY39V3MW','typsybeauty',15,'FIXED',500,2000,array[500,750,1000,2000]::int[]),
('hubble','01HGDE4M8WQ0GW1YN8X3DT8E2W','titan-minimals',7,'FIXED',500,5000,array[500,1000,1500,2000,5000]::int[]),
('hubble','01H5SZADZ8RX2S2NV2B3Z9QXKK','home-center-offline',5,'FIXED',500,10000,array[500,1500,2500,3000,5000,10000]::int[]),
('hubble','01H7787FZCNGN3MYHKAG71BPPH','diesel',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01KMDAB85XKC15ZH2K62PMP8VE','goibibo_generic',6,'FLEXIBLE',250,100000,'{}'::int[]),
('hubble','01H6H616P225XY8HGBE332G6FP','world-of-titan',8,'FLEXIBLE',250,50000,'{}'::int[]),
('hubble','01HYN7YTCX4NG3FFFB5WMN3V96','photojaanic',17,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01J2BDEW9WD2XM1T9595HD4GD5','ixigo',6,'FIXED',1000,2000,array[1000,2000]::int[]),
('hubble','01H9G8YA7M97VCGPF94BGVZXK8','woodland',10,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01GMAW7305MKR542CD4D218D0M','uber',5,'FLEXIBLE',50,10000,'{}'::int[]),
('hubble','01HEDZTMRAB7CU97VNMNZDB746','marriot-spa-2',7.5,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01HGATGKGMXE19S4PSNAN8FD1Y','zambar',8,'FLEXIBLE',500,50000,'{}'::int[]),
('hubble','01H6DRJSY13ZRR3DP9CRVC6K4X','indian-terrian',13,'FLEXIBLE',500,50000,'{}'::int[]),
('hubble','01KPD1AA92HV7MVVCT167V0G1J','sandro',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01HQ5YX50PWCMBBMD54RYQKB26','tcns-w-egift-cards',10.5,'FLEXIBLE',250,5000,'{}'::int[]),
('hubble','01KJ2SJJG0NZVXWKYQSAZZ9TVS','streetfoods-by-punjab-grill',8,'FLEXIBLE',500,50000,'{}'::int[]),
('hubble','01HEDYKNAS3BAB12EEA3AT5P6H','eatsure2',8,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01KHDXA5DYKBJ4P3E6NYQBRZZZ','itc-hotel-fabelle',8.25,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01KM0FCZ4Q0K76AMW1EG7GTN09','euphoria_silvercoin',3,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01KQKZAB8WJ2EC7EC80010B1T3','lohono_stays',9,'FIXED',500,5000,array[500,1000,2000,5000,10000]::int[]),
('hubble','01HKYV7HWKCH9RKZ7M5GQN0RG1','kalyan-diamond',7.5,'FLEXIBLE',2000,200000,'{}'::int[]),
('hubble','01KM30PHPK1HADZ2ASR93GJW8W','candere_goldjwellery',0.5,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01HGDE4EY1PK49N5KJ36DVRR83','archies',14,'FIXED',100,5000,array[100,200,250,500,1000,1500,2000,5000]::int[]),
('hubble','01H1XM2QR9NYBND33HF0FFHHKX','reliance-jewels',1.05,'FIXED',500,9999,array[500,1000,1500,2000,3000,5000,7500,9999]::int[]),
('hubble','01KPQS86PDM3EP5P9W034JVQX2','milkbasket',1,'FIXED',500,2000,array[500,1000,2000]::int[]),
('hubble','01GN6PPGBAV5MR36TV4KSMZSTY','tata-cliq',10,'FIXED',500,10000,array[500,1000,1500,2000,2500,3000,5000,7500,10000]::int[]),
('hubble','01HCX36RDZE98Z9C3JBYP7SBAV','pcj-gold-jewellery',2,'FLEXIBLE',1000,100000,'{}'::int[]),
('hubble','01HYN76DED5Z52MZH16HBSC202','nu-ayurveda',12,'FIXED',500,10000,array[500,1000,2000,5000,10000]::int[]),
('hubble','01K1QQNP32HS12E77EK1GGR054','joyalukkaspuregold',2.25,'FLEXIBLE',500,50000,'{}'::int[]),
('hubble','01HZQ0TFKR7JK5S3C0S8TDY3D3','forever-21',2,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01HGATGE3BAJ7Y62SZFEDRJKW6','resonate',10,'FIXED',500,5000,array[500,1000,2500,5000]::int[]),
('hubble','01H846XCZRZYTKA39N1BPZ3WDW','apollo',11,'FIXED',250,5000,array[250,500,1000,2000,5000]::int[]),
('hubble','01HEDYKNAS3BAB13EEA3AT5P6H','eatsure3',11,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01J0QQNCT9FPJKDFF07TDYS8BF','femmella',10,'FIXED',500,2000,array[500,1000,2000]::int[]),
('hubble','01KN757G4AY6Y0ACDQRDV16J18','adidas_kids',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01KFDJFH0W9T5N2Z5E8CB1SKHS','duroflex',10,'FIXED',1000,10000,array[1000,2500,5000,7500,10000]::int[]),
('hubble','01GMMP0C5Y6AFHSQ6AR897CDNG','titaneyeplus',8,'FIXED',500,25000,array[500,1000,2000,10000,15000,20000,25000]::int[]),
('hubble','01M5SMBADH4HX70SCXT9HSX7JX','rareism',6,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01HG8M346MS53F1SR3JVAW4W6R','absolute-barbecues',8,'FLEXIBLE',500,10000,'{}'::int[]),
('hubble','01HGDE4JKZYRWQXEBXQNZ53XTH','organic-india',9,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01KNY1KR16493GBWZ9ZTGTG5C4','tods',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01K9D3HH3YKDCW4E9KAP2V0MBQ','tinder',5,'FIXED',280,1460,array[280,420,585,740,930,999,1460]::int[]),
('hubble','01KMPWFJ3Q4KXXVW026FPWS3E9','pret_a_manger',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01HGDE4JA4TNK8ERB6W6NEZK8S','oh-calcutta',11,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01KNVNXQRM0KY0G9QMAXSRM3XQ','ea7',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01KG4Y0RFP9E5SBYZSCW2TRB9D','french_accent',8,'FIXED',500,2000,array[500,1000,2000]::int[]),
('hubble','01KJSBXCTSY0XSG3EDZ9K3PFT3','chicoo',12,'FLEXIBLE',500,15000,'{}'::int[]),
('hubble','01KKBZF7J15TH42PRAEC1SCNEB','jagadamba-pearls',17,'FIXED',1000,10000,array[1000,2500,5000,10000]::int[]),
('hubble','01KP8C2J5C289R5EH9X2QCQZW3','soulflower',15,'FIXED',500,10000,array[500,1000,2000,5000,10000]::int[]),
('hubble','01KJ30B1P96ZGNC9RHSBJZ7XRJ','funblock',8,'FIXED',500,1000,array[500,750,1000]::int[]),
('hubble','01H5Z3AENC8RH99KDJZF9HT2AA','the-raymond-shop',9,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01KN7ADTSXMEQYHVM9XGDPSAJS','muji',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01KN499RAA6FZB2DQZJDXZVQQ8','xbox_game_core',7,'FIXED',499,3949,array[499,2249,3949]::int[]),
('hubble','01M06PT17066FZWHDXFS3QVW78','redbus',3,'FIXED',500,5000,array[500,1000,1500,2000,2500,3000,5000]::int[]),
('hubble','01GMMNSW8N40837GEZWKD1VY4G','westside',10,'FLEXIBLE',100,49000,'{}'::int[]),
('hubble','01J52NRVZQ1S2CAD49WS520CAE','bath-and-body-works',9,'FIXED',500,10000,array[500,1000,1500,2000,2500,3000,5000,7500,10000]::int[]),
('hubble','01HDEN704TNG5R05K5NDPFP563','reliance-smart-point',3,'FLEXIBLE',250,10000,'{}'::int[]),
('hubble','01KMJBK9KWMZJNGNF4Z7ZJFY8H','tory_burch',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01HKYV7J0TV2AMJYWWMDMNT4E2','ornaz',11,'FLEXIBLE',500,25000,'{}'::int[]),
('hubble','01HEDYKNAS3BAB14EEA3AT5P6H','eatsure4',8,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01H8BSTFBV1KGY0E3XD99BJ0G4','steve-madden',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01HFBM1T0MW7WVM7PDRWRA8TKE','sonyliv',20,'FIXED',299,999,array[299,399,699,999]::int[]),
('hubble','01KN4D5QNHTJWFQXQ143DVYE9Q','xbox_ultimate',7,'FIXED',1089,3269,array[1089,3269]::int[]),
('hubble','01H5SYXNAA269J0NRM62X9H1E0','lifestyle-offline',6,'FIXED',500,10000,array[500,1500,2000,2500,3000,4000,5000,7500,10000]::int[]),
('hubble','01H8BSTF62AN77TZ1EKSY1Y3BH','scotch-and-soda',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01GMAW822RPDJ5C50XK24QC2C4','zomato-fixed',4,'FLEXIBLE',1001,10000,'{}'::int[]),
('hubble','01HYN89NGRB2V90JXMJ550E6GE','shilhaandara',11,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01H1XMAPJMZ3E12PPW6B7HXA6R','taj-experiences',11,'FLEXIBLE',1000,25000,'{}'::int[]),
('hubble','01HQ5YRT493GVCYAQ6W37PHGD2','assembly',14,'FIXED',500,10000,array[500,1000,2000,2500,5000,10000]::int[]),
('hubble','01KV3B7E0Y2T9MNJPXZ4926GYA','adventra',11,'FIXED',1000,5000,array[1000,2000,5000]::int[]),
('hubble','01H9J0173FWAN9WA5RN9C8HDG6','cleartrip-hotel',8,'FLEXIBLE',1,10000,'{}'::int[]),
('hubble','01HSBD494BMXNNP9HA9CTXAQ16','ikea',6,'FIXED',1000,10000,array[1000,2000,5000,10000]::int[]),
('hubble','01HGATG7VV2Q1XR2BS3X1PCKDY','freshmenu',4,'FLEXIBLE',500,10000,'{}'::int[]),
('hubble','01HQ5YRV1QZ7XRFG37J2Z5HDHK','superbottoms',9,'FIXED',500,1000,array[500,1000]::int[]),
('hubble','01HGDE4MT5CVDQ7983ZHX2SEYR','veridicus',24,'FIXED',250,500,array[250,500]::int[]),
('hubble','01KEM1TAN1559EHG6JBHDNSNB7','bear_house',8,'FLEXIBLE',500,10000,'{}'::int[]),
('hubble','01HYN8FZCT46GFN9NTY94T1CJF','things2do',4.5,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01H6HFYFAFE196SP82YNJE1H70','kama-ayurveda',9,'FIXED',2000,2000,array[2000]::int[]),
('hubble','01GMAVS2CHXR0XP1BZSTA9A44K','amazon',1.75,'FLEXIBLE',50,10000,'{}'::int[]),
('hubble','01H9G9V1Z0GMVMZCFE3VABRXBM','aurelia',7,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01KNC29RV1YQ69QP445V1Q7GBK','pottery_barn',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01J52NRVZQ56NF4HJTN6WKXJ25','charles-and-keith',9,'FIXED',500,10000,array[500,1000,1500,2000,2500,3000,5000,7500,10000]::int[]),
('hubble','01H6HFDB5ABS72YNADFEQBSG54','relaxo',7,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01KRXC30PD9JYV01G7DF783EEY','balenciaga',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01H8BSJPKRJH0EHS0TJNBK0DYK','hamleys',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01HGDE4N2N4BKTXR3BKQ3ENBT5','time-zone',9,'FIXED',800,1250,array[800,1250]::int[]),
('hubble','01KJ2XQV55J0WNTQ6YRPARJEQG','thalaiva_biryani',11,'FIXED',500,2000,array[500,1000,1500,2000]::int[]),
('hubble','01KPTCDDPYPMR60HJ93T1C6223','caratlane',2,'FLEXIBLE',500,50000,'{}'::int[]),
('hubble','01KJ2WT0MPC0VQ92FNYR7TQYJ6','the_biryani_life',8,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01HEDYTNQMT25ERNNFKTR7DAFS','faasos',8,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01KNC2CZ7PVQR8RKTYN2J56D3M','razer_gold',0.5,'FIXED',53,5250,array[53,105,263,525,1050,2100,2625,3150,5250]::int[]),
('hubble','01HKYVS77BTX90FTQQT553ECHV','tego',11,'FIXED',1000,2000,array[1000,2000]::int[]),
('hubble','01JSY2S5HEAWJKZVDG3N4MFDJA','milton',8,'FLEXIBLE',500,10000,'{}'::int[]),
('hubble','01HKYVS6K7W5AQ837GZAECTB6Z','cafe-delhi-heights',9,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01HFBM1T0MZ8C1M7PDRWRA8TKE','nintendo',5.5,'FIXED',970,4850,array[970,1940,3395,4850]::int[]),
('hubble','01H8BSJNSPP3Y2RQH15K4Z3HHS','hugo-boss',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01HKYVS71AFZC3PD1EAFAY46DT','shiv-naresh',4.5,'FIXED',1000,2000,array[1000,2000]::int[]),
('hubble','01KGQ7A313EAZTRMWVCWFB3715','tripxoxo',5,'FIXED',100,500,array[100,200,300,500]::int[]),
('hubble','01KZKT76V8HZN9AWGCDKARHDEK','giva_men',12.5,'FLEXIBLE',500,100000,'{}'::int[]),
('hubble','01KNY1KR15PBYC3V4SP3HRWJWK','rowan',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01KGW416F9F4KN8V0PMEBQTHM5','vaango',7.5,'FIXED',100,5000,array[100,250,500,1000,1500,2000,2500,3000,5000]::int[]),
('hubble','01GQJE15M8P9YDHNJCJ1VQYPGT','third-wave-coffee',9,'FLEXIBLE',500,5000,'{}'::int[]),
('hubble','01K31PFY8VRFHCPEQFRJEDWSJG','crossword',7.5,'FLEXIBLE',250,2000,'{}'::int[]),
('hubble','01KJ2X5PDYP0ZGSBM4R4T3AJRR','honest_bowl',11,'FIXED',500,2000,array[500,1000,1500,2000]::int[]),
('hubble','01JEN52A66QS2G2JNNEHRS6PPG','shopy-vision',4.5,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01KG4RNH991S2MSW6F988XYDVC','urban_space',7,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01KN77PRVB71WRFRJJGFKW7HDM','charles_tyrwhitt',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01KM341MFWS35YFHFS3YE3ED6D','fastrack_bags',7,'FIXED',500,2000,array[500,1000,2000]::int[]),
('hubble','01JHJ5FCQWP5HMD7N8KFKCDFN1','muro',8,'FLEXIBLE',1000,100000,'{}'::int[]),
('hubble','01JA10EN4HRY6V95H09A50H5ZW','easybuy',8,'FIXED',1000,5000,array[1000,2000,3000,5000]::int[]),
('hubble','01HGDE4J1TXBYNAPHT2P2WK802','myupchar-medicines',5,'FIXED',500,5000,array[500,2000,5000]::int[]),
('hubble','01HFBM1T0MZ8C5M7PDRWRA8TKE','times-prime',58,'FIXED',1499,1499,array[1499]::int[]),
('hubble','01JCZQPAYCFJA57X9X0VTGA876','air-india',5.5,'FLEXIBLE',2000,200000,'{}'::int[]),
('hubble','01HGATGJPMWN312HEMYGBT0GZZ','yyoumee',8,'FLEXIBLE',500,5000,'{}'::int[]),
('hubble','01H8BSJNYT80NJAZ53MH643TRF','hunkemoller',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01KPN56K9544GF25A2T8SMQQ1Q','style_bazaar',3.5,'FIXED',500,2000,array[500,1000,2000]::int[]),
('hubble','01H8BSJMSPCZ38EEZK5N8BG1JS','dune-london',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01KNC29RV1MNQGF6E8HFDCXCQ4','maje',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01H8BSJMAYEN5R290H13FTEJEN','canali',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01KN757G4BDCS43ZV69RSNCQSW','ak_ok',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01HE2BQF43VGNAHM51G8K66YRD','easydiner',18,'FIXED',245,2999,array[245,695,2999]::int[]),
('hubble','01J0QQE72CHY3ME2NJD2T62XN1','glam-studios',9,'FIXED',500,1000,array[500,1000]::int[]),
('hubble','01HF7GVRN8HT29JVF648YVZHFF','wonderchef',13,'FIXED',500,10000,array[500,1000,2000,5000,10000]::int[]),
('hubble','01HHHX1BYMPN1ZCM9X5BJNQBP5','wildcraft',6,'FIXED',500,2500,array[500,1000,2000,2500]::int[]),
('hubble','01HGDE4F8Q8MT18KSQBJRTR6NN','auric',24,'FIXED',250,500,array[250,500]::int[]),
('hubble','01HFBM1T0MW7WVN8PDRWRA8TKE','hotstar',7.5,'FIXED',499,2199,array[499,1099,2199]::int[]),
('hubble','01H52CJCNQ967JSPZCA7X493ZB','himalaya',7,'FIXED',500,2000,array[500,1000,2000]::int[]),
('hubble','01HKYVS6X5RBM1F4HSDWT8P4RF','hammer',19,'FIXED',500,2000,array[500,1000,2000]::int[]),
('hubble','01HKYVS6Q57RRWGEXM81NR1GTC','fab-hotels',10,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01M1ZSPSESGC9Z7VE9AYJB7PM5','pronto',12,'FIXED',500,2000,array[500,750,1000,1500,2000]::int[]),
('hubble','01GXRBH7FQ51411KFQS07AJ1DM','the-man-company',7,'FIXED',500,2000,array[500,1000,2000]::int[]),
('hubble','01KZKS07KKKZ5Z22DYDDMKSP2J','powersutra',13,'FIXED',1000,2000,array[1000,2000]::int[]),
('hubble','01HGATGCJN2HAGN5F8CA312RJ3','prestige-smart-kitchen',11,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01KKNTKE8TQ22ZRXX0S01TZ2Z1','liberty_shoes',7,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01KNY1KR16CESKK7GJRSH2FKGC','sunglass_hut',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01HEMYMRN7NB02WVS91AF3TAW9','ovenstory',8,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01HGDE4HS9SPWQWYZZ3T5NYRJD','mainland-china',11,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01KJF2E51KMP885VDFQT417F7Y','lulu_fashion',2,'FLEXIBLE',500,10000,'{}'::int[]),
('hubble','01GMMP6E0P3ZHBMWB6GHABVZJH','louis-philippe',2,'FIXED',500,9999,array[500,1000,1500,2000,2500,3000,5000,7500,9999]::int[]),
('hubble','01H9G18JZMVK2M6EK6FWZTBR9G','nykaa-luxe',6,'FLEXIBLE',250,10000,'{}'::int[]),
('hubble','01KTH867N3K0Z1BZJKTTX9RVTT','mpj_jwellers',2,'FIXED',1000,5000,array[1000,2000,3000,5000]::int[]),
('hubble','01H8BSJNGHE9HJ2EJFX4DQ2MW4','giorgio-armani',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01M1GETSVNJM2J2915BEY2081X','rare_rabit',8.5,'FIXED',250,10000,array[250,500,1000,2000,3000,5000,7500,10000]::int[]),
('hubble','01KG536NHHD69C85Z9329QGST4','haute_sauce',8,'FIXED',500,2000,array[500,1000,2000]::int[]),
('hubble','01KP5SV66BXJ1MH4N7RBW6KFWC','next',4,'FIXED',1000,10000,array[1000,2000,5000,10000]::int[]),
('hubble','01HF7GDJ4HHZTH4TBRHC7XEFGX','polar-bear',4.5,'FLEXIBLE',500,500,'{}'::int[]),
('hubble','01K4Z115XD6SEXV8RDEK0ZWF6D','pizzahutoffline',6,'FIXED',250,5000,array[250,500,1000,1500,2000]::int[]),
('hubble','01KJCXYTZV9KTPR7YBM6WGRHFP','mmtbus',7.5,'FLEXIBLE',250,1000,'{}'::int[]),
('hubble','01J52NRVZQ9WZST5T083CFVAXQ','call-it-spring',9,'FIXED',500,10000,array[500,1000,1500,2000,2500,3000,5000,7500,10000]::int[]),
('hubble','01KV2H847EXH3F5K36QYTJK7D3','indriya',1.85,'FLEXIBLE',1000,199000,'{}'::int[]),
('hubble','01H8BSFA1NP07CQMGA8J5VX2WA','bally',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01M3HTCKF7JC3NJMND52H9YCZ0','columbia',10,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01KV01CZQN2EBBYA6Z66XKCNTP','hopscotch',3,'FLEXIBLE',1000,25000,'{}'::int[]),
('hubble','01J52NRVZQ6BTVT27KGRBA9EKG','inglot',9,'FIXED',500,10000,array[500,1000,1500,2000,2500,3000,5000,7500,10000]::int[]),
('hubble','01KV394HSNP6KDXSJ5YDAENWGQ','cordelia',9,'FIXED',1000,10000,array[1000,2500,5000,7500,10000]::int[]),
('hubble','01HKYV7H346TK669MFNN104ZSQ','donatekart',3.5,'FLEXIBLE',500,1000,'{}'::int[]),
('hubble','01HGATG9XF2JDBDRET8HKQG1YG','linen-club',10,'FLEXIBLE',100,100000,'{}'::int[]),
('hubble','01HF7H0376N6MY3QQKT82G057Q','mia',4,'FLEXIBLE',500,200000,'{}'::int[]),
('hubble','01KEHG58B6A03XER433DSTJQP6','lionsgate_play',14,'FIXED',449,999,array[449,999]::int[]),
('hubble','01KZKQNT3DYD8WAHR9HQ2FWQFK','whatsup_wellness',11,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01H8BSTET0GXZ2GYXB8PHXEXYB','satya-paul',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01HKYVS798ADG223FC4KKH2A6C','tgi-fridays',10.5,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01KQWJR833SC1SAVXRNMP52PKA','gobaby_travel',11,'FIXED',100,500,array[100,150,300,500]::int[]),
('hubble','01KMPWFJ3RDM1SE9JG8BVHBGCY','ritu_kumar',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01M19S2125PTAJ1XE4SWRDZATW','porter',7,'FIXED',1000,10000,array[1000,2000,3000,4000,5000,6000,7000,8000,9000]::int[]),
('hubble','01HKYV7J4H7J8MHRSXQY89V4JG','pcj-gold-coin-jewellery',0.4,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01H8BSTEB7DRY908YJ9SXS565Y','paul-smith',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01KMZGFKENJS42P6GSGDBMFD7B','wellbeing_nutrients',13,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01HGATGD3607DC245J73SAV99C','punjab-grill',8,'FLEXIBLE',500,50000,'{}'::int[]),
('hubble','01KEY8Z4VGH71EPGQ05P47RNRD','klook_1',6,'FIXED',1000,5000,array[1000,2000,5000]::int[]),
('hubble','01KZKP9J7BF7E2FGCQKTMT2P04','hoora',15,'FIXED',500,2000,array[500,1000,1500,2000]::int[]),
('hubble','01H25GVXC5G0X2PAAMQP6QMEWK','birkenstock',10,'FLEXIBLE',1000,20000,'{}'::int[]),
('hubble','01H8BSTG66ZH88FJEB4QTYP238','villeroy-and-boch',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01H2E9A0P9Q702ER5BHWNAYVNW','reliancesmart_test1',3,'FLEXIBLE',250,10000,'{}'::int[]),
('hubble','01KXX90MXNSSN91603786CYTKK','exitlag',3,'FIXED',475,1425,array[475,1425]::int[]),
('hubble','01HF7GXYM9RWD53H22FGPA8YJW','lawrence-and-mayo',8,'FLEXIBLE',100,20000,'{}'::int[]),
('hubble','01JXWAJ8QR9JK6RFG9KAA9F57R','frido',9,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01KXXAABF4QJNK0KWA4GN1EQTS','tasva',6,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01KFJNPR5ERPZMXA2QGEF9MSG1','district_1',4.5,'FIXED',100,10000,array[100,500,1000,1500,2000,2500,3000,3500,4000,4500,5000,6000,7000,8000,9000,10000]::int[]),
('hubble','01KJAM08RGP0TMQVTKEDD2M9V5','tridom',8,'FIXED',500,1000,array[500,750,1000]::int[]),
('hubble','01JHJ4AT3KQG9DC37CK4NWHKGQ','cello',11,'FLEXIBLE',100,10000,'{}'::int[]),
('hubble','01H558QVNZBHXYZ68D4KDX2R2W','hush-puppies',9,'FIXED',3000,7500,array[3000,4000,5000,6000,7000,7500]::int[]),
('hubble','01HHHWZY881RH97MP6JRKHKD4K','marks-and-spencer',9,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01HEDZ895FA2J2BNE9A3FR98RC','bodycraft',12,'FLEXIBLE',500,10000,'{}'::int[]),
('hubble','01J2BDEW9WYSZT17M2N7XR97QK','malabar-gold-coin',2,'FIXED',2000,10000,array[2000,3000,5000,10000]::int[]),
('hubble','01KM32V3KNN9VWT11NP0CV662S','candere_diamondjwellery',1.5,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01KN7ADTSXYBRZJEVJB70SK2SP','west_elm',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01H8BSJN8BKKE5NMMKXHD37DW6','g-star-raw',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01KM7XS9NP2C4GC0Q83F6CBZD0','shiva_organic',20,'FIXED',500,1000,array[500,1000]::int[]),
('hubble','01HYN8C2EWEDHW3XW0DVEFD313','siri-nature-roost',11,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01K31PF8TPQ6SX2HBY6Z00KYS5','funcity',8,'FIXED',750,2000,array[750,1000,2000]::int[]),
('hubble','01H8BSJPE7B0VV59NYYPAMQHN0','mothercare',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01H8BSJMY9CYCAYT0Q5235NWSY','gas-jeans',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01KN77PRVAQJEHKC6Z169STW44','abraham_and_thakore',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01H8BSTDW8XWQA263J8G60RNDN','kate-spade',13,'FLEXIBLE',1000,10000,'{}'::int[]),
('hubble','01HYN6G8FGT1K7Z40WV2HKNSBF','jhari-eco-stay',11,'FIXED',500,5000,array[500,1000,2000,5000]::int[]),
('hubble','01KNBQCKC8692V9MDE1WF9N2TE','nua_woman',23,'FIXED',500,2000,array[500,1000,2000]::int[])
on conflict (vendor,vendor_brand_id) do nothing;  -- V4 (30 Nov): running this file again never puts back old 20 Nov rates

-- ---------- V2 (22 Nov): buy mode for the site ----------
-- Site reads the mode. In partner checkout (sdk) the site gets the shopper's discount per brand = Hubble "User %" (user_disc, V4).
-- Client % (buy_disc) never goes to the browser.
create or replace function public.pp_gift_mode()
returns jsonb language sql stable security definer set search_path=public as $$
  select jsonb_build_object('mode',cf.buy_mode,
    'rates',case when cf.buy_mode='sdk' then (select coalesce(jsonb_object_agg(o.brand_id,coalesce(o.user_disc,0)),'{}'::jsonb)
                                              from public.pp_gift_offers o join public.pp_gift_brands b on b.id=o.brand_id
                                              where o.vendor='hubble' and o.status='ACTIVE' and not b.hidden) else '{}'::jsonb end)
  from public.pp_gift_config cf where cf.id=1;
$$;
revoke all on function public.pp_gift_mode() from public;
grant execute on function public.pp_gift_mode() to anon, authenticated;

-- V6 (2 Dec): one purchase = one row, even when the partner's webhook and the site save it at the same moment
-- (both checks ran before either row existed). Called after every save by both sides; whichever saves last joins them:
-- the site's 'reported' row goes, its reference stays on the webhook row (which has the real amount, status and code).
create or replace function public.pp_gift_order_merge(p_user uuid)
returns int language plpgsql security definer set search_path=public as $$
declare r record; n int := 0;
begin
  for r in select s.id sid, s.ref sref, s.info->>'event' sev, h.id hid
             from public.pp_gift_orders s
             join lateral (select h.id from public.pp_gift_orders h
                            where h.user_id=s.user_id and h.brand_id=s.brand_id and h.id<>s.id and h.info ? 'hook' and not (h.info ? 'site_ref')
                              and abs(extract(epoch from h.created_at-s.created_at))<7200
                            order by abs(extract(epoch from h.created_at-s.created_at)) limit 1) h on true
            where s.user_id=p_user and s.status='reported' and not (s.info ? 'hook') and s.created_at>now()-interval '2 hours'
  loop
    update public.pp_gift_orders set info=coalesce(info,'{}'::jsonb)||jsonb_strip_nulls(jsonb_build_object('site_ref',coalesce(r.sref,''),'event',r.sev)) where id=r.hid;
    delete from public.pp_gift_orders where id=r.sid;
    n := n+1;
  end loop;
  return n;
end $$;
revoke all on function public.pp_gift_order_merge(uuid) from public, anon, authenticated;
grant execute on function public.pp_gift_order_merge(uuid) to service_role;

-- Partner checkout says "payment done" -> we keep a row for My orders (max 20 a day per person)
create or replace function public.pp_gift_order_log(p jsonb)
returns jsonb language plpgsql security definer set search_path=public as $$
declare u uuid := auth.uid();
begin
  if u is null then return jsonb_build_object('ok',false,'error','sign in'); end if;
  if (select count(*) from public.pp_gift_orders where user_id=u and created_at>now()-interval '1 day')>=20 then return jsonb_build_object('ok',false,'error','limit'); end if;
  if not exists(select 1 from public.pp_gift_brands where id=p->>'brand') then return jsonb_build_object('ok',false,'error','unknown brand'); end if;
  -- V3 (30 Nov): never two rows for one purchase. Hubble's webhook (gift-sdk) may have saved it first:
  -- same reference, or this user's webhook order for this brand (last 2 h) that no site event has joined yet -> join it, no new row
  if coalesce(p->>'ref','')<>'' and exists(select 1 from public.pp_gift_orders where ref=left(p->>'ref',120) or info->>'site_ref'=left(p->>'ref',120)) then return jsonb_build_object('ok',true,'dup',true); end if;
  update public.pp_gift_orders o set info=coalesce(o.info,'{}'::jsonb)||jsonb_build_object('site_ref',left(coalesce(p->>'ref',''),120),'event',left(p->>'event',60))
   where o.id=(select id from public.pp_gift_orders where user_id=u and brand_id=p->>'brand' and info ? 'hook' and not (info ? 'site_ref')
               and created_at>now()-interval '2 hours' order by created_at desc limit 1);
  if found then return jsonb_build_object('ok',true,'dup',true); end if;
  insert into public.pp_gift_orders(user_id,brand_id,amount,pay,mode,status,ref,info)
  values(u,p->>'brand',nullif(p->>'amount','')::numeric,nullif(p->>'pay','')::numeric,'sdk','reported',left(p->>'ref',120),
         jsonb_strip_nulls(jsonb_build_object('event',left(p->>'event',60),'props',p->'props')));
  perform public.pp_gift_order_merge(u);  -- V6: webhook saved it at the same moment -> one row
  return jsonb_build_object('ok',true);
exception when others then return jsonb_build_object('ok',false,'error',sqlerrm);
end $$;
revoke all on function public.pp_gift_order_log(jsonb) from public, anon;
grant execute on function public.pp_gift_order_log(jsonb) to authenticated;

-- 2 Dec: card number + PIN for the shopper's own order page. Locked (AES-GCM) by the gift-sdk Edge Function with secret GIFT_CODE_KEY
-- before it is saved; the database never holds a readable code. Only gift-sdk {action:"codes"} opens it, and only for the order's own user.
alter table public.pp_gift_orders add column if not exists codes_enc text;
create or replace function public.pp_gift_my_orders()
returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'brand',o.brand_id,'name',b.name,'thumb',b.thumb_url,'amount',o.amount,'pay',o.pay,'status',o.status,'at',o.created_at,'demo',coalesce(o.ref,'') like 'DEMO-%','code',o.codes_enc is not null) order by o.created_at desc),'[]')
  from public.pp_gift_orders o left join public.pp_gift_brands b on b.id=o.brand_id where o.user_id=auth.uid();
$$;
revoke all on function public.pp_gift_my_orders() from public, anon;
grant execute on function public.pp_gift_my_orders() to authenticated;

-- ---------- V4 (30 Nov): Hubble brand list -> our brands (auto sync + Hubble export import) ----------
-- One function for both: Edge Function gift-sdk /sync (Hubble Brands API, daily + "Sync now") and Admin "Import Hubble export (CSV)".
-- Item keys: vid, name, status, user_disc, client_disc, denom_type, min, max, denoms[], categories[], redeem, expiry, how_to_use, terms, thumb, logo, product_type.
-- New ACTIVE brand on Hubble = added here. INACTIVE on Hubble = INACTIVE here. Full list (p_full) = any of our Hubble brands not in it = MISSING (hidden on the site).
-- The Brands API has no discount %, so a % is only changed when the item carries it (export file / webhook). Admin "Show" (hidden) is never touched.
create or replace function public.pp_gift_hubble_upsert(p_items jsonb, p_full boolean default false, p_source text default 'api')
returns jsonb language plpgsql security definer set search_path=public as $$
declare it jsonb; v text; bid text; st text; base text; k int; act int; res jsonb;
  seen text[] := '{}'; n_add int := 0; n_upd int := 0; n_inact int := 0; n_miss int := 0; n_skip int := 0; warn text;
  num_ud numeric; num_cd numeric; dn int[]; cats text[];
begin
  if not (coalesce(auth.role(),'')='service_role' or public.pp_ext_is_admin()) then return jsonb_build_object('ok',false,'error','not admin'); end if;
  if jsonb_typeof(p_items)<>'array' then return jsonb_build_object('ok',false,'error','no list'); end if;
  for it in select * from jsonb_array_elements(p_items) loop
    v := nullif(trim(it->>'vid'),'');
    if v is null or nullif(trim(it->>'name'),'') is null then n_skip := n_skip+1; continue; end if;
    seen := seen || v;
    st := upper(coalesce(nullif(trim(it->>'status'),''),'ACTIVE')); if st<>'ACTIVE' then st := 'INACTIVE'; end if;
    num_ud := case when (it->>'user_disc') ~ '^\s*-?[0-9]+(\.[0-9]+)?\s*$' then (it->>'user_disc')::numeric end;
    num_cd := case when (it->>'client_disc') ~ '^\s*-?[0-9]+(\.[0-9]+)?\s*$' then (it->>'client_disc')::numeric end;
    dn := case when jsonb_typeof(it->'denoms')='array' then (select coalesce(array_agg(round(x::numeric)::int order by round(x::numeric)),'{}') from jsonb_array_elements_text(it->'denoms') x where x ~ '^[0-9]+(\.[0-9]+)?$') else '{}' end;
    cats := case when jsonb_typeof(it->'categories')='array' then (select coalesce(array_agg(x),'{}') from jsonb_array_elements_text(it->'categories') x where trim(x)<>'') else '{}' end;
    select o.brand_id into bid from public.pp_gift_offers o where o.vendor='hubble' and o.vendor_brand_id=v;
    if bid is null then
      if st<>'ACTIVE' then n_skip := n_skip+1; continue; end if;      -- a brand Hubble has switched off is not added
      base := trim(both '-' from regexp_replace(lower(it->>'name'),'[^a-z0-9]+','-','g')); if base='' then base := 'brand'; end if;
      bid := left(base,60); k := 1;
      while exists(select 1 from public.pp_gift_brands where id=bid) loop k := k+1; bid := left(base,56)||'-'||k; end loop;
      insert into public.pp_gift_brands(id,name,product_type,redeem,expiry_months,categories,logo_url,thumb_url,how_to_use,terms)
      values(bid,left(it->>'name',120),coalesce(nullif(it->>'product_type',''),'Gift cards'),coalesce(nullif(upper(it->>'redeem'),''),'ONLINE'),
             case when (it->>'expiry') ~ '^[0-9]+$' then (it->>'expiry')::int end,cats,nullif(it->>'logo',''),nullif(it->>'thumb',''),
             nullif(it->>'how_to_use',''),nullif(it->>'terms',''));
      insert into public.pp_gift_offers(vendor,vendor_brand_id,brand_id,buy_disc,user_disc,denom_type,min_value,max_value,denoms,status,synced_at,raw)
      values('hubble',v,bid,coalesce(num_cd,0),num_ud,coalesce(nullif(upper(it->>'denom_type'),''),'FIXED'),
             nullif(it->>'min','')::numeric,nullif(it->>'max','')::numeric,dn,'ACTIVE',now(),jsonb_build_object('added_by',p_source,'added_at',now()));
      n_add := n_add+1;
    else
      update public.pp_gift_offers set status=st,
        user_disc=coalesce(num_ud,user_disc), buy_disc=coalesce(num_cd,buy_disc),
        denom_type=coalesce(nullif(upper(it->>'denom_type'),''),denom_type),
        min_value=coalesce(nullif(it->>'min','')::numeric,min_value), max_value=coalesce(nullif(it->>'max','')::numeric,max_value),
        denoms=case when cardinality(dn)>0 then dn else denoms end, synced_at=now(), updated_at=now()
      where vendor='hubble' and vendor_brand_id=v;
      update public.pp_gift_brands set
        redeem=coalesce(nullif(upper(it->>'redeem'),''),redeem),
        expiry_months=coalesce(case when (it->>'expiry') ~ '^[0-9]+$' then (it->>'expiry')::int end,expiry_months),
        logo_url=coalesce(nullif(it->>'logo',''),logo_url), thumb_url=coalesce(nullif(it->>'thumb',''),thumb_url),
        how_to_use=coalesce(nullif(it->>'how_to_use',''),how_to_use), terms=coalesce(nullif(it->>'terms',''),terms),
        categories=case when cardinality(categories)=0 then cats else categories end,  -- our page layout is set; only empty ones are filled
        updated_at=now()
      where id=bid;
      n_upd := n_upd+1; if st<>'ACTIVE' then n_inact := n_inact+1; end if;
    end if;
  end loop;
  if p_full then
    select count(*) into act from public.pp_gift_offers where vendor='hubble' and status='ACTIVE';
    if cardinality(seen) < greatest(20, act/2) then
      warn := 'Hubble list looked too short ('||cardinality(seen)||' brands), so nothing was marked missing';
    else
      update public.pp_gift_offers set status='MISSING', updated_at=now()
       where vendor='hubble' and status='ACTIVE' and not (vendor_brand_id = any(seen));
      get diagnostics n_miss = row_count;
    end if;
  end if;
  res := jsonb_strip_nulls(jsonb_build_object('ok',true,'at',now(),'source',p_source,'full',p_full,'in_list',cardinality(seen),
    'added',n_add,'updated',n_upd,'inactive',n_inact,'missing',n_miss,'skipped',n_skip,'warn',warn));
  update public.pp_gift_config set hubble_sync=res, updated_at=now() where id=1;
  return res;
end $$;
revoke all on function public.pp_gift_hubble_upsert(jsonb,boolean,text) from public, anon;
grant execute on function public.pp_gift_hubble_upsert(jsonb,boolean,text) to authenticated, service_role;

-- Check after running (one line at a time):
-- select count(*) from public.pp_gift_brands;            -- 478
-- select count(*) from public.pp_gift_brands_public();   -- 478 (nothing hidden)
-- select public.pp_gift_quote('tata-cliq',1000);
-- select public.pp_gift_mode();                           -- {"mode":"off","rates":{}}
-- select hubble_sync from public.pp_gift_config;          -- V4: last Hubble sync / import

-- V371 fix (23 Nov): Edge Functions (gift-sdk) read these tables with the service key; new tables did not get that access.
grant select, insert, update, delete on public.pp_gift_config, public.pp_gift_offers,
  public.pp_gift_brands, public.pp_gift_orders to service_role;
-- V4 fix (1 Dec): gift-sdk reads the shopper's 10-digit mobile from profiles (Hubble login); the service key had no read access
grant select on public.profiles to service_role;
-- V4 fix (1 Dec): webhook inserts new order rows (bigserial id) -> service key needs the id sequence too
grant usage, select on sequence public.pp_gift_orders_id_seq to service_role;
