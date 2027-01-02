-- B06 extension to the isolated B05 fixture.
alter table devices add column purchase_id uuid, add column brand text default 'Test', add column model text default 'Unit';
alter table parts add column purchase_id uuid, add column name text default 'Screen',
 add column status text default 'transit', add column payment_status text default 'paid',
 add column debt_amount int default 0, add column payment_due_date date,
 add column paid_at timestamptz, add column paid_from_safe_id uuid;
create table purchases(id uuid primary key,status text);
create table purchase_items(id uuid primary key default gen_random_uuid(),purchase_id uuid,item_id uuid,item_type text);
create table safes(id uuid primary key,name text,balance int,balance_cash int,balance_cashless int,
 updated_at timestamptz, check(balance=balance_cash+balance_cashless and least(balance_cash,balance_cashless)>=0));
create table inventory_movements(id uuid primary key default gen_random_uuid(),item_type text,item_id uuid,
 quantity_change int,reason text,reference_id uuid,created_by uuid,note text,unit_cost int);
