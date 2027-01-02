import {sqlTasks} from './sql-tasks.mjs?v=1'

const options={rowMode:'array',parsers:{1082:String,1114:String,1184:String}}
const query=(db,sql,args=[])=>db.query(sql,args,options)
const fail=message=>{throw new Error(message)}
const tip='Таблицы уже созданы. Напиши только запрос к ним, без начальных строк из примера.'

// Keep original positions for diagnostics. PostgreSQL parses each submitted statement
// via the single-statement protocol. The mask is for task-specific instructions only.
function statements(input){
  const mask=input.replace(/--[^\n]*|\/\*[\s\S]*?\*\/|'(?:''|[^'])*'|"(?:""|[^"])*"|(\$(?:[a-z_]\w*)?\$)[\s\S]*?\1/gi,
    x=>(x.startsWith('--')||x.startsWith('/*')?' ':'x')+' '.repeat(x.length-1))
  let start=0
  const pieces=[]
  for(const segment of mask.split(';')){
    if(segment.trim())pieces.push({sql:input.slice(start,start+segment.length),mask:segment.toLowerCase(),start})
    start+=segment.length+1
  }
  return pieces
}

function validate(task,parts){
  if(!parts.length)fail('Введи запрос в поле решения.')
  const {mode}=task, [first,update,commit,read]=parts
  if(mode==='stock'){
    if(!/^\s*(begin(?:\s+(?:work|transaction))?|start\s+transaction)\s*$/.test(first.mask))
      fail('Начни явную транзакцию для списания.')
    if(!/^\s*update\b/.test(update?.mask))fail('Внутри транзакции нужен UPDATE товара № 42.')
    if(!/^\s*(?:commit|end)(?:\s+(?:work|transaction))?\s*$/.test(commit?.mask))
      fail('Зафиксируй списание перед проверкой остатка.')
    if(parts.length!==4||!/^\s*(select|with)\b/.test(read?.mask))
      fail('После фиксации выполни один SELECT остатка товара № 42.')
    return
  }
  if(parts.length!==1)fail('Здесь нужен один запрос. '+tip)
  const m=first.mask
  if(mode==='plan'){
    if(!/^\s*explain\b/.test(m))fail('Здесь нужен план выполнения. Начни с EXPLAIN.')
    const pos=m.search(/\b(select|with)\b/)
    if(pos<0)fail('Добавь SELECT для поиска заказа № 101.')
    const params=m.slice(0,pos)
    if(!/\banaly[sz]e\b/.test(params)||!/\bbuffers\b/.test(params)||
      /\b(?:analy[sz]e|buffers)\s+(?:false|off|0)\b/.test(params))
      fail('План должен включать фактическое выполнение и статистику обращений к буферам.')
    first.inner=first.sql.slice(pos)
    return
  }
  if(mode==='trigger'){
    if(!/^\s*(insert|with)\b/.test(m)||!/\breturning\b/.test(m))
      fail('Вставь исходный код и получи его сохранённое значение одним INSERT с RETURNING.')
    return
  }
  if(!/^\s*(?:(?:select|with|table)\b|\()/.test(m))fail(tip)
  if(mode==='cte'&&!/\bwith\b/.test(m))fail('По условию сначала посчитай итог в CTE с помощью WITH.')
  if(mode==='partition'&&(!/\btableoid\b/.test(m)||!/\bregclass\b/.test(m)||!/\border_date\b/.test(m)))
    fail('Отбери строки по order_date и получи имя реального раздела через tableoid::regclass.')
  const supplied=m.match(/\bwith\s+(\w+)\s*\([^)]*\)\s+as\s*\(\s*values\b/)
  if(supplied&&task.tables.some(x=>x.name===supplied[1]))fail(tip)
}

async function prepare(db,t){
  await db.exec('CREATE ROLE learner; CREATE SCHEMA exercise; SET search_path TO exercise; GRANT USAGE ON SCHEMA exercise TO learner;')
  for(const table of t.tables){
    const fields=table.columns.map(pair=>pair.join(' ')).join(', ')
    const primary=t.mode==='plan'||t.mode==='stock'||table.name==='customers'?', PRIMARY KEY ('+table.columns[0][0]+')':''
    const split=t.mode==='partition'?' PARTITION BY RANGE (order_date)':''
    await db.exec('CREATE TABLE '+table.name+' ('+fields+primary+')'+split)
  }
  if(t.mode==='partition')await db.exec(
    "CREATE TABLE sqlka_part_nov PARTITION OF sqlka_part_orders FOR VALUES FROM ('2026-11-01') TO ('2026-12-01');"+
    "CREATE TABLE sqlka_part_dec PARTITION OF sqlka_part_orders FOR VALUES FROM ('2026-12-01') TO ('2027-01-01');"+
    "CREATE TABLE sqlka_part_other PARTITION OF sqlka_part_orders DEFAULT;")
  if(t.mode==='trigger')await db.exec(
    "CREATE FUNCTION clean_code() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN "+
    "IF current_user='learner' AND NEW.code IS DISTINCT FROM ' tver-02 ' THEN "+
    "RAISE EXCEPTION 'Передай исходный код tver-02 с одним пробелом с каждой стороны. Его изменит триггер.'; END IF; "+
    "NEW.code := UPPER(TRIM(NEW.code)); RETURN NEW; END; $$; "+
    "CREATE TRIGGER clean_order_code BEFORE INSERT ON sqlka_trigger_orders FOR EACH ROW EXECUTE FUNCTION clean_code(); "+
    "GRANT INSERT ON sqlka_trigger_orders TO learner;")
  if(t.mode==='stock')await db.exec('GRANT UPDATE (stock) ON sqlka_stock TO learner;')
  await db.exec('GRANT SELECT ON ALL TABLES IN SCHEMA exercise TO learner;')
}

async function seed(db,t,test){
  for(const [i,table] of t.tables.entries()){
    await db.exec('TRUNCATE '+table.name)
    const params=[]
    const values=test.data[i].map(row=>'('+row.map(v=>'$'+params.push(v)).join(',')+')')
    if(values.length)await query(db,'INSERT INTO '+table.name+' VALUES '+values.join(','),params)
  }
}

function equalRows(actual,want,ordered){
  if(actual.length!==want.length)return false
  const remaining=[...actual]
  for(const row of want){
    const index=remaining.findIndex(r=>r.length===row.length&&row.every((v,i)=>
      typeof v==='number'?(/^-?\d+(\.\d+)?$/.test(String(r[i]))&&Number(r[i])===v):r[i]===v))
    if(index<0||ordered&&index!==0)return false
    remaining.splice(index,1)
  }
  return true
}

const shorten=x=>String(x).slice(0,240)
const safeRows=rows=>rows.slice(0,25).map(row=>row.slice(0,8).map(v=>v==null?'NULL':shorten(typeof v==='object'?JSON.stringify(v):v)))
const prefix='SELECT * FROM (\n'
async function execute(db,t,test,parts){
  const [first]=parts
  let part=first,pad=0,plan
  async function run(p,limit=false){
    part=p
    pad=limit?prefix.length:0
    return query(db,limit?prefix+p.sql+'\n) AS submitted LIMIT 51':p.sql)
  }
  await db.exec('SET ROLE learner')
  try{
    let result
    if(t.mode==='stock'){
      for(const p of parts.slice(0,3))await run(p)
      const rows=(await query(db,'SELECT product_id,stock FROM sqlka_stock')).rows
      const expected=test.data[0].map(([n,x])=>[n,n===42?x-2:x])
      if(!equalRows(rows,expected,false))fail('Проверь сохранённые остатки. Уменьшиться на 2 должен только остаток товара № 42.')
      result=await run(parts[3],true)
    }else if(t.mode==='trigger'){
      result=await run(first)
      const rows=(await query(db,'SELECT code FROM sqlka_trigger_orders')).rows
      if(result.command!=='INSERT'||!equalRows(rows,[...test.data[0],...test.want],false))
        fail('В таблицу должна добавиться ровно одна строка с кодом, обработанным триггером.')
    }else{
      await db.exec('BEGIN READ ONLY')
      if(t.mode==='plan'){
        const explain=await run(first)
        if(explain.command!=='EXPLAIN')fail('Нужен план выполнения SELECT.')
        plan=safeRows(explain.rows)
        result=await run({sql:first.inner,start:first.start+first.sql.length-first.inner.length},true)
      }else result=await run(first,true)
    }
    const invalidDate=t.output[0]==='day_start'&&result.fields[0]?.dataTypeID!==1082
    const ok=!invalidDate&&result.fields.length===t.output.length&&equalRows(result.rows,test.want,t.ordered)
    const orderOnly=!ok&&t.ordered&&equalRows(result.rows,test.want,false)
    return {ok,rows:safeRows(result.rows),columns:result.fields.slice(0,8).map(f=>shorten(f.name)),plan,
      message:ok?'':invalidDate?'Верни дату с типом date в первом столбце.':result.fields.length!==t.output.length?'Проверь число столбцов и их порядок. Нужны '+t.output.join(', ')+'.':
        orderOnly?'Строки верны. Проверь порядок вывода.':test.hint||t.hint}
  }catch(error){
    if(error.position)error.at=Math.max(0,part.start+Number(error.position)-1-pad)
    throw error
  }finally{
    if(t.mode!=='trigger'&&t.mode!=='stock')await db.exec('ROLLBACK')
    await db.exec('RESET ROLE')
  }
}
function diagnostic(error,sql){
  const msgs={'42601':'Проверь синтаксис SQL.','42703':'Такого столбца нет. Сверь названия в таблице.',
    '42P01':'Проверь имя таблицы или её псевдоним.','42803':'Проверь группировку и агрегатные функции.',
    '42883':'Проверь названия функций и типы данных.','42501':'В этой задаче разрешены только операции из условия.',
    '25006':'Здесь таблицы доступны только для чтения.','22P02':'Проверь преобразование типов.'}
  const at=error.at
  const line=at==null?'':'Строка '+sql.slice(0,at).split('\n').length+'. '
  return {ok:false,at,message:line+(msgs[error.code]||''),detail:shorten(error.message)}
}

// One disposable in-memory database per attempt. Fixtures are restored for each case.
export async function checkSQL(db,id,sql){
  const t=sqlTasks.get(id),parts=statements(sql)
  try{validate(t,parts)}catch(error){return {ok:false,checks:[],message:error.message}}
  const checks=[]
  await prepare(db,t)
  for(const test of t.tests){
    await seed(db,t,test)
    try{
      const result=await execute(db,t,test,parts)
      checks.push(result)
      if(!result.ok)break
    }catch(error){checks.push(diagnostic(error,sql));break}
  }
  return {ok:checks.length===t.tests.length&&checks.every(r=>r.ok),checks}
}
