import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {describe,dockerList,dockerTask,evaluate,keyFor,recallTask} from './written.mjs'
import {retryList} from './retry.mjs'
import {recordChecked,proceed} from './engine.mjs'
import {validWorkspace,setupDay} from './day.mjs'
import {begin,assess} from './course.mjs'
import {rateReview} from './mock.mjs'

const date='2027-01-02'
const cards=JSON.parse(await readFile(new URL('../cards.json',import.meta.url),'utf8'))
const catalog=new Map(cards.map(q=>[q.id,q]))
const question={id:'a',title:'Что именно запустил Docker',options:['db','app','both'],correct:0}
const order={id:'b',title:'Готова ли база данных?',parts:['docker compose up -d db','docker compose ps','healthy']}
const tasks=new Map([['a',question],['b',order]])

test('Docker · сервис после остановки и проверка обоих полей',()=>{
  assert.deepEqual(dockerList(tasks).map(x=>x.id),['a','b'])
  for(const entry of dockerList(new Map()))assert.ok(dockerTask(entry))
  const t=describe(question)
  assert.equal(evaluate(t,['db','да']).ok,true)
  assert.equal(evaluate(t,['db','нет']).field,1)
  assert.equal(evaluate(t,['app','да']).field,0)
  assert.equal(evaluate(t,['db','']).pending,true)
  assert.equal(dockerTask({title:'Python',parts:['docker compose ps']}),undefined)
})
test('Docker · команды отдельно от состояния, флаги и ошибки шага',()=>{
  const t=describe(order),ps='docker compose ps',up='docker compose up -d db'
  for(const s of [up,'docker compose up --detach db','docker compose up --wait db',' docker  compose up  db -d '])
    assert.ok(evaluate(t,[s,ps+' db','(healthy)']).ok)
  assert.ok(evaluate(t,[up,ps,'healthy']).ok)
  for(const s of [ps,'docker compose start db','docker compose up -d','docker compose up app','docker compose up db',up+'; echo test'])
    assert.equal(evaluate(t,[s,ps,'healthy']).field,0)
  assert.equal(evaluate(t,[up,up,'healthy']).field,1)
  for(const s of ['starting','unhealthy','Up','running'])assert.equal(evaluate(t,[up,ps,s]).field,2)
})
test('Ключи карточек привязаны к версии, варианты и короткий ввод совпадают',()=>{
  for(const q of cards.filter(c=>c.today?.options)){
    const task=describe(q),key=keyFor(q)
    if(key)for(const s of key.slice(1))assert.equal(evaluate(task,[s]).ok,true,q.id+' '+s)
    for(const [i,text] of task.options.entries()){
      assert.equal(evaluate(task,[text],i).ok,i===task.correct,q.id)
      assert.equal(evaluate(task,[text]).ok,i===task.correct,q.id+' '+text)
    }
    assert.equal(keyFor({...q,question:'Обновлённое условие'}),undefined)
  }
  assert.equal(evaluate(describe(catalog.get('sql-dates-strings')),['MSK 01']).ok,false)
  assert.equal(evaluate(describe(catalog.get('sql-functions-triggers')),['msk-01']).ok,false)
})
test('Число, порядок действий и точное сопоставление без выдуманной оценки',()=>{
  const n=describe({answer:12.5,hint:'Сложи числа.'})
  assert.ok(evaluate(n,['12,5']).ok)
  assert.ok(evaluate(n,['не число']).pending)
  const parts=describe({parts:['SELECT amount',"FROM orders WHERE status = 'paid';"]})
  assert.ok(evaluate(parts,["select amount from orders where status='paid'"]).ok)
  assert.equal(evaluate(parts,["select amount from orders where status='PAID'"]).ok,false)
  assert.equal(evaluate(parts,[parts.parts.slice().reverse().join('\n')]).ok,false)
  const opt=describe({options:['Type 1','Type 2','Type 3'],correct:1})
  for(const s of ['SCD 2','SCD Type 2','тип 2','2'])assert.ok(evaluate(opt,[s]).ok)
  assert.ok(evaluate(opt,['Возможно, есть история']).pending)
  assert.ok(!evaluate(opt,['1']).ok)
})
test('Повтор не перезаписывает баллы и не двигает очередь',()=>{
  const s={log:{},due:{},current:{pos:0,ids:['a','b'],answers:[],writing:{tries:1}}}
  assert.ok(recordChecked(s,question,date,'app',false))
  assert.equal(recordChecked(s,question,date,'db',true),false)
  assert.equal(s.log[date].miss,1)
  assert.equal(s.log[date].items.length,1)
  assert.ok(proceed(s,date))
  assert.equal(s.current.writing,undefined)
  begin(s,catalog.get('sql-select'),date)
  s.course.active.step='question'
  assert.ok(assess(s,date,'нет',true))
  assert.ok(!assess(s,date,'нет',true))
  assert.equal(s.log[date].solo,1)
})
test('Разбор без обрезки и дубликатов, SQL, карточка с мока и сохранение',()=>{
  const s={pc:0,log:{[date]:{items:[{id:'a',mark:0},{id:'a',mark:1},{id:'b',mark:0},{id:'card:sql-select',mark:1},{id:'card:sql-joins',mark:0},{id:'card:sql-json',mark:2}]}}}
  setupDay(s,date)
  const ws=s.workspace
  ws.sqlChecks={'sql-relations':{retry:'Повтори'}}
  const m={subject:'SQL',question:'Что игнорирует COUNT(col)?',example:'Три значения',miss:'Учти пропуски.',answer:'NULL',level:0,due:date}
  ws.mockReviews=[m]
  const list=retryList(s,date,tasks,catalog)
  assert.equal(list.length,6)
  assert.equal(list.at(-1).q.kind,'recall')
  assert.ok(evaluate(recallTask(m),['null']).ok)
  assert.equal(evaluate(recallTask(m),['0']).ok,false)
  assert.ok(rateReview(m,date,false))
  assert.ok(!rateReview(m,date,true))
  assert.equal(retryList(s,date,tasks,catalog).length,5)
  ws.repairs={'task:a':{date,writing:{values:['db','']}}}
  assert.ok(validWorkspace(JSON.parse(JSON.stringify(ws))))
  assert.equal(retryList(s,'2027-01-04',tasks,catalog).filter(x=>x.id==='task:a').length,1)
})
