import {plus} from './engine.mjs?v=3'

// Only a reviewed summary is imported. The original chat never enters progress.
const labels=new Map([
  ['тема','subject'],['оценка','score'],['фокус','focus'],['вопрос','question'],
  ['пример','example'],['упустил','miss'],['ответ','answer'],['схема','scheme'],['источник','source']
])
const limits={subject:80,focus:600,question:500,example:700,miss:600,answer:1200,scheme:400,source:400}
const intervals=[3,7,14,30]
const text=(v,max)=>typeof v==='string' && !!v.trim() && v.length<=max
const validLink=s=>{try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password}catch{return false}}
const validItem=c=>c && ['subject','question','example','miss','answer'].every(k=>text(c[k],limits[k])) &&
  (c.scheme==null||text(c.scheme,limits.scheme)) && (c.source==null||text(c.source,limits.source)&&validLink(c.source))
const norm=s=>s.trim().toLowerCase().replace(/\s+/g,' ').replace(/[?.!]+$/,'')
const key=c=>JSON.stringify([norm(c.subject),norm(c.question),norm(c.example)])
export function validReviews(cards){
  return cards==null||Array.isArray(cards)&&cards.every(c=>validItem(c)&&typeof c.due==='string'&&
    /^\d{4}-\d{2}-\d{2}$/.test(c.due)&&Number.isInteger(c.level)&&c.level>=0&&c.level<=intervals.length)
}
export function scoreText(raw){
  const s=raw.trim().replace(/\s*\/\s*10$/,'').replace(',','.')
  if(!/^\d{1,2}(\.\d{1,2})?$/.test(s)||Number(s)>10)throw Error('Укажи оценку от 0 до 10, например 7,5.')
  return String(Number(s)).replace('.',',')
}
export function parseMock(raw){
  if(!raw.trim())return null
  if(raw.length>50000)throw Error('Разбор слишком длинный. Оставь до 20 вопросов.')
  const info={},items=[]
  let cur=info
  for(const row of raw.split(/\r?\n/)){
    const line=row.trim()
    if(!line||/^\x60{3}(?:txt|text)?$/i.test(line))continue
    const m=/^([а-яё]+)\s*(?:·|:|—)\s*(.+)$/i.exec(line)
    const k=m&&labels.get(m[1].toLowerCase())
    if(!k)throw Error('Здесь нужен готовый разбор. Пришли переписку бота в чат DE-learn и вставь ответ из чата.')
    if(k==='question'){cur={};items.push(cur)}
    if((cur===info)!==['subject','score','focus'].includes(k))throw Error('Сначала укажи тему и фокус. Каждую карточку начни со строки «Вопрос».')
    if(Object.hasOwn(cur,k))throw Error('В разборе повторяется поле «'+m[1]+'».')
    const value=m[2].trim()
    if(k!=='score'&&!text(value,limits[k]))throw Error('Проверь длину поля «'+m[1]+'».')
    cur[k]=k==='score'?scoreText(value):value
  }
  if(!info.subject||!info.focus||!items.length||items.length>20)throw Error('Нужны тема, фокус и от 1 до 20 вопросов.')
  const cards=new Map()
  for(const [i,c] of items.entries()){
    c.subject=info.subject
    if(c.source&&!validLink(c.source))throw Error('Проверь ссылку у вопроса № '+(i+1)+'. Нужна ссылка HTTPS.')
    if(!validItem(c))throw Error('Вопрос № '+(i+1)+' должен содержать пример, строку «Упустил» и ответ.')
    cards.set(key(c),c)
  }
  return {...info,cards:[...cards.values()]}
}
export function additions(ws,pack){
  const seen=new Set((ws.mockReviews||[]).map(key))
  return pack.cards.filter(c=>!seen.has(key(c)))
}
export function addReviews(ws,pack,date){
  const fresh=additions(ws,pack)
  ws.mockReviews??=[]
  for(const c of fresh)ws.mockReviews.push({...c,due:date,level:0})
  return fresh.length
}
export function reviewOrder(ws){
  return [...ws.mockReviews||[]].sort((a,b)=>a.due.localeCompare(b.due))
}
export function rateReview(card,date,known){
  if(card.due>date)return false
  const days=known?intervals[Math.min(card.level,intervals.length-1)]:1
  card.level=known?Math.min(card.level+1,intervals.length):0
  card.due=plus(date,days)
  return true
}

