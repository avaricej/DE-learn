import {mountWritten,markText} from './write-ui.mjs?v=1'
import {describe,dockerTask} from './written.mjs?v=1'
import '../cluster-orders.mjs?v=1'
import {readCalendar,parseCalendar,applyCalendar} from '../calendar/preferences.mjs?v=1'
import {walkHTML} from '../walk.mjs?v=1'
import {createGuide} from './guide.mjs?v=write1'
import {freePractice} from './free.mjs?v=write1'
import {validPractice} from './practice.mjs?v=3-cn1'
import {coursePrompt,helpPrompt,validWorkspace} from './day.mjs?v=speak1-cn1'
import {localDate,plus,bank,blank,prepare,record,tally,currentTask,graded,proceed,orderOf,recordChecked} from './engine.mjs?v=write1'
import {catalog,hasQuiz,historyFor,fresh,recommend,begin,assess,validCourse} from './course.mjs?v=write1'

const $=id=>document.getElementById(id)
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const fmt=n=>n==null?'—':String(n).replace('.',',')
const primary=(id,title)=>'<button class="primary" id="'+id+'">'+title+' <span aria-hidden="true">→</span></button>'
const code=s=>'<pre>'+escape(s)+'</pre>'
const storage='de-today-v1'
const encoder=new TextEncoder(), decoder=new TextDecoder()
const base64=data=>{
  let text=''
  for(let i=0;i<data.length;i+=8192)text+=String.fromCharCode(...data.subarray(i,i+8192))
  return btoa(text)
}
const bytes=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0))
let data,tasks,state,master,saveKey,salt,previous=null,blocked=false,ready=false,write=Promise.resolve(),pending=0
let cards=new Map()
let guide,practice
let lastSnapshot
const lesson=()=>guide?.studying?state.course?.active:null
function connect(){
  practice?.dispose()
  guide?.dispose()
  guide=createGuide({practice:n=>practice.chinese(n),state,data,tasks,catalog:()=>cards,save,render,escape,table,code,fold,readLibrary,diagram,snapshot})
  practice=freePractice({state,guide,data,tasks,catalog:()=>cards,save,escape,table,code,fold,
    readLibrary,diagram,snapshot,theory,studyNotes,choice,support,blocked:()=>blocked})
}
async function readLibrary(){
  const response=await fetch('../listen/',{cache:'no-cache',signal:AbortSignal.timeout(8500)})
  const encrypted=(await response.text()).match(/const payload\s*=\s*['"]([^'"]+)/)[1]
  const html=await open(encrypted,true)
  const serialized=html.split('const rows=')[1].split('const reviews=')[0].trim()
  return JSON.parse(serialized.replace(/,\s*\]$/,']'))
}
const stages=['read','question','result']
async function loadCards(refresh=false){
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),6500)
  try{
    const url='../cards.json'+(refresh?'?refresh='+Date.now():'')
    const res=await fetch(url,{cache:'no-store',signal:controller.signal})
    if(!res.ok)throw Error('catalog')
    cards=catalog(await res.json())
    $('sync').textContent='Загружено тем — '+cards.size+'.'
  }catch{
    $('sync').textContent='Справочник не загрузился. Проверь подключение и нажми «Обновить темы». Задания на день доступны.'
  }finally{clearTimeout(timer)}
}
function keyFor(salt) {
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},master,
    {name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function open(text,raw=false) {
  const pack=bytes(text)
  const salt=pack.slice(0,16), key=await keyFor(salt)
  const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:pack.subarray(16,28)},key,pack.subarray(28))
  if(raw)return decoder.decode(clear)
  return {key,salt,value:JSON.parse(decoder.decode(clear))}
}
async function packProgress(text) {
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const enc=await crypto.subtle.encrypt({name:'AES-GCM',iv},saveKey,encoder.encode(text))
  const result=new Uint8Array(28+enc.byteLength)
  result.set(salt); result.set(iv,16); result.set(new Uint8Array(enc),28)
  return base64(result)
}
function validate(s) {
  const r=s?.current
  if (s?.version!==1 || !r || !Array.isArray(r.ids) || r.ids.length!==5 || !r.ids.every(id=>tasks.has(id)) ||
      !Number.isInteger(s.pc) || s.pc<0 || s.pc>data.pc.length || !Number.isInteger(s.sessions) || s.sessions<0 ||
      !Number.isInteger(r.index) || !data.lessons[r.index] || !Number.isInteger(r.pos) || r.pos<0 || r.pos>5 ||
      !!r.finished!==(r.pos===5) || !Array.isArray(r.answers) || ![r.pos,r.pos+1].includes(r.answers.length) ||
      !s.log || !s.due || !validPractice(s.free) || !validWorkspace(s.workspace) || !validCourse(s.course) || !Object.keys(s.due).every(id=>tasks.has(id)) ||
      !Object.values(s.log).every(v=>[v.solo,v.help,v.miss].every(Number.isSafeInteger) && Array.isArray(v.items)
        && v.items.every(x=>(tasks.has(x.id)||(x.id?.startsWith('card:')&&typeof x.title==='string'))&&[0,1,2].includes(x.mark)))) throw Error('format')
}
function warn(text) {
  blocked=true
  $('warning').textContent=text
  $('warning').hidden=false
  $('persistence').textContent='Сохранение в браузере приостановлено'
}
function save() {
  if(blocked) return
  const snapshot=JSON.stringify(state)
  if(snapshot===lastSnapshot)return
  lastSnapshot=snapshot
  $('persistence').textContent='Сохраняю…'
  pending++
  write=write.then(async()=>{
    if(blocked)return
    const sealed=await packProgress(snapshot)
    if(localStorage.getItem(storage)!==previous){
      warn('В другой вкладке есть изменения. Открой занятие заново, чтобы их увидеть.')
      return
    }
    localStorage.setItem(storage,sealed)
    previous=sealed
    dispatchEvent(new CustomEvent('de-saved',{detail:'today'}))
  }).catch(()=>warn('Не удалось записать прогресс. Сохрани файл в разделе «Как это работает».'))
    .finally(()=>{if(!--pending && !blocked)$('persistence').textContent='Сохранено в этом браузере'})
}
async function initProgress(){
  try{previous=localStorage.getItem(storage)}
  catch{warn('Хранилище недоступно. Чтобы продолжить позже, сохрани файл в разделе «Как это работает».')}
  if(previous) {
    try{
      const opened=await open(previous)
      validate(opened.value)
      state=opened.value;saveKey=opened.key;salt=opened.salt
      lastSnapshot=JSON.stringify(state)
    } catch {
      warn('Старое сохранение не открылось. Оно не перезаписано. Можно восстановить данные из своего файла.')
    }
  }
  if(!state){
    salt=crypto.getRandomValues(new Uint8Array(16))
    saveKey=await keyFor(salt)
    state=blank()
  }
}
async function syncProgress(){
  if(!blocked){
    try{
      const {mountSync}=await import('../cloud.mjs?v=auto1')
      await mountSync({master,section:'today',host:$('deviceSync'),today:{
        ready:()=>!blocked&&!pending&&localStorage.getItem(storage)===previous,
        prepare:async raw=>{
          const opened=await open(raw)
          validate(opened.value)
          const s=opened.value
          const description='тем с ответом '+Object.keys(s.course?.history||{}).length+', тренировок '+s.sessions
          return {description,apply(){
            localStorage.setItem(storage,raw)
            previous=raw
            state=s;saveKey=opened.key;salt=opened.salt
            lastSnapshot=JSON.stringify(state)
            if(ready){
              prepare(data,state,localDate())
              connect()
              render(true)
              save()
            }
          }}
        },
        refresh(scope){
          if(ready&&scope==='calendar'){
            if(state.workspace?.mode==='calendar')state.workspace.week=Number(localStorage.getItem('scheduleMode'))
            render()
          }
          if(ready&&scope==='listen'&&guide.block?.kind==='audio')guide.draw()
        }
      }})
    }catch{$('deviceSync').textContent='Синхронизация недоступна. Продолжай на этом устройстве.'}
  }
  if(prepare(data,state,localDate()))save()
  else if(!blocked)$('persistence').textContent='Сохранено в этом браузере'
}
$('gate').onsubmit=async event=>{
  event.preventDefault()
  const b=event.target.querySelector('button')
  b.disabled=true
  $('gateMsg').textContent=''
  let phase='network'
  try{
    const res=await fetch('lessons.dat?v=9',{cache:'no-cache'})
    if(!res.ok)throw Error('download')
    const content=(await res.text()).trim()
    if(!globalThis.crypto?.subtle)throw Error('https')
    phase='key'
    master=await crypto.subtle.importKey('raw',encoder.encode($('secret').value),'PBKDF2',false,['deriveKey','deriveBits'])
    data=(await open(content)).value
    $('secret').value=''
    phase='start'
    tasks=bank(data)
    await Promise.all([loadCards(),initProgress()])
    if(!blocked)$('gateMsg').textContent='Открываю сохранение…'
    await syncProgress()
    $('gateMsg').textContent=''
    connect()
    render()
    $('gate').hidden=true
    $('school').hidden=false
    $('lock').hidden=false
    ready=true
    window.scrollTo(0,0)
  }catch{
    $('gateMsg').textContent=phase==='network'?'Не удалось получить задания. Проверь подключение и открой страницу по HTTPS.':
      phase==='key'?'Не удалось открыть занятие. Проверь пароль.':'Не удалось открыть занятия. Обнови страницу.'
  }finally{b.disabled=false}
}
$('lock').onclick=async()=>{practice?.checkpoint();await write;location.reload()}
window.addEventListener('storage',e=>{
  if(ready && (e.key===storage||e.key===null) && e.newValue!==previous)warn('В другой вкладке есть изменения. Открой занятие заново, чтобы их увидеть.')
})
function checkDate(){
  if(!ready || $('date').dateTime===localDate())return
  const created=prepare(data,state,localDate())
  if(created)save()
  render()
}
window.addEventListener('focus',checkDate)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkDate()})

