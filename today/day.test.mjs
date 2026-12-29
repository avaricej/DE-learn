import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {blank,plus,prepare,record,proceed,bank,tally} from './engine.mjs'
import {catalog,begin,assess,hasQuiz,unseen,recommend,dueTopics,switchStudy,reviewCandidate,validCourse} from './course.mjs'
import {planFor,pick,setupDay,complete,resume,validWorkspace,safeUrl,timerLeft,progress,interviewRounds,coursePrompt,helpPrompt} from './day.mjs'
import {projectPlan,projectPosition,selectProjectStep,toggleProjectStep,isChecked,projectAddress,projectInstructions} from './projects.mjs'
import {englishSession,englishSteps,dueEnglish,unitFor,savedTitle,validEnglish} from './english.mjs'
assert.match(coursePrompt(),/Выбери одну следующую тему/)
assert.equal(coursePrompt(''),'')
assert.equal(coursePrompt('   '),'')
const mentorRequest=coursePrompt('  Витрины данных  ')
assert.ok(mentorRequest.includes('«Витрины данных»'))
assert.doesNotMatch(mentorRequest,/Выбери одну следующую тему/)
assert.ok(coursePrompt('JOIN и NULL').includes('«JOIN и NULL»'))
for(const prompt of [mentorRequest,coursePrompt()]){
  assert.match(prompt,/один вопрос.*Дождись моего ответа/)
  assert.match(prompt,/Когда я пойму.*тетрадь/)
  assert.match(prompt,/с чего продолжить/)
}
const help=helpPrompt({title:'Счётчик',context:'Покупатель',visual:[['id','order_id'],[7,'NULL']],question:'Сколько?',today:{options:['0','1','2'],correct:0},answer:'тайное решение'})
assert.match(help,/7 \| NULL/)
assert.match(help,/0 • 1 • 2/)
assert.doesNotMatch(help,/тайное решение|correct/)
assert.equal(helpPrompt(null),'')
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
assert.deepEqual(progress(day,plan),[0,10])
complete(day,'rest1')
assert.deepEqual(progress(day,plan),[0,10])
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
for(let i=0;i<7;i++){
 const date=plus('2026-12-21',i)
 for(const mode of ['short','vacation']){
   const daily=planFor({...ws,mode},date,[])
   assert.equal(daily.at(-1).end,mode==='short'?630:900)
   assert.deepEqual(daily.filter(b=>b.kind==='english').map(b=>b.min),[10])
   assert.equal(daily.some(b=>b.kind==='audio'),mode==='vacation'&&i%2===1)
   assert.equal(daily.filter(b=>['rest','lunch'].includes(b.kind)).reduce((s,b)=>s+b.min,0),mode==='short'?10:105)
 }
}
ws.mode='short'
assert.equal(planFor(ws,date,[]).at(-1).end,630)
ws.mode='calendar'
const weeks=[['bmuuuu','sxuuuu','bmuuuu','sxuuuu','bmuuuu','spv']]
ws.week=0
for(let i=0;i<7;i++){
 const cal=planFor(ws,plus('2026-12-21',i),weeks)
 assert.equal(cal.at(-1)?.end,i===6?610:i===5?780:1020)
 assert.deepEqual(cal.filter(b=>b.kind==='english').map(b=>b.min),[10])
}
const withEnglish=[['bmmppa','smmpbv','bmmppa','smmpbv','bmmppa','sca']]
for(const [i,length] of [60,10,60,10,60,30,10].entries()){
  const date=plus('2026-12-21',i)
  const cal=planFor(ws,date,withEnglish)
  assert.deepEqual(cal.filter(b=>b.kind==='english').map(b=>b.min),[length])
  const custom=planFor({...ws,extra:[{kind:'english',min:15,title:'Английский',key:'extra-en',when:'all'}]},date,withEnglish)
  assert.deepEqual(custom.filter(b=>b.kind==='english').map(b=>b.key),['extra-en'])
}
for(const duration of [10,20,30,45,60])for(const review of [true,false]){
  const steps=englishSteps(duration,review)
  assert.equal(steps.reduce((s,x)=>s+x.min,0),duration)
  assert.equal(steps[0].id,review?'review':'listen')
  assert.equal(steps.at(-1).id,'note')
}
const sessions=blank()
const first=setupDay(sessions,date)
const tracker=sessions.workspace
const {session}=englishSession(tracker,date)
assert.equal(session.index,0)
Object.assign(session,{step:'check',minutes:45,mode:'vacation',phrase:'Can we meet earlier?'})
assert.equal(englishSession(JSON.parse(JSON.stringify(tracker)),date).session.step,'check')
assert.ok(validWorkspace(tracker))
assert.equal(planFor(tracker,date,[]).find(x=>x.kind==='english').min,45)
assert.equal(planFor({...tracker,mode:'short'},date,[]).at(-1).end,630)
const later=plus(date,1)
setupDay(sessions,later)
assert.equal(englishSession(tracker,later).session.index,0)
assert.equal(planFor(tracker,later,[]).find(x=>x.kind==='english').min,10)
first.english.finished=true
const afterBreak=plus(date,4)
setupDay(sessions,afterBreak)
const after=englishSession(tracker,afterBreak)
assert.equal(after.session.index,1)
assert.equal(after.previous.phrase,session.phrase)
{
  const history={days:{}}
  const units=Array.from({length:90},(_,i)=>({title:'Урок '+(i+1)}))
    for(let i=0;i<=120;i++){
    const d=plus(date,i)
    history.days[d]={}
    const {session:attempt}=englishSession(history,d)
    assert.equal(attempt.index,i)
      assert.equal(unitFor(units,attempt),units[i<90?i:60+(i-90)%30])
    const due=dueEnglish(history,d)
    assert.deepEqual(due.map(x=>x.d),[1,3,7,14].filter(n=>n<=i).map(n=>plus(d,-n)))
    const plan=englishSteps(10,due.length)
      assert(plan.find(x=>x.id==='listen').min>=2)
    assert.equal(plan.reduce((sum,x)=>sum+x.min,0),10)
    Object.assign(attempt,{finished:true,reviewed:due.map(x=>x.d),rating:i%4})
    assert(validEnglish(attempt))
  }
    const gap={days:{[date]:{english:{edition:2,index:0,finished:true,phrase:'Old note'}}}}
  assert.equal(dueEnglish(gap,plus(date,9)).length,1)
  gap.days[plus(date,9)]={english:{index:1,finished:true,edition:2,reviewed:[date]}}
  assert(!dueEnglish(gap,plus(date,10)).some(x=>x.d===date))
  assert(dueEnglish(gap,plus(date,14)).some(x=>x.d===date))
  assert.equal(savedTitle({units,legacyTitles:['Архив']},{index:0}),'Архив')
  assert.equal(savedTitle({units,legacyTitles:['Архив']},{index:0,edition:2}),'Урок 1')
    const pack={units,previousUnits:[{title:'Ранний урок'}],legacyTitles:['Архив']}
    const old={edition:2,index:0,finished:true,phrase:'Older note',rating:2}
    const draft={edition:2,index:1,step:'note',minutes:45,phrase:'Draft',bookmark:'04:00',rating:1}
    const mixed={days:{[date]:{english:old},[later]:{english:draft},[afterBreak]:{}}}
    assert.equal(englishSession(mixed,date).session,old)
    assert.equal(savedTitle(pack,old),'Ранний урок')
    const migrated=englishSession(mixed,later).session
    assert.equal(mixed.days[later].previousEnglish,draft)
    assert.equal(migrated.minutes,45)
    assert.equal(migrated.rating,undefined)
    assert.equal(migrated.phrase,undefined)
    assert.equal(migrated.step,undefined)
    assert.equal(migrated.index,0)
    assert.equal(savedTitle(pack,migrated),'Урок 1')
    migrated.finished=true
    assert.equal(englishSession(mixed,afterBreak).session.index,1)
    assert.equal(dueEnglish(mixed,later)[0].s.phrase,'Older note')
    assert.equal(dueEnglish({days:{[date]:{english:{...old,phrase:''}}}},later).length,0)
  assert(!validEnglish({index:0,rating:7}))
  assert(!validEnglish({index:1,reviewed:['invalid']}))
}
ws.mode='own'
ws.extra.push({key:'extra-demo',kind:'custom',title:'Тест',min:25,when:date})
assert.equal(planFor(ws,date,[]).length,1)
assert.equal(planFor(ws,plus(date,1),[]).length,0)
assert.ok(validWorkspace(JSON.parse(JSON.stringify(ws))))
for(const link of ['javascript:alert(1)','file:///local','data:text/html,a','https://a:b@example.org'])assert.equal(safeUrl(link),'')
assert.equal(timerLeft({until:2500},500),2)
assert.equal(timerLeft({until:2500},3000),0)
// Simulate the three groups without opening a private lesson pack.
const tasks=[14,19,20].flatMap((length,group)=>Array.from({length},(_,i)=>({
  group:'project'+group,project:'Demo '+group,title:'Step '+i,
  link:'https://sqlka.ru/projects'+(group?'':'#project=77&mode=guided&step=clean%3Astep-4'),
  step:group?'stage:step-'+(i+1):undefined
})))
const route=projectPlan(tasks)
assert.equal(route.steps.length,61)
assert.equal(route.sessions.length,16)
assert.equal(new Set(route.steps.map(s=>s.key)).size,61)
assert.ok(route.sessions.every(s=>s.goal&&s.steps.length>=3&&s.steps.length<=5&&s.steps.every(t=>s.group===t.group)))
assert.deepEqual(route.steps.slice(8).map(s=>s.key),tasks.map((_,i)=>i))
assert.deepEqual(route.sessions[0].steps.map(s=>s.step),[1,2,3,4,5].map(n=>'contract:step-'+n))
assert.equal(projectAddress(route.steps[0],{}),'https://sqlka.ru/projects#project=77&mode=guided&step=contract%3Astep-1')
assert.equal(projectAddress(route.steps[8],{}),tasks[0].link)
assert.equal(projectAddress(route.steps[22],{}),'https://sqlka.ru/projects')
assert.equal(projectAddress(route.steps[22],{project1:'42'}),'https://sqlka.ru/projects#project=42&mode=guided&step=stage%3Astep-1')
assert.equal(projectInstructions(route.steps[2],true).command,'py -3 runtime.py setup\npy -3 runtime.py generate --size small --scenario base')
assert.equal(projectInstructions({command:'py -3 inspect_clean.py'}).command,'python3 inspect_clean.py')
assert.equal(projectInstructions({command:'docker compose ps'}).command,'docker compose ps')
const learner=blank()
const today=setupDay(learner,date)
today.timer={key:'pc1',left:3240000}
const cursor=()=>projectPosition(learner,route)
assert.equal(cursor().current.key,'contract:step-1')
toggleProjectStep(learner,route,route.steps[2])
assert.equal(cursor().current.key,'contract:step-1')
toggleProjectStep(learner,route,cursor().current)
toggleProjectStep(learner,route,cursor().current)
assert.equal(cursor().current.key,'contract:step-4')
assert.equal(cursor().done,3)
assert.equal(today.timer.left,3240000)
assert.deepEqual(today.done,[])
learner.workspace.notes['project:project0']='Вернуться к чтению CSV'
complete(today,'pc1')
const tomorrow=JSON.parse(JSON.stringify(learner))
setupDay(tomorrow,plus(date,1))
assert.ok(validWorkspace(tomorrow.workspace))
assert.equal(projectPosition(tomorrow,route).current.key,'contract:step-4')
assert.equal(tomorrow.workspace.notes['project:project0'],'Вернуться к чтению CSV')
assert.ok(!validWorkspace({...tomorrow.workspace,pcIntro:{done:'bad'}}))
toggleProjectStep(learner,route,route.steps[1])
assert.equal(cursor().done,2)
assert.equal(cursor().current,route.steps[1])
for(let i=2;i<61;i++){
  toggleProjectStep(learner,route,cursor().current)
  assert.equal(cursor().done,i+1)
  if(!cursor().remaining.length)selectProjectStep(learner,cursor().next,route)
}
assert.equal(learner.pc,53)
assert.equal(learner.workspace.pcDone.length,53)
assert.equal(cursor().current,undefined)
assert.ok(validWorkspace(learner.workspace))
const migrated=blank()
migrated.pc=2
setupDay(migrated,date)
assert.deepEqual(migrated.workspace.pcDone,[0,1])
assert.equal(projectPosition(migrated,route).current.key,2)
assert.ok(isChecked(migrated.workspace,route.steps[8]))
selectProjectStep(migrated,route.steps[12],route)
toggleProjectStep(migrated,route,route.steps[12])
assert.deepEqual(migrated.workspace.pcDone,[0,1,4])
assert.equal(migrated.pc,2)
toggleProjectStep(migrated,route,route.steps[10])
toggleProjectStep(migrated,route,route.steps[11])
assert.equal(projectPosition(migrated,route).next.key,5)
assert.equal(migrated.workspace.pcDone.length,5)
selectProjectStep(migrated,route.steps[0],route)
assert.equal(projectPosition(migrated,route).current,route.steps[0])
assert.equal(migrated.workspace.pcDone.length,5)
assert.equal(projectPlan([]).steps.length,0)
console.log('OK · SQLka checklist, old saves, resume after a pause, all 61 steps')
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