const dateLabel=s=>new Date(s+'T12:00:00').toLocaleDateString('ru',{day:'numeric',month:'long'})
const numberText=n=>n+' '+(n===1?'карточка':n>=2&&n<=4?'карточки':'карточек')
export function mockForm(score,note,e){
  return '<div class="mockEntry"><h3>После раунда</h3>'+
    '<p>Пришли диалог с ботом в чат DE-learn. Вставь сюда готовый разбор из чата или открой его файлом.</p>'+
    '<label for="mockPack">Разбор из чата</label>'+
    '<textarea id="mockPack" rows="3" spellcheck="false" placeholder="Тема · …&#10;Оценка · …&#10;Фокус · …" aria-describedby="mockPreview"></textarea>'+
    '<input type="file" hidden id="mockFile" accept=".txt,text/plain"><div class="flex">'+
    '<button type="button" id="openMockFile">Открыть файл .txt</button><button type="button" class="quiet" id="clearMock" hidden>Очистить</button></div>'+
    '<div role="status" id="mockPreview"></div>'+
    '<label for="mockScore">Оценка из 10, если есть</label><input id="mockScore" placeholder="Например, 7,5" inputmode="decimal" maxlength="5" value="'+e(score)+'">'+
    '<label for="hard">Что повторить</label><textarea rows="3" maxlength="1100" id="hard" placeholder="Можно записать один вопрос вручную">'+e(note)+'</textarea>'+
    '<p class="footline">Без разбора можно сохранить только оценку и заметку. Личные карточки хранятся вместе с прогрессом.</p></div>'+
    '<button class="primary" id="mockDone">Закончить тренировку →</button>'
}

// Keep the original score and note when cancelling the preview or correcting a file.
export function bindMockForm(root,ws,day,group,date,save,finish,e){
  const el=id=>root.querySelector('#'+id)
  const input=el('mockPack'),score=el('mockScore'),note=el('hard'),preview=el('mockPreview')
  const done=el('mockDone'),file=el('mockFile'),clear=el('clearMock'),open=el('openMockFile')
  let pack=null,invalid=false
  const restore=()=>{
    score.value=day.inputs[group]??''
    note.value=day.inputs[group+':hard']??''
    score.setCustomValidity('')
  }
  function showProblem(msg){
    invalid=true
    preview.className='feedback warm'
    preview.textContent=msg
    clear.hidden=false
    done.disabled=true
  }
  function read(){
    restore()
    preview.replaceChildren()
    preview.className=''
    done.textContent='Закончить тренировку →'
    pack=null
    invalid=done.disabled=false
    clear.hidden=!input.value
    try{pack=parseMock(input.value)}catch(err){showProblem(err.message);return}
    if(!pack)return
    const fresh=additions(ws,pack).length
    const old=pack.cards.length-fresh
    const summary=e(pack.subject)+' · '+numberText(pack.cards.length)
    preview.className='note'
    preview.innerHTML='<b>'+summary+'</b>Новых — '+fresh+(old?'. Уже на повторении — '+old:'')+
      '<details><summary>Посмотреть вопросы</summary><ol>'+pack.cards.map(c=>'<li>'+e(c.question)+'</li>').join('')+'</ol></details>'
    if(pack.score!==undefined&&!score.value)score.value=pack.score
    else if(pack.score!==undefined&&Number(score.value.replace(',','.'))!==Number(pack.score.replace(',','.'))){
      preview.insertAdjacentHTML('beforeend','<p>В разборе оценка '+e(pack.score)+'. Сохранится число из поля ниже.</p>')
    }
    if(!note.value)note.value=pack.focus
    else if(note.value!==pack.focus)preview.insertAdjacentHTML('beforeend','<p>Фокус из разбора · '+e(pack.focus)+'</p>')
    done.textContent=fresh?'Добавить на повторение и закончить →':'Сохранить без дублей →'
  }
  input.oninput=read
  open.onclick=()=>file.click()
  clear.onclick=()=>{input.value='';read();input.focus()}
  file.onchange=async()=>{
    const selected=file.files?.[0]
    if(!selected)return
    file.value=''
    open.disabled=input.disabled=done.disabled=clear.disabled=true
    try{
      if(selected.size>200000)throw Error()
      input.value=await selected.text()
      read()
      if(!input.value.trim())showProblem('Файл пуст. Выбери разбор из чата.')
    }catch{showProblem('Не удалось прочитать разбор. Выбери небольшой файл .txt или вставь текст.')}
    finally{open.disabled=input.disabled=clear.disabled=false}
  }
  for(const [field,name] of [[score,group],[note,group+':hard']]){
    field.oninput=()=>{
      field.setCustomValidity('')
      if(!pack){day.inputs[name]=field.value;save()}
    }
  }
  done.onclick=()=>{
    if(invalid||done.disabled)return
    let mark=''
    try{if(score.value.trim())mark=scoreText(score.value)}
    catch(err){score.setCustomValidity(err.message);score.reportValidity();return}
    day.inputs[group]=mark
    day.inputs[group+':hard']=note.value.trim()
    if(pack)addReviews(ws,pack,date)
    day.lastMock=group
    finish()
  }
}

