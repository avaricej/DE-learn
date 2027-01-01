import assert from 'node:assert/strict'
import {test} from 'node:test'
import {freshPractice,validPractice,draftKey,completePractice,suggest,totals,duration} from './practice.mjs'

const day='2027-01-01'
const list=['card:one','rev-01','rev-02','build-01','work-01'].map(id=>({id,title:id}))
const state=()=>({
  current:{ids:['work-01'],pos:0,draft:'draft',hint:true},
  course:{active:{card:{id:'one'},step:'question'}},
  workspace:{days:{[day]:{done:['first'],focus:'second'}}},
  log:{'2026-12-09':{items:[{id:'build-01',mark:2}]},
    '2026-12-31':{items:[{id:'rev-01',mark:1},{id:'rev-02',mark:0}]}},
  due:{'rev-02':{date:day,level:0}}
})
function add(f,item,date=day){
  f.drafts[draftKey(item)]=item
  assert.equal(completePractice(f,item,date),true)
  assert.equal(completePractice(f,item,date),false)
}
test('errors, assisted attempts and older reviews rotate without grading or replacing the plan',()=>{
  const s=state(),before=structuredClone(s)
  const f=s.free=freshPractice()
  for(const expected of ['rev-02','rev-01','build-01']){
    const item=suggest(s,list,day)
    assert.equal(item.id,expected)
    add(f,{...item,mark:2,ms:1000})
  }
  assert.ok(!['work-01','card:one'].includes(suggest(s,list,day).id))
  assert.ok(validPractice(JSON.parse(JSON.stringify(s.free))))
  delete s.free
  assert.deepEqual(s,before)
})
test('drafts and elapsed time survive transfer, finishing credits just one day',()=>{
  assert.ok(validPractice(undefined))
  const f=freshPractice(),item={kind:'python',title:'Python',id:'lab',draft:'x = 1',ms:1200000}
  f.drafts[draftKey(item)]=item
  const copy=JSON.parse(JSON.stringify(f))
  assert.ok(validPractice(copy))
  assert.equal(totals(copy.days[day]).count,0)
  assert.equal(copy.drafts['python:lab'].draft,item.draft)
  add(copy,copy.drafts['python:lab'])
  add(copy,{kind:'sql',id:'sql',title:'SQL',ms:1800000})
  add(copy,{kind:'mandarin',title:'CN',id:'cn',ms:1500000})
  assert.deepEqual(totals(copy.days[day]),{ms:4500000,count:3})
  assert.equal(duration(totals(copy.days[day]).ms),'1 ч 15 мин')
  assert.equal(totals(copy.days['2027-01-02']).count,0)
  assert.deepEqual(copy.drafts,{})
  assert.ok(validPractice(copy))
  copy.days[day].sql.ms=-1
  assert.ok(!validPractice(copy))
})
test('repeat freely, compact the notes, keep every session in totals',()=>{
  const f=freshPractice()
  for(let n=0;n<500;n++)add(f,{id:'id',kind:'topic',title:'test',ms:60000,mark:0})
  assert.ok(validPractice(f))
  assert.equal(f.entries.length,100)
  assert.equal(totals(f.days[day]).count,500)
  assert.equal(totals(f.days[day]).ms,30000000)
  assert.equal(suggest({log:{},free:f},[{id:'id',title:'test'}],day).id,'id')
})
