import {localDate,plus,bank,blank,prepare,record,tally,currentTask,graded,proceed,orderOf} from './engine.mjs?v=1'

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
function keyFor(salt) {
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},master,
    {name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function open(text) {
  const pack=bytes(text)
  const salt=pack.slice(0,16), key=await keyFor(salt)
  const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:pack.subarray(16,28)},key,pack.subarray(28))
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
      !s.log || !s.due || !Object.keys(s.due).every(id=>tasks.has(id)) ||
      !Object.values(s.log).every(v=>[v.solo,v.help,v.miss].every(Number.isSafeInteger) && Array.isArray(v.items)
        && v.items.every(x=>tasks.has(x.id)&&[0,1,2].includes(x.mark)))) throw Error('format')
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
    } catch {
      warn('Старое сохранение не открылось. Оно не перезаписано. Можно восстановить данные из своего файла.')
    }
  }
  if(!state){
    salt=crypto.getRandomValues(new Uint8Array(16))
    saveKey=await keyFor(salt)
    state=blank()
  }
  if(prepare(data,state,localDate()))save()
  else $('persistence').textContent='Сохранено в этом браузере'
}
$('gate').onsubmit=async event=>{
  event.preventDefault()
  const b=event.target.querySelector('button')
  b.disabled=true
  $('gateMsg').textContent=''
  let phase='network'
  try{
    const res=await fetch('lessons.dat?v=1',{cache:'no-cache'})
    if(!res.ok)throw Error('download')
    const content=(await res.text()).trim()
    if(!globalThis.crypto?.subtle)throw Error('https')
    phase='key'
    master=await crypto.subtle.importKey('raw',encoder.encode($('secret').value),'PBKDF2',false,['deriveKey'])
    data=(await open(content)).value
    $('secret').value=''
    phase='start'
    tasks=bank(data)
    await initProgress()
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
$('lock').onclick=async()=>{await write;location.reload()}
window.addEventListener('storage',e=>{
  if(ready && (e.key===storage||e.key===null) && e.newValue!==previous)warn('В другой вкладке есть изменения. Открой занятие заново, чтобы их увидеть.')
})
function checkDate(){
  if(!ready || $('date').dateTime===localDate())return
  if(prepare(data,state,localDate()))save()
  render()
}
window.addEventListener('focus',checkDate)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkDate()})

