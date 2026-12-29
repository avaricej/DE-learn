import {calendarSlots} from '../calendar/slots.mjs?v=1'
import {validEnglish} from './english.mjs?v=1'
// Daily blocks are independent of the quiz and of SQLka's own checkboxes.
export const names={
  topic:'КУРС · одна тема', drill:'Повторение тем', quiz:'Пять заданий', mentor:'Курс ментора',
  pc:'Проект SQLka', mock:'Мок-собеседование', errors:'Разбор ошибок', python:'Практика Python',
  sql:'Практика SQL', audio:'Аудиотека', english:'Английский', hse:'ВШЭ', search:'Поиск вакансий',
  apply:'Отклик', interviews:'Разбор собеседования', promo:'Продвижение SQLka', plan:'Планы на неделю',
  rest:'Перерыв', lunch:'Обед и прогулка', business:'Бизнес-практикум', custom:'Своё занятие'
}
export const modes={vacation:'Каникулы · 6 ч с перерывами',short:'Лёгкий день · 90 мин',calendar:'По календарю DE-learn',own:'Свой план'}
export const clock=min=>String(Math.floor(min/60)%24).padStart(2,'0')+':'+String(min%60).padStart(2,'0')
export const weekday=date=>(new Date(date+'T12:00:00').getDay()+6)%7
export const pause=k=>k==='rest'||k==='lunch'
export function coursePrompt(mentorTopic){
  const topic=mentorTopic?.trim()
  if(mentorTopic!=null&&!topic)return ''
  const start=topic?
    'У ментора я открыл тему «'+topic+'». Давай разберём именно её с нуля. Сначала покажи, какую задачу она решает на практике. Объясняй простыми словами, по одному шагу. На одном примере покажи данные до и после. Дай короткий конспект по цветам и ответ для собеседования.':
    'Продолжим с того места, где остановились в этом чате. Выбери одну следующую тему курса. Свяжи её с прошлым примером, покажи схему и короткий конспект по цветам.'
  return start+' Дай одно задание и дождись моего ответа. Когда разберём решение, подготовь карточку для DE-learn по AGENTS.md с вопросом, подсказкой, объяснением и тремя вариантами для автопроверки в «Сегодня». Перед публикацией покажи мне результат.'
}
// Read the same named rounds as the handbook. One question may appear in several rounds.
export function interviewRounds(cards,subject,labs){
  const sets=new Map()
  function put(name,item,n){
    if(!item?.question||!item.answer)return
    if(!sets.has(name))sets.set(name,[])
    sets.get(name).push({...item,n})
  }
  if(subject==='Python'){
    labs.forEach(c=>put('Python',c.interview))
    return sets
  }
  const sql=subject==='SQL'
  for(const c of cards.values()){
    if(sql===c.id.startsWith('sql-'))put(subject,c.interview)
  }
  for(const c of cards.values()){
    const db=(c.dbMock||[]).map(q=>q.useInterview?{...c.interview,...q}:q)
    if(!sql)for(const q of db)put('Мок БД',q,q.n)
    for(const q of [c.interview,...c.followups||[],...db]){
      if(q?.useInterview)continue
      for(const [name,n] of Object.entries(q?.rounds||{})){
        if(sql===name.includes('SQL'))put(name,q,n)
      }
    }
  }
  for(const items of sets.values())items.sort((a,b)=>(a.n||0)-(b.n||0))
  return sets
}
export function safeUrl(raw){
  try{
    const u=new URL(raw)
    if(u.protocol==='https:'&&!u.username&&!u.password)return u.href
  }catch{}
  return ''
}
export function planFor(config,date,weeks){
  const day=weekday(date), plan=[], counts={}
  let t=config.mode==='calendar'&&day>=5?600:540
  function add(kind,min,other={}){
    const n=counts[kind]=(counts[kind]||0)+1
    plan.push({key:kind+n,kind,min,title:names[kind],...other})
  }
  const cycle=['python','sql','python','sql','python','sql','python'][day]
  const extra=config.extra.filter(x=>!x.disabled&&(x.when==='all'||(x.when==='work'&&day<5)||x.when===date||x.when===String(day)))
  const personal=extra.find(x=>x.kind==='english')
  if(config.mode==='calendar'){
    const label={m:'mentor',p:'pc',u:'hse',v:'search',r:'apply',h:'interviews',a:'english',c:'promo',l:'plan',t:'rest',o:'lunch'}
    for(const [k,duration] of calendarSlots(weeks[config.week],day,!personal)){
      if('bsy'.includes(k)){
        if(!counts.quiz)add('quiz',15)
        else add('drill',15)
        add('mock',35,{subject:{b:'Базы данных',s:'SQL',y:'Python'}[k]})
        add('errors',10)
      }else if(k==='m'||k==='x'){
        if(!counts.topic){
          add('topic',15)
          add('mentor',(k==='x'?30:duration)-15)
        }else add(cycle,duration)
        if(k==='x')add('pc',30)
      }else if(label[k])add(label[k],duration)
    }
  }else if(config.mode!=='own'){
    add('topic',15)
    add('quiz',15)
    add('rest',10)
    if(config.mode==='short'){
      add('mentor',20);add('pc',personal?30:20)
      if(!personal)add('english',10)
    }else{
      add('mentor',45);add('drill',15);add('rest',20);add('pc',60);add('lunch',60)
      add('mock',45,{subject:day%2?'SQL':'Базы данных'});add('rest',15)
      add('errors',day%2&&!personal?20:30)
      add(cycle,20)
      if(day%2)add('audio',10)
      if(!personal)add('english',10)
    }
  }
  for(const x of extra){
    const {kind,min,title,key,url,task}=x
    if(kind==='english'&&counts.english&&config.mode!=='own'){
      // Honour an existing personal lesson even on a calendar day with English.
      if(x===personal)Object.assign(plan.find(b=>b.kind==='english'),{min,title,key,url,task})
      continue
    }
    add(kind,min,{key,title,url,task})
  }
  const session=config.days?.[date]?.english
  const english=plan.find(b=>b.kind==='english')
  if(english&&session?.mode===config.mode&&[10,45].includes(session.minutes))english.min=session.minutes
  return plan.map(item=>{
    const start=t
    t+=item.min
    return {...item,start,end:t}
  })
}
export function setupDay(state,date,week=2) {
  const ws=state.workspace??={mode:'vacation',week,extra:[],days:{},notes:{},lab:{},links:{}}
  // Older saves had a sequential route. The cursor could only advance by completing a step.
  ws.pcDone??=Array.from({length:state.pc},(_,i)=>i)
  const d=ws.days[date]??={done:[],skip:[],focus:null,inputs:{},drills:[]}
  return d
}
export function progress(d,plan){
  const tasks=plan.filter(x=>!pause(x.kind))
  return [tasks.filter(x=>d.done.includes(x.key)).length,tasks.length]
}
export function complete(d,key,skip=false){
  d.done=d.done.filter(x=>x!==key)
  d.skip=d.skip.filter(x=>x!==key)
  ;(skip?d.skip:d.done).push(key)
  d.focus=null
  d.timer=null
}
export function resume(d,key){
  d.done=d.done.filter(x=>x!==key)
  d.skip=d.skip.filter(x=>x!==key)
  d.focus=key
  d.timer=null
}
export function pick(d,plan){
  return plan.find(x=>x.key===d.focus)||plan.find(x=>!d.done.includes(x.key)&&!d.skip.includes(x.key))
}
export function timerLeft(timer,now=Date.now()){
  return Math.max(0,Math.ceil(((timer.until??(now+timer.left))-now)/1000))
}
export function validWorkspace(ws){
  if(ws==null)return true
  const obj=x=>x&&typeof x==='object'&&!Array.isArray(x)
  return obj(ws)&&Object.hasOwn(modes,ws.mode)&&Number.isInteger(ws.week)&&ws.week>=0&&ws.week<4&&
    obj(ws.notes)&&obj(ws.lab)&&obj(ws.links)&&obj(ws.days)&&Array.isArray(ws.extra)&&
    (ws.pcDone==null||Array.isArray(ws.pcDone)&&ws.pcDone.every(i=>Number.isSafeInteger(i)&&i>=0))&&
    (ws.pcIntro==null||obj(ws.pcIntro)&&Array.isArray(ws.pcIntro.done)&&ws.pcIntro.done.every(k=>typeof k==='string')&&
      (ws.pcIntro.at==null||typeof ws.pcIntro.at==='string'))&&
    ws.extra.every(x=>Object.hasOwn(names,x.kind)&&/^extra-[\w-]+$/.test(x.key)&&
      typeof x.title==='string'&&Number.isSafeInteger(x.min)&&x.min>=1&&x.min<=240&&typeof x.when==='string')&&
    Object.values(ws.days).every(d=>Array.isArray(d.done)&&Array.isArray(d.skip)&&obj(d.inputs)&&Array.isArray(d.drills)&&validEnglish(d.english))
}
