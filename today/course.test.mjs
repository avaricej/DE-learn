// Run from this directory with node course.test.mjs. No browser or user data.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {blank,prepare,bank,record,proceed,tally,plus} from './engine.mjs'
import {catalog,autoBegin,begin,assess,fresh,hasQuiz,validCourse,recommend} from './course.mjs'

const all=JSON.parse(readFileSync(new URL('../cards.json',import.meta.url),'utf8'))
const d='2026-12-26', next=plus(d,1)
const catalogNow=catalog(all)
assert.equal(catalogNow.size,all.length,'Missing or duplicate card ids')
for(const c of all)if(c.today)assert.ok(hasQuiz(c),c.id)
const recent=['denormalization','star-schema','snowflake-schema','scd-type-0','scd-type-1','scd-type-2','scd-type-3','scd-type-4']
const list=recent.map(id=>catalogNow.get(id))
for(const c of list)assert.ok(hasQuiz(c),c.id)
const cards=catalog(list)
const demo={...cards.get('scd-type-4'),id:'test-new',title:'Тест новой темы'}
const updated=catalog([list[0],demo,...list.slice(1)])
const task=id=>({id,options:['A','B'],correct:0})
const data={reviews:[task('r1'),task('r2')],lessons:[task('l')],builders:[task('b')],practice:[task('p')]}
const state=blank(), tasks=bank(data)
prepare(data,state,d)
assert.ok(validCourse(state.course)) // original save without course state
assert.equal(fresh(cards,state).length,0)
assert.equal(recommend(updated,state,d),demo)
assert.ok(autoBegin(cards,state,d))
assert.equal(state.course.active.card.id,'scd-type-4')
state.course.active.step='question'
state.course.active.hint=true
const restored=JSON.parse(JSON.stringify(state))
assert.ok(validCourse(restored.course))
assert.equal(autoBegin(new Map(),restored,d),false)
assert.equal(autoBegin(updated,restored,d),false)
assert.equal(restored.course.active.card.id,'scd-type-4')
assert.ok(assess(restored,d,restored.course.active.card.today.correct))
assert.equal(assess(restored,d,0),false)
assert.equal(tally(restored.log,d).score,5)
assert.equal(recommend(cards,restored,next).id,'scd-type-4')
assert.equal(recommend(updated,restored,next).id,demo.id)
delete restored.course.active
begin(restored,cards.get('scd-type-4'),d)
restored.course.active.step='question'
assess(restored,d,0)
assert.equal(tally(restored.log,d).total,1)
delete restored.course.active
assert.equal(autoBegin(updated,restored,d),false)
for(let i=0;i<5;i++){
  assert.ok(record(restored,tasks,d,0))
  assert.ok(proceed(restored,d))
}
assert.equal(tally(restored.log,d).total,6)
assert.equal(tally(restored.log,d).score,9.2)
prepare(data,restored,next)
assert.equal(restored.current.ids.length,5)
assert.ok(autoBegin(updated,restored,next))
assert.equal(restored.course.active.card.id,demo.id)
const self={...demo,id:'test-open',today:undefined}
begin(restored,self,next)
restored.course.active.step='question'
assert.ok(assess(restored,next,false))
assert.equal(tally(restored.log,next).total,0)
assert.equal(recommend(catalog([self]),restored,plus(next,1)),self)
const mid=blank()
prepare(data,mid,d)
record(mid,tasks,d,0)
assert.equal(autoBegin(updated,mid,d),false)
const saved=JSON.stringify(mid.current)
begin(mid,demo,d)
mid.course.active.step='question'
assess(mid,d,(demo.today.correct+1)%3)
assert.equal(JSON.stringify(mid.current),saved)
assert.equal(tally(mid.log,d).score,5)
console.log('OK ·',all.length,'cards · publication, grading, resuming, review and offline state')
