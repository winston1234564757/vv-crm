"""Run from the repo root with Python, psycopg2 and PostgreSQL 16 binaries.
Creates a disposable cluster on loopback. Never reads the app's database configuration.
Set PG_BIN if the local PostgreSQL binaries are outside the default Windows path.
"""
import subprocess,os,tempfile,secrets,socket,threading,concurrent.futures as cf
import psycopg2 as pg
from psycopg2.extras import Json
from pathlib import Path
pgbin=Path(os.environ.get('PG_BIN', 'C:/Program Files/PostgreSQL/16/bin'))
def run(exe,*args):
 return subprocess.run([pgbin/(exe+'.exe' if os.name=='nt' else exe),*args],check=True,stdout=subprocess.DEVNULL,creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
with tempfile.TemporaryDirectory(prefix="mm-qa-") as td:
 base=Path(td)
 cluster=base/'cluster'
 pw=secrets.token_hex(25)
 (base/'pass').write_text(pw)
 with socket.socket() as sock:
  sock.bind(('127.0.0.1',0))
  port=sock.getsockname()[1]
 run('initdb','-D',cluster,'-U','postgres','--pwfile',base/'pass','--encoding=UTF8','--locale=C','--auth=scram-sha-256')
 run('pg_ctl','-D',cluster,'-o',f'-p {port} -h 127.0.0.1','-l',base/'log','-w','start')
 try:
  def connect():
   c=pg.connect(host='127.0.0.1',port=port,user='postgres',password=pw,dbname='postgres')
   c.autocommit=True
   return c
  db=connect()
  cur=db.cursor()
  def sql(q,params=None):
   cur.execute(q,params)
   if cur.description: return cur.fetchone()[0]
  print(sql('show server_version'))
  from uuid import uuid4
  def uid(): return str(uuid4())
  sql("""
  create role anon;
  create role authenticated;
  create role service_role;
  create type public.sale_type as enum ('store');
  create table profiles(id uuid,role text);
  create table devices(id uuid primary key,price int,type text,brand text,model text,storage text,color text,is_visible boolean default true,status text default 'in_stock');
  create table accessories(id uuid primary key,name text,price int,type text,stock int,is_visible boolean default true,status text default 'active');
  create table customers(id uuid primary key default gen_random_uuid(), name text,phone text unique,source text,created_at timestamptz default now());
  create table partners(id uuid,promo_code text,discount_percent int,status text);
  create table shop_bundles(trigger_device_type text,target_accessory_type text,discount_type text,discount_value int,priority int,is_active bool,starts_at timestamptz,ends_at timestamptz);
  create table shop_promotions(id uuid primary key default gen_random_uuid(),code text,discount_type text,discount_value int,max_discount_amount int,min_order_amount int default 0,applies_to text,usage_limit int,used_count int default 0,is_active bool default true,starts_at timestamptz,ends_at timestamptz);
  create table client_orders(id uuid primary key default gen_random_uuid(),order_no text default gen_random_uuid()::text,public_token text default gen_random_uuid()::text,customer_id uuid,agreed_price int,subtotal_amount int,bundle_discount_amount int,discount_amount int,partner_id uuid,promo_applied_at_sale bool,deposit int,notes text,source text,delivery_method text,delivery_address text,payment_note text,preferred_messenger text,messenger_contact text,promo_code text,status text default 'new',sale_id uuid);
  create table client_order_items(order_id uuid,item_type text,item_name text,unit_price int,quantity int,device_id uuid,accessory_id uuid,service_id uuid);
  create table sales(id uuid default gen_random_uuid(),customer_id uuid,total_amount int,discount int,notes text,created_by uuid,sale_type sale_type,delivery_needed boolean,delivery_address text,delivery_tracking text,warranty_start timestamptz,warranty_end timestamptz,partner_id uuid,promo_code_used text);
  create table sale_items(sale_id uuid,item_type text,item_id uuid,quantity int,unit_price int,total_price int,unit_cost int);
  create table payment_splits(sale_id uuid,amount int,method text,cash_register_id uuid,cashless_channel text,fee_amount int,is_prepaid bool);
  create table cash_registers(id uuid,type text,balance int);
  create table transactions(amount int,gross_amount int,fee_amount int,cashless_channel text,from_type text,from_id uuid,to_type text,to_id uuid,reference_type text,reference_id uuid,description text,created_by uuid,payment_method text,to_balance_before int,to_balance_after int);
  """)
  def migration(name):
   return Path('supabase/migrations/'+name+'.sql').read_text(encoding='utf-8-sig')
  sql(migration('20261115181000_atomic_order_promo_and_pos_sync').split('CREATE OR REPLACE FUNCTION public.process_pos_sale')[0])
  pos='CREATE OR REPLACE FUNCTION public.process_pos_sale'
  sql(pos+migration('20261121220000_cashless_channel_and_ledger_fields').split(pos)[1].split('$function$;')[0]+'$function$;')
  for _ in range(2): sql(migration('20261213210000_shop_checkout_holds'))
  print('Installed twice')
  device,acc,reg=uid(),uid(),uid()
  sql("insert into devices(id,price,type,model) values(%s,12000,'phone','Redmi'); insert into accessories(id,price,name,type,stock) values(%s,300,'Cable','cable',1); insert into cash_registers values(%s,'cash',0)",(device,acc,reg))
  def offer(item,qty=1):
   price=12000 if item==device else 300
   return dict(item_id=item,item_type='device' if item==device else 'accessory',quantity=qty,price=price)
  def data(*items,bundle=0,promo=0):
   total=sum(x['price']*x['quantity'] for x in items)
   return dict(customer_name='QA',customer_phone='0000000000',phone_key='000000000',preferred_messenger='call',delivery_method='pickup',reservation='pickup',items=items,expected=dict(subtotal=total,bundle=bundle,promo=promo,total=total-bundle-promo))
  def order(key,body,client=None):
   c=(client or db).cursor()
   c.execute('set role service_role')
   try:
    c.execute('select public.checkout_shop_order(%s,%s)',(key,Json(body)))
    return c.fetchone()[0]
   finally: c.execute('reset role')
  def race(body,retry=False):
   barrier=threading.Barrier(2)
   key=uid()
   def worker(i):
    conn=connect()
    try:
     barrier.wait(10)
     return order(key if retry else uid(),body,conn)
    except pg.Error as e:
     if e.pgcode=='MM001':return None
     raise
    finally:conn.close()
   with cf.ThreadPoolExecutor(2) as pool:
    results=list(pool.map(worker,[1,2]))
   if retry:
    assert results[0]['id']==results[1]['id'] and sum(bool(r.get('replayed')) for r in results)==1
   else:assert results.count(None)==1
   return next(x for x in results if x)
  def fails(fn,code='P0001'):
   try: fn()
   except pg.Error as e:
    if e.pgcode!=code:raise
    return
   raise AssertionError('Expected refusal')
  def cancel(o):sql("update client_orders set status='cancelled' where id=%s",(o['id'],))
  phone=data(offer(device))
  cable=data(offer(acc))
  fails(lambda:order(uid(),dict(phone,expected={})), 'MM002')
  assert sql('select count(*) from client_orders')==0 and sql('select count(*) from customers')==0
  for body in [phone,cable]:
   o=race(body)
   fails(lambda:sql("update client_orders set status='completed' where id=%s",(o['id'],)))
   fails(lambda:sql("delete from client_orders where id=%s",(o['id'],)))
   cancel(o)
   fails(lambda:sql("update client_orders set status='new' where id=%s",(o['id'],)))
  print('Passed simultaneous last device and accessory, stale totals, transitions')
  o=race(phone,True)
  sql("update client_orders set status='confirmed' where id=%s",(o['id'],))
  assert sql("select shop_hold_until > now()+interval '23 hours' from client_orders where id=%s",(o['id'],))
  fails(lambda:sql("update devices set status='sold'"))
  cancel(o)
  extended=order(uid(),dict(phone,reservation='extended'))
  sql("update client_orders set status='confirmed' where id=%s",(extended['id'],))
  assert sql("select shop_hold_until from client_orders where id=%s",(extended['id'],))==None
  actor=uid()
  sql("insert into profiles values(%s,'manager'); insert into cash_registers values(%s,'cashless',0)",(actor,uid()))
  def deposit(o,who,channel):
   sql('set role service_role')
   try:sql('select public.record_shop_deposit(%s,%s,%s)',(o['id'],who,channel))
   finally:sql('reset role')
  fails(lambda:deposit(extended,uid(),'transfer'))
  deposit(extended,actor,'transfer')
  fails(lambda:deposit(extended,actor,'transfer'))
  assert sql("select balance from cash_registers where type='cashless'")==1000
  assert sql("select shop_hold_until > now()+interval '167 hours' from client_orders where id=%s",(extended['id'],))
  cancel(extended)
  another=order(uid(),dict(phone,reservation='extended'))
  fails(lambda:deposit(another,actor,'terminal'))
  sql("update client_orders set status='confirmed' where id=%s",(another['id'],))
  deposit(another,actor,'terminal')
  assert sql("select balance from cash_registers where type='cashless'")==1987
  assert sql("select count(*) from transactions where gross_amount=1000")==2
  cancel(another)
  print('Passed guarded fee and transfer entries, duplicate payment and manual release')
  sql("update accessories set stock=4; insert into shop_promotions(code,usage_limit,discount_type,discount_value,applies_to) values('QA',1,'fixed',100,'all');insert into shop_bundles values('phone','cable','percent',10,0,true,null,null)")
  discount=dict(data(offer(device),offer(acc,2),bundle=30,promo=100),promo_code='QA')
  key=uid()
  o=order(key,discount)
  assert o['total']==12470
  fails(lambda:order(key,cable))
  fails(lambda:order(uid(),dict(data(offer(acc),promo=100),promo_code='QA')))
  fails(lambda:sql('update accessories set stock=1'))
  fails(lambda:sql('update shop_promotions set used_count=1'))
  assert sql("select count(*) from shop_private.holds")==3
  print('Passed retry, 24h/7d, bundle, promo and partial stock')
  def issue(body,order_id=None,amount=None):
   total=body['expected']['total']
   customer=sql('select id from customers limit 1')
   items=[dict(r,unit_price=r['price'],unit_cost=1) for r in body['items']]
   sql('set role authenticated')
   try:
    return sql("select public.process_pos_sale(%s,%s,0,null,'store',false,null,null,null,null,null,null,null,%s,%s,%s)",(customer,total,Json(items),Json([dict(method='cash',amount=amount or total,cash_register_id=reg)]),order_id))
   finally: sql('reset role')
  fails(lambda:issue(phone))
  fails(lambda:issue(dict(discount,items=[offer(acc)]),o['id']))
  fails(lambda:issue(discount,o['id'],amount=1))
  assert sql('select count(*) from shop_private.holds')==3
  assert issue(cable)
  assert issue(discount,o['id'])
  fails(lambda:issue(discount,o['id']))
  assert sql('select stock from accessories')==1 and sql("select status from devices")=='sold'
  assert sql('select used_count from shop_promotions')==1 and sql('select balance from cash_registers where type=\'cash\'')==12770
  assert sql('select public.shop_held_quantities()')=={}
  assert order(key,discount)['replayed']
  paid_device=uid()
  sql("insert into devices(id,price,type,model) values(%s,12000,'phone','Redmi')",(paid_device,))
  line=dict(offer(device),item_id=paid_device)
  paid=order(uid(),dict(data(line),reservation='extended'))
  sql("update client_orders set status='confirmed' where id=%s",(paid['id'],))
  deposit(paid,actor,'transfer')
  bank=sql("select id from cash_registers where type='cashless'")
  buyer=sql("select customer_id from client_orders where id=%s",(paid['id'],))
  sql("set role authenticated")
  assert sql("select public.process_pos_sale(%s,12000,0,null,'store',false,null,null,null,null,null,null,null,%s,%s,%s,1000,'cashless',%s)",(buyer,Json([dict(line,unit_price=12000,unit_cost=1)]),Json([dict(method='cash',amount=11000,cash_register_id=reg)]),paid['id'],bank))
  sql("reset role")
  assert sql("select balance from cash_registers where type='cash'")==23770
  assert sql("select balance from cash_registers where type='cashless'")==2987
  assert sql("select count(*) from payment_splits where is_prepaid and amount=1000")==1
  print('Passed transfer credited once with POS balance paid on collection')
  sql("""
  create table services(id uuid primary key, name text, is_visible bool, status text);
  create table repairs(id uuid primary key default gen_random_uuid(),customer_id uuid,device_name text,
    issue text,notes text,price int,source text,status text,is_warranty bool,client_order_id uuid,
    public_token text default gen_random_uuid()::text,tracking_token text default '1200',
    constraint qa_reject check(device_name <> 'QA rollback'));
  create table trade_in_requests(id uuid primary key default gen_random_uuid(),condition_note text,estimated_price int);
  insert into trade_in_requests(condition_note,estimated_price)
    values(E'Trade-In\r\nQA',1000),('Викуп за гроші',2000),('QA Trade-In',null);
  create schema storage;
  create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
  create table storage.objects(bucket_id text);
  insert into storage.objects values ('shop_intake'),('public');
  alter table storage.objects enable row level security;
  grant usage on schema storage to anon,authenticated;
  grant select,insert on storage.objects to anon,authenticated;
  create policy baseline on storage.objects for all using (true) with check (true);
  """)
  for _ in range(2):
   for name in ['20261214081500_trade_assessments','20261214083000_shop_intake_media','20261214084500_shop_repair_booking']:
    sql(migration(name))
  assert sql("select count(*) from trade_in_requests where (operation='exchange' and estimated_price=1000) or (operation='buyout' and estimated_price=2000) or (operation is null and condition_note='QA Trade-In')")==3
  assert sql("select count(*) from devices where trade_in_enabled")==0
  assert not sql("select public from storage.buckets where id='shop_intake'")
  for role in ('anon','authenticated'):
   sql('set role '+role)
   assert sql("select array_agg(bucket_id) from storage.objects")==['public']
   fails(lambda:sql("insert into storage.objects values ('shop_intake')"),'42501')
   fails(lambda:sql("select public.book_shop_repair(null,'{}')"),'42501')
   fails(lambda:sql("select * from shop_private.repair_requests"),'42501')
   sql('reset role')
  print('Passed double install, trade history, private photos and role checks')
  def booking(key,body):
   sql("set role service_role")
   try: return sql("select public.book_shop_repair(%s,%s)",(key,Json(body)))
   finally: sql("reset role")
  body=dict(customer_name='QA',customer_phone='+380000000000',phone_key='000000000',
            preferred_messenger='call',device_model='Redmi Note 13',delivery_method='pickup',
            visit='Завтра',summary='QA',works=['Екран','Батарея'],photos=[],quote=dict(minimum=5050,maximum=5650))
  key=uid()
  receipt=booking(key,body)
  assert receipt['total']==0 and receipt['order_no']=='1200'
  assert booking(key,body)==dict(receipt,replayed=True)
  fails(lambda: booking(key,dict(body,visit='Сьогодні')))
  assert sql("select count(*) from repairs where price=0 and public_token=%s and site_booking->'quote'->>'minimum'='5050'",(receipt['public_token'],))==1
  assert sql("select count(*) from client_order_items where order_id=%s and unit_price=0",(receipt['id'],))==2
  existing=sql("select count(*) from client_orders")
  rollback_key=uid()
  fails(lambda: booking(rollback_key,dict(body,device_model='QA rollback')),'23514')
  assert existing==sql("select count(*) from client_orders")
  assert sql("select count(*) from shop_private.repair_requests")==1
  fails(lambda: booking(rollback_key,dict(body,delivery_method='nova_poshta')))
  service=uid()
  sql("insert into services values(%s,'Diagnostic',false,'active')",(service,))
  mail=dict(body,delivery_method='nova_poshta',delivery_address='QA #12',service_id=service,quote=None)
  fails(lambda: booking(rollback_key,mail))
  sql("update services set is_visible=true where id=%s",(service,))
  assert booking(rollback_key,mail)['works']==['Diagnostic']
  assert sql("select count(*) from repairs where site_booking->>'visit' is null")==1
  print('Passed booking replay, zero payable, rollback, service availability and mail handover')
  sql("""
  create schema auth;
  create function auth.uid() returns uuid language sql as $$select current_setting('qa.actor',true)::uuid$$;
  alter table profiles add column full_name text default 'QA';
  alter table trade_in_requests add column storage text,add column status text default 'new',add column manager_note text;
  alter table devices alter column id set default gen_random_uuid(), add column purchase_id uuid, add column source text, add column source_reference text,
    add column cost_price int, add column repair_parts_replaced jsonb;
  create table purchases(id uuid primary key default gen_random_uuid(),created_by uuid,status text,payment_type text,
    received_at timestamptz,total_amount int,notes text,paid_at timestamptz,paid_from_safe_id uuid,paid_from_register_id uuid,
    updated_at timestamptz,supplier_id uuid);
  create table purchase_items(purchase_id uuid,item_type text,item_id uuid,quantity int,unit_price int,total_price int);
  alter table cash_registers add column name text default 'QA', add column updated_at timestamptz;
  alter table transactions add column from_balance_before int,add column from_balance_after int;
  grant update on trade_in_requests to authenticated;
  """)
  ledger=migration('20260812100000_transactions_balance_snapshot')
  for proc in ['account_apply','pay_purchase_atomic']:
   head='CREATE OR REPLACE FUNCTION public.'+proc+'('
   sql(head+ledger.split(head)[1].split('$fn$;')[0]+'$fn$;')
  for _ in range(2):sql(migration('20261214093000_trade_review'))
  target=uid()
  sql("insert into devices(id,model,price,trade_in_enabled) values(%s,'Redmi',12000,true)",(target,))
  trade=sql("select id from trade_in_requests where operation='exchange'")
  cash=sql("select id from trade_in_requests where operation='buyout'")
  def review(req,version,body,staff=actor,conn=None):
   c=(conn or db).cursor()
   c.execute("select set_config('qa.actor',%s,false)",(staff,))
   c.execute('set role authenticated')
   try:
    c.execute('select public.review_shop_trade(%s,%s,%s)',(req,version,Json(body)))
    return c.fetchone()[0]
   finally:c.execute('reset role')
  proposal=dict(action='save',status='reviewed',target_id=target,target_price=12000,bonus=500,estimated_price=8500,final_price=8000)
  approve=dict(action='approve',channel='phone')
  fails(lambda:review(trade,0,proposal,uid()),'42501')
  fails(lambda:review(trade,0,proposal))
  proposal.update(reason='Display')
  def race_two(job):
   gate=threading.Barrier(2)
   def run_job(i):
    conn=connect()
    try:
     gate.wait(10)
     return job(conn)
    except pg.Error as e:
     if e.pgcode=='P0001':return None
     raise
    finally:conn.close()
   with cf.ThreadPoolExecutor(2) as pool:return list(pool.map(run_job,[1,2]))
  results=race_two(lambda conn:review(trade,0,proposal,conn=conn))
  assert results.count(None)==1
  event=next(r for r in results if r)['review_history'][0]
  assert event['balance']==3500 and event['by']==actor and event['prior_estimate']==1000
  sql("update devices set price=13000 where id=%s",(target,))
  fails(lambda:review(trade,1,approve))
  sql("update devices set price=12000 where id=%s",(target,))
  for version,value in [(1,11500),(2,12000)]:
   r=review(trade,version,dict(proposal,final_price=value))
   assert r['review_history'][-1]['balance']==11500-value
  draft=review(trade,3,approve)
  assert review(trade,3,approve)==draft and draft['draft_id']
  fails(lambda:review(trade,4,proposal))
  fails(lambda:review(trade,4,dict(action='receive',draft_id=draft['draft_id'])))
  agreement=dict(action='difference',channel='store',draft_id=draft['draft_id'],agreement='Manual settlement',agreed_amount=500)
  fails(lambda:review(trade,4,dict(agreement,agreed_amount=499)))
  fails(lambda:review(trade,4,dict(agreement,agreement='  ')))
  sql('update devices set price=11000 where id=%s',(target,))
  fails(lambda:review(trade,4,agreement))
  sql('update devices set price=12000 where id=%s',(target,))
  balances=sql("select sum(balance) from cash_registers")
  counts=sql('select count(*) from transactions')
  recorded=review(trade,4,agreement)
  assert recorded['review_history'][-1]['agreement']=='Manual settlement'
  assert recorded['review_history'][-1]['balance']==-500
  fails(lambda:review(trade,5,agreement))
  assert balances==sql("select sum(balance) from cash_registers") and counts==sql('select count(*) from transactions')
  print('Passed separate difference agreement, stale price, no automatic payout')
  assert review(trade,5,dict(action='withdraw',reason='New offer',draft_id=draft['draft_id']))['draft_id'] is None
  assert sql('select count(*) from purchases')==0
  print('Passed role, concurrent editors, history, exchange price change, zero and negative differences, approval retry and withdrawal')
  review(cash,0,dict(action='save',status='reviewed',estimated_price=2000,final_price=2000))
  draft=review(cash,1,approve)
  take=dict(action='receive',draft_id=draft['draft_id'],category='tablet',brand='Redmi',model='Pad')
  fails(lambda:review(cash,2,take))
  receipts=race_two(lambda conn:review(cash,2,dict(take,received=True),conn=conn))
  assert receipts[0] and receipts[0]==receipts[1] and receipts[0]['purchase_id']
  purchase=receipts[0]['purchase_id']
  assert sql("select count(*) from devices where purchase_id=%s and source='buyout' and not is_visible and type='tablet'",(purchase,))==1
  assert sql('select count(*) from purchases')==sql('select count(*) from purchase_items')==1
  def pay(conn):
   c=conn.cursor()
   c.execute("select public.pay_purchase_atomic(%s,null,%s,'cash','cash_register',%s)",(purchase,actor,reg))
   return True
  before=sql("select balance from cash_registers where id=%s",(reg,))
  assert race_two(pay).count(True)==1
  assert sql("select balance from cash_registers where id=%s",(reg,))==before-2000
  assert sql("select count(*) from transactions where reference_id=%s",(purchase,))==1
  print('Passed duplicate buyout receipt, single hidden device and single purchase debit')
  sql('set role authenticated')
  fails(lambda:sql("update trade_in_requests set status='completed'"),'42501')
  sql('reset role')
  sql("insert into storage.objects values ('shop_reviews')")
  for _ in range(2):sql(migration("20261214130000_shop_review_stories"))
  entry=uid()
  fail_story="insert into shop_review_stories(id,category,alt,visible,consent,redacted,created_by,updated_by) values(%s,'repair','QA story',true,%s,%s,%s,%s)"
  for consent,clean in [(False,True),(True,False)]:
   fails(lambda:sql(fail_story,(entry,consent,clean,actor,actor)),'23514')
  sql(fail_story,(entry,True,True,actor,actor))
  fails(lambda:sql("update shop_review_stories set revoked_at=now()"),'23514')
  sql("update shop_review_stories set revoked_at=now(),visible=false,consent=false")
  fails(lambda:sql("update shop_review_stories set visible=true"),'23514')
  for role in ['anon','authenticated']:
   sql('set role '+role)
   fails(lambda:sql('select * from shop_review_stories'),'42501')
   assert sql("select count(*) from storage.objects where bucket_id='shop_reviews'")==0
   sql('reset role')
  print('Passed double review installation, private media, consent and revocation')
  for _ in range(2):sql(migration("20261214150000_repair_followups"))
  rid=sql("insert into repairs(status,source,price) values('received','site_booking',0) returning id")
  def follow(v,price=0,status='received',part='',channel='',contact='',staff=actor,role='authenticated',conn=None):
   c=(conn or db).cursor()
   c.execute("select set_config('qa.actor',%s,false)",(staff,))
   c.execute('set role '+role)
   try:
    c.execute('select public.save_repair_followup(%s,%s,%s,%s,%s,%s,%s,true)',(rid,v,status,price,contact,part,channel))
    return c.fetchone()[0]
   finally:c.execute('reset role')
  fails(lambda:follow(0,role='anon'),'42501')
  fails(lambda:follow(0,staff=uid()),'42501')
  fails(lambda:follow(0,channel='phone'))
  fails(lambda:follow(0,part='Display'))
  fails(lambda:follow(0,contact='2000-01-02T10:00'))
  assert follow(0)==1
  assert sql('select received_at is not null from repair_followups where repair_id=%s',(rid,))
  sql("update repairs set status='awaiting_parts',price=1500 where id=%s",(rid,))
  def confirm(v=2,price=1500,contact='2036-01-02T10:00',conn=None):
   return follow(v,price,'awaiting_parts','Display','phone',contact,conn=conn)
  fails(lambda:confirm(price=1600))
  assert confirm()==3
  fails(lambda:confirm())
  stamp=sql('select approved_at from repair_followups where repair_id=%s',(rid,))
  assert stamp and sql("select approved_price=1500 and next_contact_at='2036-01-02 08:00+00'::timestamptz from repair_followups where repair_id=%s",(rid,))
  def concurrent_save(i):
   client=connect()
   try:return confirm(3,contact='2036-01-02T11:0'+str(i),conn=client)
   except pg.Error as e:
    if e.pgcode!='P0001' or 'stale' not in str(e):raise
    return None
   finally:client.close()
  from concurrent.futures import ThreadPoolExecutor
  with ThreadPoolExecutor(2) as pool: assert list(pool.map(concurrent_save,[1,2])).count(4)==1
  assert sql('select approved_at from repair_followups where repair_id=%s',(rid,))==stamp
  for amount in (1800,1500):sql('update repairs set price=%s where id=%s',(amount,rid))
  assert sql('select approved_at is null and approval_channel is null and approved_price is null from repair_followups where repair_id=%s',(rid,))
  sql("update repairs set status='completed' where id=%s",(rid,))
  assert sql('select waiting_part is null and next_contact_at is null from repair_followups where repair_id=%s',(rid,))
  fails(lambda:follow(7,1500,'completed'))
  print('Passed repair follow-ups, permissions, check-in, price reset, concurrent save, Kyiv time and closure')
  sql("create table settings(key text primary key,value jsonb)")
  for _ in range(2):sql(migration('20261214160000_shop_delivery_terms'))
  np_phone=uid()
  sql("insert into devices(id,price,type,model) values(%s,12000,'phone','Redmi')",(np_phone,))
  def np_order(key,free):
   payload=dict(data(dict(item_id=np_phone,item_type='device',price=12000,quantity=1)),reservation='delivery',delivery_method='nova_poshta',delivery_address='QA warehouse',payment_note='cod',preferred_messenger=None,shipping_free=free)
   sql('set role service_role')
   try:return sql("select checkout_shop_delivery(%s,%s)",(key,Json(payload)))
   finally:sql('reset role')
  def threshold(value):
   sql("insert into settings values('storefront_config',%s) on conflict(key) do update set value=excluded.value",(Json(dict(free_shipping_threshold=value)),))
  before=sql("select count(*) from client_orders")
  key=uid()
  fails(lambda:np_order(key,True),'MM003')
  assert sql("select count(*) from client_orders")==before
  assert sql("select count(*) from shop_private.holds where item_id=%s",(np_phone,))==0
  threshold("12000")
  shipped=np_order(key,True)
  threshold(12001)
  assert np_order(key,True)['replayed']
  assert sql("select shop_np_free and shop_delivery_threshold=12000 from client_orders where id=%s",(shipped['id'],))
  cancel(shipped)
  fails(lambda:np_order(uid(),True),'MM003')
  paid=np_order(uid(),False)
  assert sql("select not shop_np_free and shop_delivery_threshold=12001 from client_orders where id=%s",(paid['id'],))
  cancel(paid)
  def local_order(key,method='courier_cash',free=False,address='QA street 2'):
   payload=dict(data(dict(item_id=np_phone,item_type='device',price=12000,quantity=1)),reservation='delivery',delivery_method='berezivka',delivery_address=address,payment_note=method,preferred_messenger=None,shipping_free=free)
   sql('set role service_role')
   try:return sql("select checkout_shop_delivery(%s,%s)",(key,Json(payload)))
   finally:sql('reset role')
  fails(lambda:local_order(uid(),'cod'))
  fails(lambda:local_order(uid(),address=''))
  fails(lambda:local_order(uid(),free=True),'MM003')
  local_key=uid()
  local=local_order(local_key,'manager_link')
  assert local['total']==12100 and local['delivery_fee']==100
  assert sql("select delivery_method='berezivka' and shop_local_fee=100 and agreed_price=12100 and deposit=0 and payment_note='manager_link' from client_orders where id=%s",(local['id'],))
  threshold(10000)
  assert local_order(local_key,'manager_link')['total']==12100
  fails(lambda:local_order(local_key))
  cancel(local)
  free=local_order(uid(),free=True)
  assert free['total']==12000 and free['delivery_fee']==0
  cancel(free)
  threshold(0)
  courier=local_order(uid())
  items=[dict(item_id=np_phone,item_type='device',price=12000,quantity=1,unit_price=12000,unit_cost=1)]
  def sell_local(total, paid=None):
   return sql("select public.process_pos_sale(customer_id,%s,0,null,'store',true,delivery_address,null,null,null,null,null,null,%s,%s,id) from client_orders where id=%s",(total,Json(items),Json([dict(method='cash',amount=total if paid is None else paid,cash_register_id=reg)]),courier['id']))
  before_balance=sql("select balance from cash_registers where id=%s",(reg,))
  fails(lambda:sell_local(12000))
  fails(lambda:sell_local(12100,12099))
  fails(lambda:sell_local(12100,12101))
  assert sql("select balance from cash_registers where id=%s",(reg,))==before_balance
  assert sql("select count(*) from shop_private.holds where order_id=%s",(courier['id'],))==1
  sale_id=sell_local(12100)
  assert sale_id
  threshold(100)
  assert sql("select shop_local_fee=100 and total_amount=12100 from sales where id=%s",(sale_id,))
  fails(lambda:sell_local(12100))
  # A terminal fee reduces the ledger credit, never the amount paid by the customer.
  np_phone=uid()
  sql("insert into devices(id,price,type,model) values(%s,12000,'phone','Redmi')",(np_phone,))
  threshold(0)
  mixed_order=local_order(uid())
  mixed_items=[dict(items[0],item_id=np_phone)]
  split=[dict(method='cash',amount=5001,cash_register_id=reg),
         dict(method='card',amount=7099,cash_register_id=bank,cashless_channel='terminal')]
  mixed_sale=sql("select public.process_pos_sale(customer_id,12100,0,null,'store',true,delivery_address,null,null,null,null,null,null,%s,%s,id) from client_orders where id=%s",(Json(mixed_items),Json(split),mixed_order['id']))
  assert sql("select sum(amount)=12100 and sum(fee_amount)=92 from payment_splits where sale_id=%s",(mixed_sale,))
  assert sql("select sum(amount)=12008 and sum(gross_amount)=12100 from transactions where reference_id=%s",(mixed_sale,))
  print('Passed exact courier splits, terminal fee, rollback of 1 UAH mismatch and retained hold')
  print('Passed courier cash, manual link without payment, waiver, stable retry and POS with delivery once')
  sql('set role authenticated')
  fails(lambda:sql("select checkout_shop_delivery(null,'{}')"),'42501')
  sql('reset role')
  print('Passed Nova Poshta threshold, payer snapshot, retry after campaign, rollback and access control')
  sql('set role anon')
  fails(lambda:sql('select public.shop_held_quantities()'),'42501')
  fails(lambda:sql('select * from shop_private.requests'),'42501')
  fails(lambda:sql("select public.checkout_shop_order(null,'{}')"),'42501')
  print('Passed POS, failed payment rollback, single debit, replay, anonymous access checks')
  sql('reset role')
  for _ in range(2): sql(migration('20261214190000_shop_care_offers'))
  owner,phone_id=uid(),uid()
  sql("insert into profiles(id,role) values(%s,'owner')",(owner,))
  sql("insert into devices(id,type,price,brand,model) values(%s,'phone',12000,'Redmi','Note 13')",(phone_id,))
  snapshot=sql("select shop_private.care_device(d) from devices d where id=%s",(phone_id,))
  pack=dict(device=snapshot,model_id='rn-13',model_label='Redmi Note 13',tier='optimal',price=2740,category='phone')
  def care_read(history=False):
   return sql("select public.shop_care_prices(%s,%s)",(phone_id,history))
  def care_price(revision,offer=pack,staff=owner,kind='display',connection=None):
   cursor=(connection or db).cursor()
   cursor.execute("select public.set_shop_care_price(%s,%s,%s,%s,%s)",(staff,phone_id,kind,revision,Json(offer) if offer else None))
   return cursor.fetchone()[0]
  for r in ('anon','authenticated'):
   sql('set role '+r)
   fails(care_read,'42501')
   fails(lambda:care_price(0),'42501')
   sql('reset role')
  sql("set role service_role")
  fails(lambda:care_price(0,staff=actor),'42501')
  fails(lambda:care_price(0,dict(pack,category='laptop')),'MM004')
  fails(lambda:care_price(0,dict(pack,price=0)),'23514')
  assert care_price(0)==1
  assert care_price(0,dict(pack,price=800),kind='battery')==1
  assert len(care_read())==2 and all(row['current'] for row in care_read())
  fails(lambda:care_price(0),'MM004')
  def concurrent_price(amount):
   conn=connect()
   try:return care_price(1,dict(pack,price=amount),connection=conn)
   except pg.Error as e:
    if e.pgcode!='MM004': raise
    return None
   finally:conn.close()
  with cf.ThreadPoolExecutor(2) as pool: assert list(pool.map(concurrent_price,[2750,2800])).count(2)==1
  assert care_price(2,None)==3
  assert len(care_read(True))==4 and len(care_read())==2
  assert [row['kind'] for row in care_read() if row['active'] and row['current']]==['battery']
  sql("reset role")
  for _ in range(2): sql(migration('20261219194500_shop_care_requests'))
  line=dict(item_id=phone_id,item_type='device',quantity=1,price=12000)
  battery=dict(device_id=phone_id,kind='battery',tier='optimal',price=800)
  def request_care(key,picks,**options):
   payload=dict(data(line),care=picks,**options)
   return sql('select public.checkout_shop_care(%s,%s)',(key,Json(payload)))
  for role in ('anon','authenticated'):
   sql('set role '+role)
   fails(lambda:request_care(uid(),[battery]),'42501')
   sql('reset role')
  count_before=sql('select count(*) from client_orders')
  for wrong in ([],[battery,battery],[dict(battery,price=1)],[dict(battery,device_id=uid())],
                [dict(battery,tier='original')],[dict(battery,kind='display',price=2740)]):
   fails(lambda:request_care(uid(),wrong),'MM005')
  assert count_before==sql('select count(*) from client_orders')
  assert not sql("select count(*) from shop_private.holds where item_id=%s",(phone_id,))
  key=uid()
  placed=request_care(key,[battery])
  assert placed['total']==12000 and request_care(key,[battery])['replayed']
  fails(lambda:request_care(key,[dict(battery,price=1)]))
  assert sql('select shop_care_requests from client_orders where id=%s',(placed['id'],)) == [dict(battery,revision=1,model='Redmi Note 13')]
  cancel(placed)
  assert care_price(3)==4
  display=dict(battery,kind='display',price=2740)
  sql("update settings set value='{}' where key='storefront_config'")
  placed=request_care(uid(),[display,battery],delivery_method='berezivka',reservation='delivery',shipping_free=False,
                      payment_note='manager_link',delivery_address='Address 1')
  assert placed['total']==12100
  assert len(sql('select shop_care_requests from client_orders where id=%s',(placed['id'],)))==2
  cancel(placed)
  print('Passed Care requests, replay, stale quote rollback, price lock, roles and delivery')
  sql("update devices set price=11500 where id=%s",(phone_id,))
  assert not any(row['current'] for row in care_read())
  fails(lambda:care_price(4),'MM004')
  print('Passed Care 365+ owner, snapshot, dual coverage, concurrent revision, withdrawal and history')

  sql("alter table sales add column status text default 'completed',add column created_at timestamptz default now()")
  for _ in range(2): sql(migration('20261219200000_shop_care_sale'))
  sql("update devices set price=12000 where id=%s",(phone_id,))
  cash=uid()
  sql("insert into cash_registers(id,type,balance) values(%s,'repairs',0)",(cash,))
  def sale_input(o,care_amount,prepaid=0):
   due=o['total']+care_amount-prepaid
   return dict(p_order_id=o['id'],p_customer_id=sql("select customer_id from client_orders where id=%s",(o['id'],)),
     p_total_amount=o['total']+care_amount,p_deposit=prepaid,p_discount=0,p_sale_type='store',p_delivery_needed=True,
     p_items=[dict(line,unit_price=12000,unit_cost=7000)],
     p_payments=[dict(amount=due,cash_register_id=cash,method='cash')])
  def care_sell(args,choices,who=owner):
   return sql('select checkout_care_sale(%s,%s,%s)',(who,Json(args),Json(choices)))
  def choices(o):
   return sql('select shop_care_requests from client_orders where id=%s',(o['id'],))
  def pool(name):
   return sql("select (value->>'amount')::integer from settings where key=%s",('finance_'+name+'_fund',))
  courier_order=request_care(uid(),[display,battery],delivery_method='berezivka',reservation='delivery',shipping_free=False,
                      payment_note='manager_link',delivery_address='Address 1')
  picked=choices(courier_order)
  pay=sale_input(courier_order,3540)
  for r in ('anon','authenticated'):
   sql('set role '+r)
   fails(lambda:care_sell(pay,picked),'42501')
   sql('reset role')
  fails(lambda:care_sell(pay,picked,uid()),'42501')
  fails(lambda:care_sell(pay,[picked[0],picked[0]]),'MM006')
  fails(lambda:care_sell(pay,[dict(picked[0],price=1)]),'MM006')
  fails(lambda:care_sell(dict(pay,p_payments=[dict(pay['p_payments'][0],amount=15639)]),picked),'MM006')
  sql("insert into settings(key,value) values('finance_distribution_shares','{\"reinvest_percent\":105}')")
  fails(lambda:care_sell(pay,picked),'MM006')
  assert sql("select balance from cash_registers where id=%s",(cash,))==0
  assert sql("select count(*) from shop_private.holds where item_id=%s",(phone_id,))==1
  sql("update settings set value='{\"reinvest_percent\":40}' where key='finance_distribution_shares'")
  sale=care_sell(pay,picked)
  assert sql('select shop_care_issued_on is null and shop_local_fee=100 and total_amount=15640 from sales where id=%s',(sale,))
  assert pool('profit')==3060 and pool('reinvest')==12580
  fails(lambda:care_sell(pay,picked),'MM006')
  assert sql("select balance from cash_registers where id=%s",(cash,))==15640
  def received(day,who=owner):
   return sql("select issue_shop_care(%s,%s,(now() at time zone 'Europe/Kyiv')::date + %s)",(who,sale,day))
  fails(lambda:received(1),'MM007')
  fails(lambda:received(-1),'MM007')
  fails(lambda:received(0,uid()),'42501')
  assert received(0)==received(0)
  sql("update sales set created_at=now()-interval '2 days' where id=%s",(sale,))
  fails(lambda:received(-1),'MM007')
  phone_id=uid()
  sql("insert into devices(id,type,price,brand,model) values(%s,'phone',12000,'Redmi','Note 13')",(phone_id,))
  line['item_id']=phone_id
  battery['device_id']=phone_id
  pack['device']['id']=phone_id
  assert care_price(0,dict(pack,price=800),kind='battery')==1
  pickup=request_care(uid(),[battery],reservation='extended')
  sql("update client_orders set deposit=1000,status='confirmed' where id=%s",(pickup['id'],))
  pay=sale_input(pickup,800,1000)
  pay.update(p_deposit_method='cash',p_deposit_register_id=cash,p_delivery_needed=False)
  sale=care_sell(pay,choices(pickup))
  assert sql("select shop_care_issued_on=(now() at time zone 'Europe/Kyiv')::date from sales where id=%s",(sale,))
  assert sql("select balance from cash_registers where id=%s",(cash,))==27440
  assert pool('profit')+pool('reinvest')==27440
  print('Passed Care POS, role gates, deposit, full Care reinvestment, rollback, replay and handover')

  for _ in range(2): sql(migration('20261220171500_shop_repair_models'))
  def save_model(staff=owner,model=None,rev=0,costs='{"battery_optimal":720}',name="QA Note 99"):
   return sql("select save_shop_repair_model(%s,%s,%s,'phone','QA',%s,%s::jsonb)",(staff,model,rev,name,costs))
  fails(lambda:save_model(actor),'42501')
  for bad in ('{}','{"battery_optimal":0}','{"display_standard":1.2}','{"other":300}','{"battery_original":"200"}'):
   fails(lambda:save_model(costs=bad),'22023')
  model=save_model()
  fails(lambda:save_model(name="qa NOTE-99"),'23505')
  assert save_model(owner,model,1,'{"display_original":3500}')==model
  fails(lambda:save_model(owner,model,1),'MM004')
  assert sql("select shop_repair_models()->0->>'revision'")=='2'
  assert sql("select not has_function_privilege('authenticated','public.shop_repair_models()','execute')")
  print('Passed shared repair prices, permissions, duplicates, validation and stale changes')

 finally:
  if 'db' in globals(): db.close()
  run('pg_ctl','-D',cluster,'-m','fast','-w','stop')
