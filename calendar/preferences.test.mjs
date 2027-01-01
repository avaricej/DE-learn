import test from 'node:test'
import assert from 'node:assert/strict'
import {mandarinKey} from './mandarin.mjs'
import {readCalendar,applyCalendar,parseCalendar} from './preferences.mjs'
function browser(){
  const values=new Map()
  return {
    get length(){return values.size},key:i=>[...values.keys()][i],getItem:k=>values.get(k)??null,
    setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)
  }
}
const a=mandarinKey('2027-01-01'),b=mandarinKey('2027-01-02')
test('old mode-only clients, default days and a fresh device',()=>{
  const pc=browser(),phone=browser()
  assert.equal(readCalendar(pc),null)
  pc.setItem('de-today-v1','not included')
  pc.setItem('another','unrelated')
  pc.setItem(a,'45')
  pc.setItem(b,'0')
  const packet=readCalendar(pc)
  assert.deepEqual(JSON.parse(packet),{v:1,mode:'0',dates:{'2027-01-01':45,'2027-01-02':0}})
  assert.equal(applyCalendar(phone,packet),'0')
  assert.equal(readCalendar(phone,true),packet)
  assert.equal(phone.getItem('another'),null)
  pc.removeItem(a)
  pc.removeItem(b)
  assert.equal(readCalendar(pc,true),'0')
  applyCalendar(phone,readCalendar(pc,true))
  assert.equal(phone.getItem(b),null)
  phone.setItem('scheduleMode','3')
  applyCalendar(pc,readCalendar(phone,true))
  assert.equal(readCalendar(pc),'3')
  assert.equal(pc.getItem('de-today-v1'),'not included')
})
test('invalid input does not modify storage and quota failure reverts partial changes',()=>{
  const store=browser()
  store.setItem('scheduleMode','1')
  store.setItem(a,'10')
  for(const raw of ['null','4','[]',...['2027-02-30','2027-13-09','scheduleMode'].map(k=>
    JSON.stringify({v:1,mode:'1',dates:{[k]:10}}))])assert.throws(()=>applyCalendar(store,raw))
  assert.throws(()=>parseCalendar(JSON.stringify({v:1,mode:'1',dates:{'2027-02-01':-2}})))
  const before=readCalendar(store)
  const set=store.setItem
  store.setItem=(k,v)=>{if(k===b)throw Error('full');set(k,v)}
  assert.throws(()=>applyCalendar(store,JSON.stringify({v:1,mode:'2',dates:{'2027-01-02':45}})))
  assert.equal(readCalendar(store),before)
})
