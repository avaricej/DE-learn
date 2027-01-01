import assert from 'node:assert/strict'
import {mandarinChoices,mandarinDefault,mandarinKey,mandarinMinutes,setMandarinMinutes} from '../calendar/mandarin.mjs'
import {mandarinPrompt,validMandarin} from './mandarin.mjs'
import {planFor,setupDay,progress,complete,pick,validWorkspace} from './day.mjs'
import {blank,plus} from './engine.mjs'
import {calendarSlots} from '../calendar/slots.mjs'

const storage = new Map()
Object.defineProperty(globalThis,'localStorage',{value:{
  getItem:key=>storage.get(key)??null, setItem:(key,val)=>storage.set(key,val), removeItem:key=>storage.delete(key)
},configurable:true})
const start='2026-12-21'
assert.equal(mandarinMinutes(start),30)
assert.equal(setMandarinMinutes(start,0),true)
assert.equal(mandarinMinutes(start),0)
assert.equal(mandarinMinutes(plus(start,1)),30)
assert.equal(setMandarinMinutes(start,12),false)
assert.equal(mandarinMinutes(start),0)
storage.set(mandarinKey(start),'bad')
assert.equal(mandarinMinutes(start),30)
assert.equal(setMandarinMinutes(start,45),true)
assert.equal(mandarinMinutes(start),45)
assert.equal(setMandarinMinutes(start,mandarinDefault),true)
assert.equal(storage.size,0)
delete globalThis.localStorage
assert.equal(setMandarinMinutes(start,15),false)
assert.equal(mandarinMinutes(start),15)

const weeks=[['bmuuuu','sxuuuu','bmuuuu','sxuuuu','bmuuuu','spv'],
  ['bmmuup','smpuuv','bmmuup','smpuua','bmmuup','sca'],
  ['bmmppa','smmpbv','bmmppa','smmpbv','bmmppa','scv'],
  ['bvrmpu','svrmau','yvrmpu','bvrmau','svrmpu','hcl']]
let checks=0
for(const mode of ['short','vacation','calendar','own']){
  for(const week of mode==='calendar'?[0,1,2,3]:[0]){
    for(let i=0;i<7;i++){
      const state=blank(),date=plus(start,i),d=setupDay(state,date,week),ws=state.workspace
      ws.mode=mode
      if(mode==='own')ws.extra.push({key:'extra-own',kind:'custom',title:'Мой проект',min:15,when:date})
      const base=planFor(ws,date,weeks)
      if(mode==='calendar'){
        const total=calendarSlots(weeks[week],i).reduce((n,s)=>n+s[1],0)
        assert.equal(base.at(-1).end,(i>=5?600:540)+total)
      }
      for(const n of mandarinChoices){
        const plan=planFor(ws,date,weeks,n)
        assert.deepEqual(plan.slice(0,base.length),base)
        assert.equal(plan.length,base.length+Number(n>0))
        assert.equal(plan.at(-1).end,base.at(-1).end+n)
        if(n){
          assert.equal(plan.at(-1).key,'mandarin1')
          assert.equal(plan.at(-1).min,n)
          assert.ok(mandarinPrompt(n,10).includes('меня '+n+' мин'))
        }
        checks++
      }
      const plan=planFor(ws,date,weeks,30)
      for(const item of base)complete(d,item.key)
      assert.equal(pick(d,plan).key,'mandarin1')
      complete(d,'mandarin1',true)
      assert.equal(pick(d,plan),undefined)
      complete(d,'mandarin1')
      d.mandarin={note:'你好',minutes:30}
      assert.equal(validWorkspace(JSON.parse(JSON.stringify(ws))),true)
      const [done,count]=progress(d,planFor(ws,date,weeks,45))
      assert.equal(done,count)
    }
  }
}
assert.ok(validMandarin(undefined))
assert.ok(!validMandarin({note:{}}))
assert.ok(!validMandarin({minutes:-10}))
console.log('Mandarin OK · '+checks+' schedule combinations, preferences, progress, no changes to existing blocks')