function table(rows,caption='',highlight=-1){
  return '<div class="tablebox'+(rows[0].length>=4?' compact-records':'')+'"><table>'+(caption?'<caption>'+escape(caption)+'</caption>':'')+
    '<thead><tr>'+rows[0].map(s=>'<th scope="col">'+escape(s)+'</th>').join('')+
    '</tr></thead><tbody>'+rows.slice(1).map((r,i)=>(i===highlight?'<tr class="changed">':'<tr>')+
      r.map((v,j)=>'<td data-column="'+escape(rows[0][j])+'">'+escape(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
}
function snapshot(group){
  if(!group)return ''
  return '<figure class="snapshot"><figcaption>'+escape(group.label)+'</figcaption><div>'+
    group.tables.map(t=>table([t.columns,...t.rows],t.caption,t.highlight)).join('')+'</div></figure>'
}
function statusPanel(){
  const today=localDate(), now=new Date(), stats=tally(state.log,today)
  const current=state.current, active=lesson()
  const routine=!active&&guide.block?.kind!=='quiz'
  const [blocks,count]=guide.progress
  const done=routine?blocks:active?stages.indexOf(active.step)+(active.step==='result'?1:0):current.answers.length
  const length=routine?count:active?3:current.ids.length
  $('date').dateTime=today
  $('date').textContent=now.toLocaleDateString('ru',{weekday:'short',day:'numeric',month:'long'})
  $('progress').textContent=routine?'Шагов · '+blocks+' / '+count:active?['КУРС · 1/3 · Разбор','КУРС · 2/3 · Вопрос','КУРС · 3/3 · Итог'][stages.indexOf(active.step)]:
    'Выполнено '+done+' из '+length
  $('grade').textContent=stats.total?'За день · '+fmt(stats.score)+' / 10':'Оценка · — / 10'
  $('track').setAttribute('aria-valuenow',done)
  $('track').hidden=!length
  $('track').setAttribute('aria-valuemax',length||1)
  $('track').innerHTML=Array.from({length},(_,i)=>'<span class="'+(i<done?'done':i===done?'now':'')+'"></span>').join('')
}
function showHistory(){
  const now=localDate(), s=tally(state.log,now)
  const bars=Array.from({length:7},(_,i)=>{
    const day=plus(now,i-6), report=tally(state.log,day)
    const label=new Date(day+'T12:00:00').toLocaleDateString('ru',{weekday:'short'})
    return '<div title="'+day+' · ответов '+report.total+'">'+fmt(report.score)+'<i><span style="height:'+(report.score===null?0:Math.max(3,10*report.score))+'%"></span></i>'+label+'</div>'
  }).join('')
  const list=state.log[now]?.items||[]
  $('historyBody').innerHTML='<b>Оценки за 7 дней</b><div class="bars">'+bars+'</div>'+
    '<p>Тем справочника с ответом — '+Object.keys(state.course?.history||{}).length+'. Занятий с пятью заданиями — '+state.sessions+'. Дней с оценками — '+Object.keys(state.log).length+'.</p>'+
    (s.total?'<p>Сегодня самостоятельно — '+s.solo+', с подсказкой — '+s.help+', с ошибкой — '+s.miss+'.</p>'+
    table([['Задание','Баллы'],...list.map(row=>[tasks.get(row.id)?.title||row.title,row.mark*5])]):'<p>Здесь будут результаты первых ответов за сегодня.</p>')+
    '<p class="footline">Баллы за ответ — 10 самостоятельно, 5 с подсказкой, 0 при ошибке. Оценка за день — среднее по ответам.</p>'
}
function support(q) {
  if(!q.interview && !q.notes)return ''
  const t=q.interview
  return '<details class="help"><summary>'+(q.notes?'В тетрадь и на собеседование':'Как ответить на собеседовании')+'</summary>'+
    (q.notes?'<p><b>Чёрной</b> · '+escape(q.noteTitle||q.title)+'</p><p><b style="color:#184c9d">Синей</b> · '+escape(q.notes)+'</p><p><b style="color:#09614d">Зелёной</b> · '+escape(q.question)+'</p><p>'+escape(q.drawing||'Перерисуй таблицу из примера. Подчеркни значение, которое помогло ответить.')+'</p>':'')+
    (t?'<p><b>'+escape(t.question)+'</b></p><p>'+escape(t.answer)+'</p>':'')+'</details>'
}

function choice(q,a) {
  return '<div class="options">'+orderOf(q,state.sessions).map((i,k)=>{
    const right=a && i===q.correct,wrong=a && !right && i===a.value
    return '<button type="button" class="option '+(right?'true':wrong?'false':'')+'" data-answer="'+i+'" '+(a?'disabled':'')+
      '><span class="dot" aria-hidden="true">'+(right?'✓':wrong?'×':'АБВГД'[k])+'</span><span>'+escape(q.options[i])+'</span></button>'
  }).join('')+'</div>'
}
function arrange(q,a) {
  const picked=a?a.value:state.current.draft||[]
  if(a)return code(picked.map(i=>q.parts[i]).join('\n'))
  const parts=orderOf(q,state.sessions).filter(i=>!picked.includes(i)).map(i=>
    '<button type="button" class="part" data-part="'+i+'"><span class="dot" aria-hidden="true">+</span><code>'+escape(q.parts[i])+'</code></button>').join('')
  const lines=picked.map((i,k)=>'<div><span class="n">'+(k+1)+'</span><code>'+escape(q.parts[i])+'</code></div>').join('')
  return '<p class="footline">Нажимай на фрагменты по порядку. Выбрано '+picked.length+' из '+q.parts.length+'.</p>'+
    '<div class="parts">'+parts+'</div><div class="compose">'+lines+
    (lines?'<button id="undo" class="quiet">↶ Убрать последний</button>':'')+'</div>'+
    (parts?'':primary('checkOrder','Проверить порядок'))
}
function numeric(q,a) {
  if(a)return '<p>Твой ответ — <b>'+escape(a.value)+'</b></p>'
  return '<form id="numberForm" class="barline"><input id="number" aria-label="Твой ответ числом" placeholder="Введи число" maxlength="16" inputmode="numeric" autocomplete="off" required pattern="[0-9 ]+" title="Запиши ответ цифрами" value="'+escape(state.current.draft??'')+'"><button type="submit" class="primary">Проверить</button></form>'
}
function action(q,a) {
  if(!a) return state.current.hint?'<div class="note" role="status"><b>Подсказка</b>'+escape(q.hint)+'</div>':
    '<button id="hint" class="tip"><span class="hintsymbol" aria-hidden="true">?</span>Подсказка · до 5 баллов</button>'
  const right=q.options?q.options[q.correct]:q.answer
  const answer=a.mark?'':(q.parts?'<b>Верная последовательность</b>'+code(q.parts.join('\n')):'<p>Правильный ответ — '+escape(right)+'.</p>')
  const end=state.current.pos===state.current.ids.length-1
  return '<div id="feedback" role="status" class="feedback '+(a.mark?'good':'warm')+'"><b>'+
    (a.repeat?(a.mark?'Верно':'Разберём ошибку')+' · повтор без баллов':['Вернёмся к этому вопросу','Верно с подсказкой · 5/10','Самостоятельно · 10/10'][a.mark])+'</b>'+answer+
    '<p>'+escape(q.explain)+'</p>'+snapshot(q.after)+'</div>'+primary('next',end?'Посмотреть итог':'Дальше')+support(q)
}
function submit(value) {
  if(record(state,tasks,localDate(),value)){
    save()
    render()
    $('next').focus({preventScroll:true})
    $('feedback').scrollIntoView({block:'nearest'})
    $('next').scrollIntoView({block:'nearest'})
  }
}
function showTask() {
  const q=currentTask(state,tasks), a=graded(state)
  const run=state.current
  const type=run.pos<2?'Повторение':q.parts?'Сборка решения':run.pos===2?'Короткий разбор':'Задача'
  // Already answered legacy steps retain their original rendering and score.
  if(run.writing||(!a&&run.draft==null)){
    const w=run.writing??={hint:run.hint}
    const t=describe(q), end=run.pos===run.ids.length-1
    $('stage').innerHTML='<p class="kicker">Шаг '+(run.pos+1)+' из '+run.ids.length+' · '+(q.parts?'Практика':type)+'</p><h2>'+escape(t.title)+'</h2><div data-written></div>'
    mountWritten($('stage').querySelector('[data-written]'),q,w,{table,diagram,snapshot,save,round:state.sessions,graded:true,
      hinted(){run.hint=true},score:()=>markText(graded(state)),allowSkip:true,skipLabel:'Оставить на повторение и идти дальше',
      grade(result){
        if(recordChecked(state,q,localDate(),result.value??w.values.join('\n'),result.ok)){statusPanel();showHistory()}
      },nextLabel:end?'Посмотреть итог':'Дальше',after:()=>support(q),
      next(){if(proceed(state,localDate())){save();render(true)}}})
    return
  }
  const ui=q.parts?arrange(q,a):q.options?choice(q,a):numeric(q,a)
  $('stage').innerHTML='<p class="kicker">Шаг '+(run.pos+1)+' из '+run.ids.length+' · '+type+'</p>'+
    '<h2>'+escape(q.title)+'</h2><p class="context">'+escape(q.context)+'</p>'+
    snapshot(q.before)+(q.visual?table(q.visual):'')+(q.code?code(q.code):'')+
    (q.rule?'<div class="note">'+escape(q.rule)+'</div>':'')+
    '<h3>'+escape(q.question)+'</h3>'+ui+action(q,a)
  if($('next')){
    $('next').onclick=()=>{
      if(proceed(state,localDate())){save();render(true)}
    }
    return
  }
  if($('hint'))$('hint').onclick=()=>{
    run.hint=true;save();showTask()
    $('stage').querySelector('.note[role=status]').scrollIntoView({block:'nearest'})
  }
  for (const b of $('stage').querySelectorAll('[data-answer]'))b.onclick=()=>submit(+b.dataset.answer)
  for (const b of $('stage').querySelectorAll('[data-part]'))b.onclick=()=>{
    const parts=run.draft??=[]
    const index=+b.dataset.part
    if(parts.includes(index))return
    parts.push(index);save();showTask()
    if($('checkOrder'))$('checkOrder').scrollIntoView({block:'nearest'})
  }
  if($('undo'))$('undo').onclick=()=>{run.draft.pop();save();showTask()}
  if($('checkOrder'))$('checkOrder').onclick=()=>submit(run.draft.slice())
  if($('numberForm')){
    $('number').oninput=()=>{run.draft=$('number').value;save()}
    $('numberForm').onsubmit=e=>{
      e.preventDefault()
      const value=$('number').value.trim()
      if(value)submit(value)
    }
  }
}
function showEnd(){
  const s=tally(state.log,localDate())
  const revisit=state.current.ids.filter((_,i)=>state.current.answers[i].mark<2)
  const next=data.lessons[state.sessions%data.lessons.length]
  $('stage').innerHTML='<p class="kicker">Занятие '+state.sessions+(state.sessions<=data.lessons.length?' из '+data.lessons.length:' · повторение')+'</p><h2>Все пять шагов пройдены</h2>'+
    '<div class="result"><b>'+(s.total?fmt(s.score)+' из 10 за сегодня':'Занятие завершено')+'</b>'+
    (s.total?'Самостоятельно — '+s.solo+' · С подсказкой — '+s.help+' · Ошибок — '+s.miss:'Ответы за прошлые дни хранятся в истории.')+'</div>'+
    (revisit.length?'<details class="help"><summary>Повторим позже · '+revisit.length+'</summary>'+
      revisit.map(id=>{const q=tasks.get(id); return '<p><b>'+escape(q.title)+'</b></p><p>'+escape(dockerTask(q)?.explain||q.explain)+'</p>'}).join('')+'</details>':'')+
    '<p>Следующая практика — «'+escape(next.title)+'».</p>'+
    primary('toPlan','Дальше по плану')+
    '<button class="tip" id="extra">Ещё пять заданий</button>'
  $('toPlan').onclick=()=>guide.finish()
  $('extra').onclick=()=>{
    state.current=null;prepare(data,state,localDate());save();render(true)
  }
}
function startTopic(card){
  const old=state.course?.active
  if(old&&old.card.id!==card.id&&old.step!=='result'&&
    !window.confirm('Перейти к другой теме? Незаконченный разбор начнётся заново. Ответы и пять заданий на день сохранятся.'))return
  begin(state,card,localDate())
  if(!guide.studying)guide.jumpKind('topic')
  else{save();render(true)}
}
function showCatalog(){
  const pending=state.course?.active?.card, additions=fresh(cards,state)
  const next=pending||recommend(cards,state,localDate())
  $('topics').querySelector('summary').textContent=!cards.size?'КУРС · загрузить темы':
    'КУРС · все темы ('+cards.size+')'+(additions.length?' · новых '+additions.length:'')
  const chosen=next?.id
  $('catalog').innerHTML=cards.size?'<label for="pick">Открыть любую тему справочника</label>'+
    '<select id="pick">'+[...cards.values()].map(c=>'<option value="'+escape(c.id)+'" '+(chosen===c.id?'selected':'')+'>'+
      (historyFor(state,c)?'✓ ':additions.includes(c)?'Новая · ':'')+escape(c.title)+'</option>').join('')+
    '</select><button id="openTopic">Открыть тему</button>':''
  if($('openTopic'))$('openTopic').onclick=()=>startTopic(cards.get($('pick').value))
}
$('refresh').onclick=async()=>{
  $('refresh').disabled=true
  $('sync').textContent='Проверяю справочник…'
  await loadCards(true)
  $('refresh').disabled=false
  if(guide.studying&&!lesson())render(true)
  else showCatalog()
}

function preparePrompt(){
  const active=lesson()
  const q=active?.card||(guide.block?.kind==='quiz'&&!state.current.finished?currentTask(state,tasks):
    ['pc','sql','python'].includes(guide.block?.kind)?guide.exercise:null)
  const docker=q&&dockerTask(q)
  const help=helpPrompt(docker?{...docker,question:docker.question+' '+docker.labels.join(' ')}:q,!docker&&q?.parts?orderOf(q,state.sessions).map(i=>q.parts[i]):[])
  const topic=$('mentorTopic')
  $('prompt').placeholder=topic?'Сначала впиши тему в блоке «Курс ментора».':''
  const choose=isNext=>{
    $('prompt').value=isNext?coursePrompt(topic?.value):help
    $('helpHere').setAttribute('aria-pressed',!isNext)
    $('nextTopic').setAttribute('aria-pressed',isNext)
    $('copied').textContent=''
  }
  $('intent').hidden=!q
  $('helpHere').onclick=()=>choose(false)
  $('nextTopic').onclick=()=>choose(true)
  if(topic){
    topic.addEventListener('input',()=>{
      $('chatStatus').textContent=''
      choose(true)
    })
    $('mentorRequest').onsubmit=event=>{
      event.preventDefault()
      choose(true)
      copyPrompt($('chatStatus'))
    }
  }
  choose(!q)
}
async function copyPrompt(status){
  const field=$('prompt'), text=field.value
  status.textContent=''
  if(!text&&$('mentorTopic')){
    $('chatStatus').textContent='Впиши название темы, например «Витрины данных».'
    $('mentorTopic').focus()
    return
  }
  try{
    await navigator.clipboard.writeText(text)
    if(field.value===text)status.textContent='Запрос скопирован. Вставь его в чат «КУРС» в Codex.'
  }catch{
    if(field.value!==text)return
    $('ask').open=true
    field.focus()
    field.select()
    $('copied').textContent='Скопируй выделенный текст вручную и вставь в чат «КУРС».'
  }
}
$('copy').onclick=()=>copyPrompt($('copied'))

const fold=(name,content)=>content?'<details class="help"><summary>'+escape(name)+'</summary>'+content+'</details>':''
const paragraph=s=>s?'<p>'+escape(s)+'</p>':''
function diagram(c,phase='lesson'){
  if(phase==='question')return ''
  const v=phase==='answer'&&c.today?.visual?c.today.visual:c.visual
  if(v?.kind==='pg-order-positions')return '<cluster-orders></cluster-orders>'+(v.walk?walkHTML(v):'')
  if(v?.walk)return walkHTML(v)
  if(!Array.isArray(v?.lanes))return ''
  return '<figure class="diagram"><figcaption>'+escape(v.caption)+'</figcaption>'+v.lanes.filter(l=>Array.isArray(l.steps)).map(l=>
    '<div class="lane"><b>'+escape(l.label)+'</b><div class="flow'+(l.parallel?' parallel':'')+'">'+
      l.steps.map(s=>'<div class="'+(['result','issue','action'].includes(s.kind)?s.kind+'Cell':'cell')+'"><small>'+
        escape(s.title)+'</small>'+escape(s.value)+'</div>').join('')+'</div></div>').join('')+'</figure>'
}
function theory(c){
  const tables=(c.tables||[]).filter(t=>Array.isArray(t.columns)&&Array.isArray(t.rows)&&t.rows.every(Array.isArray))
    .map(t=>paragraph(t.caption)+table([t.columns,...t.rows])).join('')
  const detail=(c.details||[]).map(d=>'<p><b>'+escape(d.title)+'</b> '+escape(d.text)+'</p>').join('')
  const sources=(c.sources||[]).filter(s=>/^https:\/\//i.test(s.url)).map(s=>'<p><a target="_blank" rel="noopener noreferrer" href="'+escape(s.url)+'">'+escape(s.title)+' ↗</a></p>').join('')
  return '<p class="context">'+escape(c.context)+'</p>'+diagram(c)+
    '<div class="note">'+c.summary.map(paragraph).join('')+'</div>'+
    fold('Посмотреть таблицы',tables)+fold('Ещё один раз по шагам',paragraph(c.example)+detail)+fold('Источники',sources)
}
function studyNotes(c){
  const note='<p><b>Чёрной</b> · '+escape(c.title)+'</p><p><b class="blue">Синей</b> · '+escape(c.summary[0]||c.takeaway)+'</p>'+
    paragraph(c.takeaway)+'<p><b class="green">Зелёной</b> · '+escape(c.question)+'</p>'+
    (c.visual?.caption?paragraph('Нарисуй схему «'+c.visual.caption+'» из разбора.'):'')
  const p=c.practice, interview=c.interview
  const practice=p?.answer?paragraph(p.setup)+fold('Пример и исходные данные',p.example?code(p.example):'')+
    '<h3>'+escape(p.question)+'</h3>'+fold('Подсказка',paragraph(p.hint))+
    fold('Сверить решение',code(p.answer)+paragraph(p.explanation)+diagram(p)):''
  return fold('Что записать в тетрадь',note)+
    fold('Как ответить на собеседовании',interview?'<p><b>'+escape(interview.question)+'</b></p>'+paragraph(interview.answer)+diagram(interview):'')+
    fold('Ещё задача по теме · '+(p?.dialect||'практика'),practice)
}

function showLesson(){
  const a=lesson(), c=a.card, quiz=hasQuiz(c)
  // Keep the saved question and answer order. Refresh only the worked example.
  const current=cards.get(c.id)
  const explanation=current?.question===c.question ? current : c
  const show=html=>$('stage').innerHTML='<p class="kicker">'+
    (a.review||guide.block?.kind==='drill'?'Повторение':'Тема справочника')+'</p><h2>'+escape(explanation.title)+'</h2>'+html
  if(a.step==='read'){
    show(theory(explanation)+primary('toQuestion','Проверить себя'))
    $('toQuestion').onclick=()=>{a.step='question';save();render(true)}
    return
  }
  if(quiz&&(a.writing||a.step==='question')){
    const w=a.writing??={hint:a.hint}
    show('<div data-written></div><button class="tip" id="reread">Вернуться к разбору</button>')
    $('reread').hidden=a.step==='result'
    $('reread').onclick=()=>{a.step='read';save();render(true)}
    mountWritten($('stage').querySelector('[data-written]'),c,w,{table,diagram,snapshot,save,round:state.sessions,graded:historyFor(state,c)?.attempt!==localDate(),
      hinted(){a.hint=true},score:()=>markText(a),allowSkip:true,skipLabel:'Оставить на повторение и идти дальше',
      grade(result){if(assess(state,localDate(),result.value??w.values.join('\n'),result.ok)){$('reread').hidden=true;statusPanel();showHistory()}},
      nextLabel:'Дальше по плану',next:()=>guide.lessonDone(),after:()=>studyNotes(explanation)})
    return
  }
  const question='<h3>'+escape(c.question)+'</h3>'
  if(a.step==='result'){
    const mark=quiz?(a.first?['Разберём ошибку · 0/10','Верно с подсказкой · 5/10','Самостоятельно · 10/10'][a.mark]:
      (a.mark?'Верно':'Разберём ошибку')+' · повтор без баллов'):'Самопроверка · без баллов'
    show(question+(quiz&&!a.mark?paragraph('Твой выбор — '+c.today.options[a.value]):'')+
      '<div class="feedback '+(a.mark?'good':'warm')+'"><b>'+mark+'</b>'+paragraph(c.answer)+'</div>'+
      diagram(explanation.today?.visual?explanation.today:explanation)+
      (a.first&&a.mark<2?'<p class="footline">Тема попадёт в очередь на повторение завтра.</p>':'')+
      fold('Вернуться к исходному примеру урока',theory(explanation))+studyNotes(explanation)+
      primary('backToDay',guide.block.kind==='drill'?'Дальше':'Дальше по плану'))
    $('backToDay').onclick=()=>guide.lessonDone()
    return
  }
  const repeat=historyFor(state,c)?.attempt===localDate()
  const hint=a.hint?'<div class="note" role="status"><b>Подсказка</b>'+escape(c.hint||c.takeaway)+'</div>':
    '<button id="clue" class="tip">Подсказка'+(quiz&&!repeat?' · до 5 баллов':'')+'</button>'
  const self=a.reveal?paragraph(a.draft)+
    '<div class="note"><b>Образец ответа</b>'+paragraph(c.answer)+'</div>'+
    primary('knew','Смысл совпал')+'<button class="tip" id="again">Нужно повторить</button>':
    '<label for="draft">Ответь вслух или напиши здесь. Самопроверка без баллов.</label>'+
    '<textarea id="draft" rows="3" maxlength="2000" placeholder="Мой ответ">'+escape(a.draft)+'</textarea>'+
    primary('reveal','Сверить с образцом')
  show(question+(quiz?choice({id:c.id,...c.today},null):self)+(!a.reveal?hint:'')+
    (!a.reveal?'<button class="tip" id="reread">Вернуться к разбору</button>':''))
  const change=()=>{save();render(true)}
  const grade=value=>{if(assess(state,localDate(),value))change()}
  if($('clue'))$('clue').onclick=()=>{a.hint=true;save();showLesson();$('stage').querySelector('.note').scrollIntoView({block:'nearest'})}
  if($('reread'))$('reread').onclick=()=>{a.step='read';change()}
  if(quiz){
    for(const b of $('stage').querySelectorAll('[data-answer]'))b.onclick=()=>grade(+b.dataset.answer)
  }else if(!a.reveal){
    $('draft').oninput=()=>{a.draft=$('draft').value;save()}
    $('reveal').onclick=()=>{a.reveal=true;change()}
  }else{
    $('knew').onclick=()=>grade(true)
    $('again').onclick=()=>grade(false)
  }
}

function render(goTop=false){
  guide.startDay()
  guide.bar()
  statusPanel()
  if(lesson())showLesson()
  else if(guide.block?.kind!=='quiz')guide.draw()
  else if(state.current.finished)showEnd()
  else showTask()
  showCatalog()
  preparePrompt()
  showHistory()
  guide.summary()
  guide.projects()
  practice.update()
  if(goTop){
    guide.closePanels()
    $('shortcuts').open=false
    $('topics').open=false
    $('ask').open=false
    $('desk').open=false
    $('history').open=false
    $('support').open=false
    window.scrollTo(0,0)
    $('stage').querySelector('h2').tabIndex=-1
    $('stage').querySelector('h2').focus({preventScroll:true})
  }
}

$('export').onclick=async()=>{
  try{
    let plan
    try{plan=readCalendar(localStorage,true)}catch{}
    const sealed=await packProgress(JSON.stringify(state))
    const deCalendar=plan?await packProgress(JSON.stringify({plan})):undefined
    const url=URL.createObjectURL(new Blob([JSON.stringify({deToday:sealed,deCalendar})],{type:'application/json'}))
    const a=document.createElement('a')
    a.download='DE-learn-'+localDate()+'.json'
    a.href=url;a.click()
    setTimeout(()=>URL.revokeObjectURL(url),10000)
    $('backupMsg').textContent='Файл зашифрован паролем страницы. Сохрани его на своём устройстве.'
  } catch { $('backupMsg').textContent='Не удалось сохранить файл.' }
}
$('import').onclick=()=>$('restore').click()
$('restore').onchange=async event=>{
  const file=event.target.files[0]
  if(!file)return
  event.target.value=''
  try{
    if(file.size>4000000)throw Error('size')
    const input=JSON.parse(await file.text())
    const incoming=(await open(input.deToday)).value
    validate(incoming)
    let plan
    if(Object.hasOwn(input,'deCalendar')){
      plan=(await open(input.deCalendar)).value.plan
      parseCalendar(plan)
    }
    if(!window.confirm((plan?'В файле есть режим календаря и длительность китайского по датам. Они заменят текущие настройки. ':'')+'В файле завершено занятий — '+incoming.sessions+'. Заменить прогресс? При включённой синхронизации изменение отправится на сервер.'))return
    await write
    if(plan){
      applyCalendar(localStorage,plan)
      dispatchEvent(new CustomEvent('de-saved',{detail:'calendar'}))
    }
    previous=localStorage.getItem(storage)
    state=incoming
    lastSnapshot=null
    blocked=false
    $('warning').hidden=true
    prepare(data,state,localDate())
    connect()
    save()
    render(true)
  }catch{
    $('backupMsg').textContent='Файл не подходит. Выбери сохранение этой страницы с тем же паролем.'
  }
}
