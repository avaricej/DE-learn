import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {blank,plus,prepare,record,proceed,bank,tally} from './engine.mjs'
import {catalog,begin,assess,hasQuiz,unseen,recommend,dueTopics,switchStudy,reviewCandidate,validCourse} from './course.mjs'
import {planFor,pick,setupDay,complete,resume,validWorkspace,safeUrl,timerLeft,progress,finishProjectStep,interviewRounds,coursePrompt} from './day.mjs'
assert.match(coursePrompt(),/Выбери одну следующую тему/)
assert.equal(coursePrompt(''),'')
assert.equal(coursePrompt('   '),'')
const mentorRequest=coursePrompt('  Витрины данных  ')
assert.ok(mentorRequest.includes('«Витрины данных»'))
assert.doesNotMatch(mentorRequest,/Выбери одну следующую тему/)
assert.ok(coursePrompt('JOIN и NULL').includes('«JOIN и NULL»'))
const all=JSON.parse(readFileSync(new URL('../cards.json',import.meta.url),'utf8'))
const cards=catalog(all)
assert.equal(cards.size,all.length)
const rounds=new Map(['SQL','Базы данных'].flatMap(k=>[...interviewRounds(cards,k,[])]))
assert.equal(rounds.get('Мок БД').length,20)
for(const [label,series] of rounds){
  if(!label.startsWith('Мок'))continue
  assert.equal(series.length,new Set(series.map(x=>x.n)).size)
  assert.ok(series.every(q=>q.question&&q.answer))
  assert.deepEqual(series.map(q=>q.n),series.map(q=>q.n).sort((a,b)=>a-b))
}
console.log('Interviews:',Array.from(rounds,([k,v])=>k+' ('+v.length+')').join(', '))
const date='2026-12-26'
for(const c of all){
  if(!c.today)continue
  assert.ok(hasQuiz(c))
  for(let i=0;i<3;i++){
    const s=blank()
    begin(s,c,date)
    s.course.active.step='question'
    assess(s,date,i)
    assert.equal(tally(s.log,date).score,i===c.today.correct?10:0)
  }
}
const old=blank()
const day=setupDay(old,date),ws=old.workspace
assert.ok(validWorkspace(ws))
const plan=planFor(ws,date,[])
assert.equal(plan.at(-1).end,900)
assert.deepEqual(progress(day,plan),[0,9])
complete(day,'rest1')
assert.deepEqual(progress(day,plan),[0,9])
resume(day,'rest1')
day.focus=null
assert.equal(pick(day,plan).kind,'topic')
complete(day,'topic1')
assert.equal(pick(day,plan).kind,'quiz')
complete(day,'quiz1',true)
assert.equal(pick(day,plan).kind,'rest')
resume(day,'quiz1')
assert.equal(pick(day,plan).kind,'quiz')
assert.deepEqual(setupDay(old,plus(date,1)).done,[])
ws.mode='short'
assert.equal(planFor(ws,date,[]).at(-1).end,630)
ws.mode='calendar'
const weeks=[['bmuuuu','sxuuuu','bmuuuu','sxuuuu','bmuuuu','spv']]
ws.week=0
for(let i=0;i<7;i++){
 const cal=planFor(ws,plus('2026-12-21',i),weeks)
 assert.equal(cal.at(-1)?.end,i===6?undefined:i===5?780:1020)
}
ws.mode='own'
ws.extra.push({key:'extra-demo',kind:'custom',title:'Тест',min:25,when:date})
assert.equal(planFor(ws,date,[]).length,1)
assert.equal(planFor(ws,plus(date,1),[]).length,0)
assert.ok(validWorkspace(JSON.parse(JSON.stringify(ws))))
for(const link of ['javascript:alert(1)','file:///local','data:text/html,a','https://a:b@example.org'])assert.equal(safeUrl(link),'')
assert.equal(timerLeft({until:2500},500),2)
assert.equal(timerLeft({until:2500},3000),0)
const migrated=blank()
migrated.pc=2
setupDay(migrated,date)
assert.deepEqual(migrated.workspace.pcDone,[0,1])
migrated.pc=4
finishProjectStep(migrated,5)
assert.deepEqual(migrated.workspace.pcDone,[0,1,4])
assert.equal(migrated.pc,2)
finishProjectStep(migrated,5)
finishProjectStep(migrated,5)
assert.equal(migrated.pc,5)
assert.equal(migrated.workspace.pcDone.length,5)
const detour=blank()
begin(detour,cards.get('scd-type-4'),date)
detour.course.active.draft='Незаконченный ответ'
switchStudy(detour,true,date)
assert.equal(detour.course.active,undefined)
const prior=reviewCandidate(cards,detour,date)
assert.ok(prior&&!prior.id.startsWith('scd-'))
begin(detour,prior,date)
detour.course.active.step='question'
assess(detour,date,prior.today.correct)
assert.equal(validCourse(detour.course),true)
switchStudy(detour,false,date)
assert.equal(detour.course.active.draft,'Незаконченный ответ')
switchStudy(detour,true,plus(date,1))
assert.equal(detour.course.active,undefined)
assert.equal(reviewCandidate(cards,detour,plus(date,1)),prior)
const s=blank()
for(let i=0;i<all.length;i++){
  const now=plus(date,i)
  const unseenNow=unseen(cards,s)
  assert.equal(unseenNow.length,all.length-i)
  begin(s,unseenNow[0],now)
  s.course.active.step='question'
  assess(s,now,hasQuiz(unseenNow[0])?(unseenNow[0].today.correct+1)%3:false)
  delete s.course.active
  if(i>0)assert.ok(dueTopics(cards,s,now).length)
}
assert.equal(Object.keys(s.course.history).length,all.length)
assert.ok(recommend(cards,s,plus(date,100)))
const q=id=>({id,options:['A','B'],correct:0})
const data={lessons:[q('l')],builders:[q('b')],practice:[q('p')],reviews:[q('r'),q('t')]}
const account=blank()
for(let repeat=0;repeat<2;repeat++){
  account.current=null
  prepare(data,account,date)
  for(let n=0;n<5;n++){record(account,bank(data),date,repeat);proceed(account,date)}
  assert.deepEqual(tally(account.log,date),{solo:5,miss:0,help:0,score:10,total:5})
}
console.log('OK · daily plan, recovery, queue, links, grading ·',cards.size,'topics')