// Works inside “Разбор ошибок” and in the collapsed shortcut on other days.
export function drawReviews(host,ws,date,save,e,expanded=false){
  const ordered=reviewOrder(ws)
  host.replaceChildren()
  host.hidden=!ordered.length
  if(!ordered.length)return
  const due=ordered.filter(c=>c.due<=date)
  const current=due[0]
  const label=current?'Мои вопросы с мока · на сегодня '+due.length:
    'Мои вопросы с мока · следующий повтор '+dateLabel(ordered[0].due)
  const body=current?
    '<p class="kicker">'+e(current.subject)+' · ответь вслух</p><p class="mockExample">'+e(current.example)+'</p>'+
    '<h3 tabindex="-1">'+e(current.question)+'</h3><button class="primary" type="button" data-reveal>Сверить ответ</button>'+
    '<div data-reply hidden><div class="feedback warm"><b>Что я упустил</b>'+e(current.miss)+'</div>'+
    (current.scheme?'<div class="mockScheme">'+current.scheme.split('→').map(s=>'<span>'+e(s.trim())+'</span>').join('<i aria-hidden="true">→</i>')+'</div>':'')+
    '<div class="feedback good"><b>Как ответить на собеседовании</b>'+e(current.answer)+
    (current.source?'<p><a href="'+e(current.source)+'" target="_blank" rel="noopener noreferrer">Источник ↗</a></p>':'')+'</div>'+
    '<div class="mockGrades"><button data-grade="again">Повторить завтра</button>'+
    '<button class="primary" data-grade="ok">Ответил сам · через '+['3 дня','7 дней','14 дней','30 дней'][Math.min(current.level,3)]+'</button></div></div>':
    '<p tabindex="-1">На сегодня всё. Ближайший вопрос — '+e(ordered[0].question)+'</p>'
  host.innerHTML='<details class="mockRepeats"'+(expanded?' open':'')+'><summary>'+e(label)+'</summary>'+
    '<div class="mockBody">'+body+'<details class="help"><summary>Расписание · '+ordered.length+'</summary><ol>'+
    ordered.map(c=>'<li><b>'+(c.due<=date?'Сегодня':e(dateLabel(c.due)))+'</b> · '+e(c.question)+'</li>').join('')+
    '</ol></details></div></details>'
  const reveal=host.querySelector('[data-reveal]')
  if(!reveal)return
  reveal.onclick=()=>{
    reveal.hidden=true
    const answer=host.querySelector('[data-reply]')
    answer.hidden=false
    answer.tabIndex=-1
    answer.focus({preventScroll:true})
    answer.scrollIntoView({block:'nearest'})
  }
  for(const b of host.querySelectorAll('[data-grade]'))b.onclick=()=>{
    if(!reveal.hidden||!rateReview(current,date,b.dataset.grade==='ok'))return
    save()
    drawReviews(host,ws,date,save,e,true)
    host.querySelector('[tabindex="-1"]')?.focus({preventScroll:true})
    host.scrollIntoView({block:'nearest'})
  }
}
