import {calendarSlots} from '../calendar/slots.mjs?v=1'
import {validEnglish} from './english.mjs?v=4'
import {validMandarin,validRoute} from './mandarin.mjs?v=2'
import {mandarinChoices} from '../calendar/mandarin.mjs?v=1'
import {validReviews} from './mock.mjs?v=1'
// Daily blocks are independent of the quiz and of SQLka's own checkboxes.
export const names={
  topic:'КУРС · одна тема', drill:'Повторение тем', quiz:'Пять заданий', mentor:'Курс ментора',
  pc:'Проект SQLka', mock:'Мок-собеседование', errors:'Разбор ошибок', python:'Практика Python',
  sql:'Практика SQL', audio:'Аудиотека', english:'Английский', hse:'ВШЭ', search:'Поиск вакансий',
  apply:'Отклик', interviews:'Разбор собеседования', promo:'Продвижение SQLka', plan:'Планы на неделю',
  rest:'Перерыв', lunch:'Обед и прогулка', business:'Бизнес-практикум', custom:'Своё занятие'
}
export const modes={vacation:'Каникулы · основа 6 ч',short:'Лёгкий день · основа 90 мин',calendar:'По календарю DE-learn',own:'Свой план'}
export const clock=min=>String(Math.floor(min/60)%24).padStart(2,'0')+':'+String(min%60).padStart(2,'0')
export const weekday=date=>(new Date(date+'T12:00:00').getDay()+6)%7
export const pause=k=>k==='rest'||k==='lunch'
const teachingStyle='Начни с двух коротких фраз. Напомни, что было известно на конкретном примере и что теперь изменилось. Сначала покажи, зачем это нужно, потом назови термин простыми словами. Сохраняй те же числа, имена и даты.'
export function coursePrompt(mentorTopic){
  const topic=mentorTopic?.trim()
  if(mentorTopic!=null&&!topic)return ''
  const start=topic?
    'У ментора я открыл тему «'+topic+'». Разберём только её с нуля.':
    'Продолжим с последнего разобранного примера в этом чате. Выбери одну следующую тему курса. Если место остановки неизвестно, сначала уточни его.'
  return [start,teachingStyle,
    'Первый ответ — маленькая таблица или схема, одна выделенная строка и один вопрос о том, что с ней произойдёт. Без готового решения. Дождись моего ответа.',
    'Дальше веди по одному шагу. Покажи на той же строке, что было → что сделали → что изменилось → какая от этого польза. Объясни, откуда взялись числа. Если я запутался, замени объяснение рисунком или более простым примером. Не переходи к другой теме.',
    'Когда я пойму, дай 3–5 строк в тетрадь. Чёрной — заголовок, синей — смысл и пример, красной — возможная ошибка, зелёной — вопрос. Скажи, что нарисовать. Дай ответ на собеседовании в 2–3 предложениях и одно задание с изменённым условием. Остановись до моего ответа.',
    'После разбора задания подготовь карточку DE-learn по AGENTS.md. Сохрани понятный мне пример, исходные данные, схему, вопрос, подсказку, три варианта и разбор на данных вопроса. Напомни, с чего продолжить. Перед публикацией покажи мне результат.'
  ].join('\n\n')
}
export function helpPrompt(q,parts=[]){
  if(!q)return ''
  const rowsText=rows=>rows.map(row=>row.join(' | ')).join('\n')
  const tables=q.before?[q.before.label,...q.before.tables.map(t=>t.caption+'\n'+rowsText([t.columns,...t.rows]))].join('\n\n'):''
  return ['Я в DE-learn на шаге «'+q.title+'». Помоги только с этим заданием.',
    q.today?'Пример из урока. '+q.context:q.context,tables,Array.isArray(q.visual)?rowsText(q.visual):'',q.code,q.rule,
    q.today?'Задание для проверки. Используй именно его условия, они могут отличаться от примера.':'',q.question||q.task,
    (q.today?.options||q.options||[]).join(' • '),parts.join('\n'),
    teachingStyle,
    'Объясни, что требуется найти. Покажи исходные данные в короткой схеме, выдели одну важную строку. Если данных не хватает, спроси о них. Дай одну подсказку и задай один наводящий вопрос. Не раскрывай решение или верный вариант. Дождись моего ответа. Если я запутался, покажи этот шаг иначе.'
  ].filter(Boolean).join('\n\n')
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
  // Keep practice references and visuals attached to their own question.
  const enrich=(c,q)=>({
    ...q,
    visual:q.visual??(q===c.interview||q.useInterview?c.visual:undefined),
    examples:(q.examples??(q.sql?[{code:q.sql}]:[])).map(x=>x.practiceExample?
      {...x,code:c.practice?.example,setup:c.practice?.setup}:x)
  })
  for(const c of cards.values()){
    if(sql===c.id.startsWith('sql-')&&c.interview)put(subject,enrich(c,c.interview))
  }
  for(const c of cards.values()){
    const db=(c.dbMock||[]).map(q=>q.useInterview?{...c.interview,...q}:q)
    if(!sql)for(const q of db)put('Мок БД',enrich(c,q),q.n)
    for(const q of [c.interview,...c.followups||[],...db]){
      if(q?.useInterview)continue
      for(const [name,n] of Object.entries(q?.rounds||{})){
        if(sql===name.includes('SQL'))put(name,enrich(c,q),n)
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
export function planFor(config,date,weeks,mandarin=0){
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
  // Only append to the existing plan. Keep every earlier key and time intact.
  if(mandarin>0&&mandarinChoices.includes(mandarin))
    add('mandarin',mandarin,{title:'Китайский · мандарин'})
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
  return obj(ws)&&validRoute(ws.mandarinRoute)&&Object.hasOwn(modes,ws.mode)&&Number.isInteger(ws.week)&&ws.week>=0&&ws.week<4&&
    obj(ws.notes)&&obj(ws.lab)&&obj(ws.links)&&obj(ws.days)&&Array.isArray(ws.extra)&&validReviews(ws.mockReviews)&&
    (ws.pcDone==null||Array.isArray(ws.pcDone)&&ws.pcDone.every(i=>Number.isSafeInteger(i)&&i>=0))&&
    (ws.pcIntro==null||obj(ws.pcIntro)&&Array.isArray(ws.pcIntro.done)&&ws.pcIntro.done.every(k=>typeof k==='string')&&
      (ws.pcIntro.at==null||typeof ws.pcIntro.at==='string'))&&
    ws.extra.every(x=>Object.hasOwn(names,x.kind)&&/^extra-[\w-]+$/.test(x.key)&&
      typeof x.title==='string'&&Number.isSafeInteger(x.min)&&x.min>=1&&x.min<=240&&typeof x.when==='string')&&
    Object.values(ws.days).every(d=>Array.isArray(d.done)&&Array.isArray(d.skip)&&obj(d.inputs)&&Array.isArray(d.drills)&&validEnglish(d.english)&&validEnglish(d.previousEnglish)&&validMandarin(d.mandarin))
}
