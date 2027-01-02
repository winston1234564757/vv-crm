-- Used only by postgres.mjs on its throwaway PostgreSQL cluster.
create schema shop_private;
create type public.sale_type as enum ('online','retail');
create table sales(
 id uuid primary key default gen_random_uuid(), customer_id uuid, total_amount int not null,
 discount int, notes text, created_by uuid, sale_type sale_type, delivery_needed boolean,
 delivery_address text, delivery_tracking text, warranty_start date,warranty_end date,
 partner_id uuid,promo_code_used text,return_reason text,monobank_payment_id text,
 is_warranty boolean default false, status text default 'completed', shop_care_paid jsonb
);
create table payment_splits(id uuid primary key default gen_random_uuid(),sale_id uuid references sales,
 amount int not null,method text,cash_register_id uuid references cash_registers,cashless_channel text,
 fee_amount int,is_prepaid boolean default false);
create table sale_items(id uuid primary key default gen_random_uuid(),sale_id uuid references sales,
 item_type text,item_id uuid,quantity int,unit_price int,total_price int,unit_cost numeric);
create table client_orders(id uuid primary key, status text, deposit int, customer_id uuid, sale_id uuid,
 agreed_price int, shop_reservation jsonb,partner_id uuid,promo_code text,promo_applied_at_sale boolean);
create table shop_private.holds(order_id uuid,kind text,item_id uuid,quantity int);
create table shop_promotions(code text,used_count int,is_active boolean);
create table devices(id uuid primary key, status text,cost_price int,repair_cost int,updated_at timestamptz);
create table accessories(id uuid primary key,stock int,cost_price int,updated_at timestamptz);
create table parts(like accessories including all);
alter table transactions add column gross_amount int,add column fee_amount int,add column cashless_channel text;
alter table expense_categories alter column id set default gen_random_uuid(),add column safe_type text default 'opex';
insert into settings(key,value) values('finance_distribution_shares','{"reinvest_percent":40,"profit_percent":60}');
insert into accessories values ('88888888-8888-4888-8888-888888888888',10,400,now());
