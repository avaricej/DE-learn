import assert from 'node:assert/strict'
import {parseMock,scoreText,validReviews,addReviews,reviewOrder,rateReview} from './mock.mjs'
import {setupDay,validWorkspace} from './day.mjs'
import {blank} from './engine.mjs'

// Synthetic input only. Neither a transcript nor a user's grade belongs in the repo.
const sample = [
  'Тема · SQL','Оценка · 7,5/10','Фокус · Объяснить расчёт.',
  'Вопрос · Сколько строк считает COUNT(*)?',
  'Пример · Две строки со скидками 0 и NULL.',
  'Упустил · Смешал подсчёт строк и значений.',
  'Ответ · Обе строки попадут в результат.',
  'Схема · 0 и NULL → две строки',
  'Вопрос · Сколько значений считает COUNT(discount)?',
  'Пример · Две строки со скидками 0 и NULL.',
  'Упустил · Не учёл NULL.',
  'Ответ · Нулевую скидку учтём, NULL пропустим.'
].join('\n')
const pack=parseMock('\uFEFF'+sample.replaceAll('\n','\r\n'))
assert.equal(pack.score,'7,5')
assert.equal(pack.cards.length,2)
assert.equal(parseMock('  '),null)
assert.equal(parseMock(sample.replace('Оценка · 7,5/10\n','')).score,undefined)
assert.equal(scoreText('10.00'),'10')
assert.equal(scoreText('0/10'),'0')
assert.equal(scoreText('6.75'),'6,75')
assert.throws(()=>scoreText('10,05'))
assert.throws(()=>scoreText('-1'))
assert.throws(()=>parseMock(sample+'\nИсточник · javascript:alert(1)'))
assert.throws(()=>parseMock(sample+'\nВопрос · Не закончен'))
assert.throws(()=>parseMock('Фрагмент из переписки вместо разбора'))
assert.throws(()=>parseMock(sample.replace('Упустил ·','Вопрос ·')))
assert.throws(()=>parseMock('x'.repeat(50001)))
assert.equal(parseMock(sample+'\n'+sample.slice(sample.lastIndexOf('Вопрос ·'))).cards.length,2)

const state=blank()
const day='2026-12-31'
setupDay(state,day)
const ws=state.workspace
assert(validWorkspace(ws))
assert.equal(addReviews(ws,pack,day),2)
const [a,b]=reviewOrder(ws)
assert(rateReview(a,day,true))
assert.equal(a.due,'2027-01-03')
assert(!rateReview(a,day,true))
assert(rateReview(b,day,false))
assert.equal(b.due,'2027-01-01')
assert.equal(reviewOrder(ws)[0],b)
assert.equal(addReviews(ws,pack,'2027-01-01'),0)
assert.equal(a.due,'2027-01-03')
assert.equal(addReviews(ws,parseMock(sample.replace('Тема · SQL','Тема · Python')),day),2)
assert.equal(addReviews(ws,parseMock(sample.replace('Две строки','Три строки')),day),1)
for(const days of [7,14,30,30]){
  const old=a.due
  assert(rateReview(a,old,true))
  assert.equal((Date.parse(a.due)-Date.parse(old))/86400000,days)
}
assert(rateReview(a,a.due,false))
assert.equal(a.level,0)
assert(validWorkspace(JSON.parse(JSON.stringify(ws))))
assert.deepEqual(state.due,{})
assert.deepEqual(state.log,{})
assert(!validReviews([null]))
assert(!validWorkspace({...ws,mockReviews:[{...a,due:'bad'}]}))
assert(!validReviews([{...a,source:'data:text/plain,secret'}]))
assert(!validReviews([{...a,level:7}]))
console.log('OK · mock import, score, incomplete input, links, deduplication, dates and old progress')
