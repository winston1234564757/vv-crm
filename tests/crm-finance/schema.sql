-- Synthetic, deliberately minimal schema. Only for a new throwaway cluster.
create role anon;
create role authenticated;
create role service_role;
create table profiles(id uuid primary key, role text not null);
create table settings(id uuid primary key default gen_random_uuid(), key text unique not null, value jsonb);
create table cash_registers(id uuid primary key, type text not null, name text not null,
  balance integer default 0 check(balance >= 0), updated_at timestamptz default now());
create table expense_categories(id uuid primary key, name text not null);
create table expenses(
  id uuid primary key default gen_random_uuid(), amount integer not null,
  category_id uuid not null references expense_categories, created_by uuid references profiles,
  paid_from_register_id uuid references cash_registers, paid_from_safe_id uuid, description text,
  created_at timestamptz default now(), paid_at timestamptz default now(),
  check(num_nonnulls(paid_from_safe_id,paid_from_register_id)=1)
);
create table transactions(
  id uuid primary key default gen_random_uuid(), amount integer not null,
  from_id uuid, to_id uuid, from_type text not null, to_type text not null,
  life_payout_recipient uuid, reference_type text, reference_id uuid, description text, created_by uuid references profiles,
  payment_method text check(payment_method in ('cash','cashless')),
  from_balance_before integer, from_balance_after integer, to_balance_before integer, to_balance_after integer,
  created_at timestamptz default now()
);
insert into profiles values
 ('11111111-1111-4111-8111-111111111111','owner'),
 ('22222222-2222-4222-8222-222222222222','manager'),
 ('33333333-3333-4333-8333-333333333333','sales');
insert into cash_registers values
 ('44444444-4444-4444-8444-444444444444','repairs','Cash',2000),
 ('55555555-5555-4555-8555-555555555555','cashless','Bank',2000);
insert into expense_categories values ('66666666-6666-4666-8666-666666666666','Test');
insert into settings(key,value) values ('finance_reinvest_fund','{"amount":4000,"other":true}');
insert into transactions(id,amount,from_type,to_type,reference_type)
 values('77777777-7777-4777-8777-777777777777',200,'cash_register','external','expense');
