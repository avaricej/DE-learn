import assert from 'node:assert/strict'
import {blank,plus,isRight} from './engine.mjs'
import {complete,setupDay,validWorkspace,planFor} from './day.mjs'
import {freshPractice,validPractice,completePractice,draftKey} from './practice.mjs'
import {lessons,sections,quizzes} from './mandarin-course.mjs'
import {position,setPosition,typingResult,mandarinPrompt,extraPrompt,validRoute,cnQuiz,extraCard} from './mandarin.mjs'
import {packPrompt} from './packs.mjs'

const state=blank(),date='2027-01-02',day=setupDay(state,date),ws=state.workspace
day.mandarin={note:'До перерыва',minutes:30}
const legacy=structuredClone(ws)
assert.ok(validWorkspace(ws))
assert.equal(position(ws).unit.number,1)
assert.equal(position(ws).done,0)
assert.deepEqual(ws,legacy)
assert.ok(!validRoute({current:33,steps:{}}))
assert.ok(!validRoute({current:2,steps:{2:6}}))
assert.ok(!validWorkspace({...ws,mandarinRoute:{current:0,steps:[]}}))
assert.ok(!setPosition(ws,0))
assert.ok(!setPosition(ws,2,-1))
assert.equal(lessons.length,32)
assert.equal(quizzes.length,32)
assert.equal(sections.length,8)
assert.equal(new Set(lessons.map(u=>u.title)).size,32)
assert.equal(new Set(lessons.map(u=>u.extra)).size,32)
assert.equal(new Set(quizzes.map(q=>q.id)).size,32)
assert.match(mandarinPrompt(10,90),/Slow.*我叫/)
assert.doesNotMatch(mandarinPrompt(10,90),/陶陶|Táotáo|До перерыва/)
assert.match(packPrompt('mandarin','В кафе','Первые слова',3),/пиньинь с тонами/)
setPosition(ws,1,2)
complete(day,'mandarin1')
setupDay(state,plus(date,4))
assert.equal(position(ws).step,2)
assert.ok(setPosition(ws,16))
assert.equal(position(ws).done,0)
assert.equal(position(ws,1).step,2)
assert.equal(planFor(ws,date,[],0).filter(x=>x.kind==='mandarin').length,0)
assert.equal(planFor(ws,date,[],10).filter(x=>x.kind==='mandarin').length,1)
const f=freshPractice()
const old={kind:'mandarin',id:'mandarin',ms:0,title:'Китайский',minutes:15,note:'Заметка'}
f.drafts[draftKey(old)]=old
assert.ok(validPractice(f))
assert.match(extraPrompt(old,ws),/Урок 16 /)
assert.ok(!validPractice({...f,drafts:{'mandarin:mandarin':{...old,cnStep:5}}}))
assert.ok(extraCard(old,ws).includes('Новая ситуация'))
for(const unit of lessons){
  const n=unit.number
  assert.equal(unit.section,Math.floor((n-1)/4))
  assert.ok(unit.model.length===3&&unit.model.every(Boolean))
  assert.match(unit.url,/^https:\/\/taotaomandarin\.com\/lessons\//)
  assert.match(unit.han,/^\p{Script=Han}{1,2}$/u)
  assert.match(typingResult(unit,unit.han),/^Знаки совпали/)
  assert.match(typingResult(unit,unit.pinyin),/^Буквы совпали/)
  assert.match(typingResult(unit,'xyz'),/^Пока не совпало/)
  assert.ok(setPosition(ws,n))
  for(let step=0;step<5;step++){
    assert.ok(setPosition(ws,n,step))
    const saved=JSON.parse(JSON.stringify(ws))
    assert.ok(validWorkspace(saved))
    assert.equal(position(saved).step,step)
    assert.equal(position(saved).unit.number,n)
    for(const minutes of [10,15,20,30,45]){
      const q=mandarinPrompt(minutes,120,position(saved))
      assert.ok(q.includes('Урок '+n+' из 32')&&q.includes('Шаг '+(step+1))&&q.includes(minutes+' мин'))
      assert.ok(!q.includes('undefined')&&!q.includes(day.mandarin.note))
    }
  }
  const before=structuredClone(ws)
  const quiz=cnQuiz('cn-quiz-'+n)
  assert.equal(new Set(quiz.options).size,3)
  assert.equal(quiz.options.filter((_,i)=>isRight(quiz,i)).length,1)
  assert.ok(quiz.context&&quiz.question&&quiz.hint&&quiz.explain)
  for(const id of ['cn-extra-'+n,quiz.id]){
    const a={kind:'mandarin',id,ms:2000,title:unit.title}
    f.drafts[draftKey(a)]=a
    if(id===quiz.id)a.mark=n%3
    else for(let i=0;i<3;i++){
      a.cnStep=i
      assert.ok(validPractice(f))
      assert.ok(extraCard(a,ws).includes('шаг '+(i+1)))
      assert.ok(extraPrompt(a,ws).includes('Не передвигай основной урок'))
    }
    assert.ok(completePractice(f,a,date))
    assert.ok(!completePractice(f,a,date))
    assert.ok(validPractice(JSON.parse(JSON.stringify(f))))
    assert.equal(f.entries.at(-1).lesson,String(n))
  }
  assert.equal(f.reviews[quiz.id].mark,n%3)
  assert.deepEqual(ws,before)
  setPosition(ws,n,5)
  assert.equal(position(ws).done,n)
  assert.equal(position(ws).unit.number,Math.min(32,n+1))
}
assert.equal(position(ws).next,undefined)
assert.equal(f.count,64)
assert.equal(f.days[date].mandarin.count,64)
assert.deepEqual(day.mandarin,legacy.days[date].mandarin)
assert.equal(state.sessions,0)
console.log('Mandarin route OK · 32 lessons, 160 actions, 32 quizzes, 64 extra sessions, resume and legacy saves')
