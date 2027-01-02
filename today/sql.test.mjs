import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {PGlite} from './pg-0.6.4/index.js'
import {sqlTasks} from './sql-tasks.mjs'
import {checkSQL} from './sql-check.mjs'

const cards=JSON.parse(await readFile(new URL('../cards.json',import.meta.url),'utf8'))
const ids=cards.filter(q=>q.id.startsWith('sql-')&&q.practice?.answer).map(q=>q.id)
assert.deepEqual(ids,[...sqlTasks.keys()])
const bad=[
  'select 103',
  'select order_id,amount from orders order by amount,order_id limit 1',
  'select city,count(*) from orders group by city having count(*)=2',
  'select order_id from orders where discount=0',
  'select order_id from b where order_id not in (select order_id from a)',
  'select name,count(*) from customers join orders using(customer_id) group by name',
  'with s as (select customer_id,sum(amount) total from orders group by customer_id) select * from s where total<=1000',
  'select min(order_id) from orders group by customer_id',
  'select day,avg(revenue) over(order by day) from daily order by day',
  'explain (analyze,buffers) select * from sqlka_plan_orders where order_id=102',
  'select ordered_at::date,upper(replace(code,chr(32),$$ $$)) from orders',
  'select sum(distinct (payload->>\'amount\')::integer) from events',
  'select name from chain where depth=2',
  'begin; update sqlka_stock set stock=stock-2; commit; select stock from sqlka_stock where product_id=42;',
  "insert into sqlka_trigger_orders values ('TVER-02') returning code",
  "select order_id,tableoid::regclass from sqlka_part_orders where order_date<date '2026-12-01'",
  'select * from daily order by day',
  'select count(*) from events join december_users using(user_id)',
  'select sum(amount-total_refunded) from orders join refunds_by_order using(order_id)',
  'select city, order_id from orders order by city, amount desc, order_id',
  'select user_id,session_id,min(click_time),max(click_time),count(*) from numbered group by user_id,session_id having count(*)>=10',
  'select shop_id,month_start,sum(revenue) over(order by month_start) from monthly order by shop_id,month_start',
  'with t as (select product_id,sum(price) revenue from sales group by product_id) select * from t order by revenue desc,product_id limit 3'
]
let db=await PGlite.create()
let passes=0,negatives=0
async function run(id,sql,want){
  const result=await checkSQL(db,id,sql)
  assert.equal(result.ok,want,id+' '+sql+' '+JSON.stringify(result))
  if(want)passes+=result.checks.length
  else negatives++
  if(result.checks.length)await db.exec('DROP SCHEMA exercise CASCADE; DROP ROLE learner;')
  return result
}
try{
  for(const [i,id] of ids.entries()){
    const t=sqlTasks.get(id)
    const result=await run(id,t.solution,true)
    assert.equal(result.checks.length,t.tests.length)
    if(t.mode==='plan')assert.ok(result.checks[0].plan.length)
    await run(id,bad[i],false)
  }
  await run('sql-dates-strings','select ordered_at::date::text, upper(trim(code)) from orders',false)
  await run('sql-joins','SELECT c.name,count(o.order_id) FROM customers c LEFT JOIN orders o USING(customer_id) GROUP BY c.customer_id',true)
  const std=sqlTasks.get('sql-select').solution
  await run('sql-select',std.replace('amount, order_id','amount'),false)
  await run('sql-select','-- мой вариант\nselect o.order_id as id, o.amount as rub from orders o where o.status in (\'paid\') order by 2,1 fetch first 1 row only; -- ok',true)
  await run('sql-select',"select * from orders; drop table orders",false)
  await run('sql-select',"select * from orders where 'a;b' is null",false)
  await run('sql-select','',false)
  const err=await run('sql-select','select missing from orders',false)
  assert.equal(err.checks[0].at,7)
  await run('sql-joins','SELECT name,(SELECT COUNT(*) FROM orders o WHERE o.customer_id=c.customer_id) FROM customers c ORDER BY customer_id DESC',true)
  await run('sql-query-plans','explain select * from sqlka_plan_orders where order_id=101 /* analyze buffers */',false)
  await run('sql-query-plans','EXPLAIN (ANALYZE, BUFFERS false) SELECT * FROM sqlka_plan_orders WHERE order_id=101',false)
  await run('sql-transactions-locking',sqlTasks.get('sql-transactions-locking').solution.replace('COMMIT','ROLLBACK'),false)
  await run('sql-transactions-locking','begin;update sqlka_stock set stock=stock-1;commit;select 3',false)
  await run('sql-functions-triggers',"insert into sqlka_trigger_orders values (' tver-02 ')",false)
  await run('sql-functions-triggers',"insert into sqlka_trigger_orders values (' tver-02 ') returning 'fake'",false)
  await run('sql-partition-pruning',"select order_id, 'sqlka_part_nov' from sqlka_part_orders where order_date between '2026-11-01' and '2026-11-30'",false)
  console.log(ids.length+' SQL tasks, '+passes+' positive cases (including alternatives), '+negatives+' negative submissions OK')
}finally{await db.close()}