function table(rows){
  return '<div class="tablebox"><table><thead><tr>'+rows[0].map(s=>'<th scope="col">'+escape(s)+'</th>').join('')+
    '</tr></thead><tbody>'+rows.slice(1).map(r=>'<tr>'+r.map(v=>'<td>'+escape(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
}
function statusPanel(){
  const today=localDate(), now=new Date(), stats=tally(state.log,today)
  const current=state.current, done=current.answers.length
  $('date').dateTime=today
  $('date').textContent=now.toLocaleDateString('ru',{weekday:'short',day:'numeric',month:'long'})
  $('progress').textContent='Выполнено '+done+' из '+current.ids.length
  $('grade').textContent=stats.total?'За день · '+fmt(stats.score)+' / 10':'Оценка · — / 10'
  $('track').setAttribute('aria-valuenow',done)
  $('track').innerHTML=current.ids.map((_,i)=>'<span class="'+(i<done?'done':i===done?'now':'')+'"></span>').join('')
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
    '<p>Пройдено тем — '+Math.min(state.sessions,data.lessons.length)+' из '+data.lessons.length+'. Дней с ответами — '+Object.keys(state.log).length+'.</p>'+
    (s.total?'<p>Сегодня самостоятельно — '+s.solo+', с подсказкой — '+s.help+', с ошибкой — '+s.miss+'.</p>'+
    table([['Задание','Баллы'],...list.map(row=>[tasks.get(row.id).title,row.mark*5])]):'<p>Здесь будут результаты первых ответов за сегодня.</p>')+
    '<p class="footline">Баллы за ответ — 10 самостоятельно, 5 с подсказкой, 0 при ошибке. Оценка за день — среднее по ответам.</p>'
}
function support(q) {
  if(!q.interview && !q.notes)return ''
  const t=q.interview
  return '<details class="help"><summary>'+(q.notes?'В тетрадь и на собеседование':'Как ответить на собеседовании')+'</summary>'+
    (q.notes?'<p><b>Чёрной</b> · '+escape(q.title)+'</p><p><b style="color:#184c9d">Синей</b> · '+escape(q.notes)+'</p><p><b style="color:#09614d">Зелёной</b> · '+escape(q.question)+'</p><p>Перерисуй таблицу из примера. Подчеркни значение, которое помогло ответить.</p>':'')+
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
    ['Вернёмся к этому вопросу','Верно с подсказкой · 5/10','Самостоятельно · 10/10'][a.mark]+'</b>'+answer+
    '<p>'+escape(q.explain)+'</p></div>'+primary('next',end?'Посмотреть итог':'Дальше')+support(q)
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
  const ui=q.parts?arrange(q,a):q.options?choice(q,a):numeric(q,a)
  $('stage').innerHTML='<p class="kicker">Шаг '+(run.pos+1)+' из '+run.ids.length+' · '+type+'</p>'+
    '<h2>'+escape(q.title)+'</h2><p class="context">'+escape(q.context)+'</p>'+
    (q.visual?table(q.visual):'')+(q.code?code(q.code):'')+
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
      revisit.map(id=>{const q=tasks.get(id); return '<p><b>'+escape(q.title)+'</b></p><p>'+escape(q.explain)+'</p>'}).join('')+'</details>':'')+
    '<p>Следующая тема — «'+escape(next.title)+'». Завтра при входе откроется новое занятие.</p>'+
    (state.pc<data.pc.length?'<h3>Если остались силы</h3>'+primary('deskLink','Перейти к практике на ПК'):'')+
    '<button class="tip" id="extra">Ещё одно занятие сегодня</button>'
  if($('deskLink'))$('deskLink').onclick=()=>{
    $('desk').open=true
    $('desk').scrollIntoView({block:'start'})
  }
  $('extra').onclick=()=>{
    state.current=null;prepare(data,state,localDate());save();render(true)
  }
}
function render(goTop=false){
  statusPanel()
  if(state.current.finished)showEnd()
  else showTask()
  showHistory()
  showPC()
  if(goTop){
    $('desk').open=false
    $('history').open=false
    $('support').open=false
    window.scrollTo(0,0)
    $('stage').querySelector('h2').tabIndex=-1
    $('stage').querySelector('h2').focus({preventScroll:true})
  }
}

function showPC(){
  const pc=data.pc[state.pc]
  $('desk').querySelector('summary').textContent='Практика на ПК · '+state.pc+' из '+data.pc.length
  $('pcTask').innerHTML=(pc?
    '<div class="kicker">Отдельно от оценки · шаг '+(state.pc+1)+'</div><h3>'+escape(pc.title)+'</h3>'+
    '<p>'+escape(pc.task)+'</p>'+(pc.command?code(pc.command):'')+
    '<div class="note"><b>Что проверить</b>'+escape(pc.check)+'</div>'+
    '<a href="'+escape(pc.link)+'" target="_blank" rel="noopener noreferrer">Открыть этот шаг в SQLka ↗</a>'+
    '<p class="footline">Задание выполняется в учебной папке на компьютере. Здесь ты сам отмечаешь результат. Это не меняет отметки в SQLka.</p>'+
    '<button id="pcDone" class="primary">Проверил, готово</button>':
    '<p>Все шаги на ПК отмечены. Сохрани свой код и инструкцию по запуску.</p>')+
    (state.pc?'<button id="goBack" class="quiet">↶ Вернуться на предыдущий шаг</button>':'')
  const move=change=>{
    state.pc+=change;save();showPC()
    if(state.current.finished)showEnd()
    $('desk').scrollIntoView({block:'start'})
  }
  if($('pcDone'))$('pcDone').onclick=()=>move(1)
  if($('goBack'))$('goBack').onclick=()=>move(-1)
}

$('export').onclick=async()=>{
  try{
    const sealed=await packProgress(JSON.stringify(state))
    const url=URL.createObjectURL(new Blob([JSON.stringify({deToday:sealed})],{type:'application/json'}))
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
    if(!window.confirm('В файле завершено занятий — '+incoming.sessions+'. Заменить текущий прогресс в этом браузере?'))return
    await write
    previous=localStorage.getItem(storage)
    state=incoming
    blocked=false
    $('warning').hidden=true
    prepare(data,state,localDate())
    save()
    render(true)
  }catch{
    $('backupMsg').textContent='Файл не подходит. Выбери сохранение этой страницы с тем же паролем.'
  }
}
