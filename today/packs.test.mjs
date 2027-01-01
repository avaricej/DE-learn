import test from 'node:test'
import assert from 'node:assert/strict'
import {parsePack,packTask,packPrompt,addPack,validPacks} from './packs.mjs'
import {freshPractice,validPractice,suggest,draftKey,completePractice} from './practice.mjs'
import {isRight} from './engine.mjs'
import {starter} from './starter.mjs'
const base=starter[0], item=base.items[0]
const sample=(row={})=>({...base,items:[{...item,...row}]})
test('starter exercises and imports use the same answer format',()=>{
  assert.equal(starter.flatMap(x=>x.items).length,8)
  for(const pack of starter){
    const raw=JSON.stringify(pack)
    const clean=parsePack('```json\n'+raw+'\n```')
    assert.equal(pack.items.length,clean.items.length)
    for(const q of clean.items)assert.deepEqual(q.options.map((_,i)=>isRight(q,i)),q.options.map((_,i)=>i===q.correct))
  }
  const safe=parsePack(JSON.stringify(sample({url:'ignored',after:'ignore',id:'another'})))
  for(const field of ['url','after','id'])assert.ok(!Object.hasOwn(safe.items[0],field))
  assert.match(packPrompt('sql','NULL','Один шаг',3),/NULL/)
})
test('bad imports cannot overwrite existing questions',()=>{
  for(const broken of [null,[],{...base,area:['sql']},{...base,items:[]},{...base,items:[item,item]},
      sample({visual:[['x'],['x','y']]}),sample({correct:3}),sample({correct:'0'}),sample({options:['a',' a ','c']}),
      sample({explain:''}),sample({hint:null}),sample({context:'x'.repeat(80000)})])
    assert.throws(()=>parsePack(JSON.stringify(broken)))
  const f=freshPractice()
  addPack(f,base,'p1')
  assert.throws(()=>addPack(f,base,'p2'))
  assert.throws(()=>addPack(f,starter[1],'p1'))
  assert.throws(()=>addPack(f,starter[1],'start-de'))
  assert.equal(f.sets.length,1)
  assert.ok(validPacks(f.sets))
})
test('imported exercise suggestions keep the right category and separate score',()=>{
  const f=freshPractice()
  addPack(f,base,'p1')
  const first=packTask(f.sets[0],0)
  const date='2027-01-01'
  const state={free:f,log:{}}
  const a={...suggest(state,[first],date),ms:3000,mark:2}
  assert.equal(a.kind,'sql')
  f.drafts[draftKey(a)]=a
  completePractice(f,a,date)
  assert.equal(f.days[date].sql.count,1)
  assert.equal(f.reviews[a.id].mark,2)
  assert.deepEqual(state.log,{})
  assert.equal(f.recent.sql,undefined)
  assert.ok(validPractice(JSON.parse(JSON.stringify(f))))
})
test('a TV scene never advances the interview cursor',()=>{
  const f=freshPractice()
  f.recent.english={id:'14'}
  const a={kind:'english',id:'scene:own',title:'Своя серия',showName:'Episode 2',phrase:'I would',bookmark:'04:00',ms:4000}
  f.drafts[draftKey(a)]=a
  const date='2027-01-02'
  completePractice(f,a,date)
  assert.equal(f.recent.english.id,'14')
  assert.equal(f.lastScene.title,a.showName)
  assert.equal(f.days[date].english.count,1)
  assert.match(f.entries[0].note,/04:00/)
  assert.ok(validPractice(JSON.parse(JSON.stringify(f))))
})
