-- خدمة وسائل الإيضاح – database schema (Supabase / PostgreSQL)
-- Run once in Supabase: SQL Editor → New query → paste → Run.
-- All tables have Row Level Security ON with no policies, so only the backend
-- (which uses the service key) can read or write them.

create extension if not exists pgcrypto;

-- ── Users ───────────────────────────────────────────────────────────────
create table if not exists app_users (
  id            uuid primary key default gen_random_uuid(),
  title         smallint check (title in (0, 1)),            -- 0 = أنكل, 1 = ميس
  name          text not null,
  phone         text not null unique,
  password_hash text not null,
  role          text not null default 'servant' check (role in ('servant', 'coord', 'admin')),
  ministry      smallint check (ministry between 0 and 9),   -- index into MINISTRIES (shared/text.js)
  created_at    timestamptz not null default now()
);

-- ── Items ───────────────────────────────────────────────────────────────
create table if not exists items (
  id             uuid primary key default gen_random_uuid(),
  name_ar        text not null,
  name_en        text,
  name_norm      text not null,                                -- normalised name for duplicate checks
  description    text default '',
  category       text default '',
  total_quantity integer not null default 1 check (total_quantity >= 0),
  price          numeric(10,2) not null default 0 check (price >= 0),
  images         text[] not null default '{}',                 -- storage paths in bucket item-photos
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create unique index if not exists items_name_norm_active on items (name_norm) where is_active;
create index if not exists items_category on items (category);

-- ── Orders (bookings) ───────────────────────────────────────────────────
create table if not exists orders (
  id           uuid primary key default gen_random_uuid(),
  item_id      uuid not null references items(id),
  user_id      uuid not null references app_users(id),
  ministry     smallint,                                       -- null = internal team booking (not billed)
  quantity     integer not null check (quantity > 0),
  booking_date date not null,
  start_min    integer not null check (start_min between 0 and 1440),
  end_min      integer not null check (end_min between 0 and 1440 and end_min > start_min),
  notes        text default '',
  fee          numeric(10,2) not null default 0,
  status       text not null default 'active' check (status in ('active', 'returned', 'cancelled')),
  paid         boolean not null default false,
  paid_at      timestamptz,
  returned_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists orders_item on orders (item_id);
create index if not exists orders_user on orders (user_id);
create index if not exists orders_ministry on orders (ministry);
create index if not exists orders_status on orders (status);

-- ── Items with live availability ────────────────────────────────────────
create or replace view items_live with (security_invoker = true) as
select i.*,
       greatest(i.total_quantity - coalesce((select sum(o.quantity) from orders o
                where o.item_id = i.id and o.status = 'active'), 0), 0)::int as available
from items i;

-- ── Atomic booking: locks the item row so two people can never take the last unit ──
create or replace function create_order(
  p_item uuid, p_user uuid, p_qty int, p_date date, p_start int, p_end int, p_notes text
) returns orders language plpgsql security definer set search_path = public as $$
declare
  it items; u app_users; reserved int; o orders;
begin
  select * into it from items where id = p_item and is_active for update;
  if not found then raise exception 'ITEM_NOT_FOUND'; end if;
  select * into u from app_users where id = p_user;
  if not found then raise exception 'USER_NOT_FOUND'; end if;
  select coalesce(sum(quantity), 0) into reserved from orders where item_id = p_item and status = 'active';
  if p_qty < 1 or reserved + p_qty > it.total_quantity then
    raise exception 'NOT_ENOUGH:%', greatest(it.total_quantity - reserved, 0);
  end if;
  insert into orders (item_id, user_id, ministry, quantity, booking_date, start_min, end_min, notes, fee)
  values (p_item, p_user, case when u.role = 'admin' then null else u.ministry end,
          p_qty, p_date, p_start, p_end, coalesce(p_notes, ''), it.price * p_qty)
  returning * into o;
  return o;
end $$;

-- ── Security: RLS on, no policies → only the service key (backend) has access ──
alter table app_users enable row level security;
alter table items     enable row level security;
alter table orders    enable row level security;
revoke all on items_live, items, orders, app_users from anon, authenticated;
-- The backend's service role needs explicit access (projects may not auto-grant new tables).
grant usage on schema public to service_role;
grant all on items_live, items, orders, app_users to service_role;
grant execute on function create_order(uuid, uuid, int, date, int, int, text) to service_role;
revoke all on function create_order(uuid, uuid, int, date, int, int, text) from public, anon, authenticated;

-- ── Photo bucket (public read; uploads only through the backend) ────────
insert into storage.buckets (id, name, public)
values ('item-photos', 'item-photos', true)
on conflict (id) do nothing;
