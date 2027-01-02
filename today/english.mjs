import {plus} from './engine.mjs?v=3'
import {expressions} from './expressions.mjs?v=1'
import {episodesFor} from './shows.mjs?v=1'
import {bindSpeech,drillBox,writingBox,validSpeech,nextExcerpt} from './speech.mjs?v=1'
const byId=id=>document.getElementById(id)
export const ratingText=['Пока не понял','Понял с текстом','После повтора','С первого раза']
const edition=3
const ranges=[[1,30,'B2 · смысл и детали'],[31,60,'C1 · как связаны мысли'],[61,90,'C2 · подтекст и оттенки']]
const intervals=[1,3,7,14]
const finishedBefore=(ws,date)=>Object.keys(ws.days).filter(k=>k<date&&ws.days[k].english?.finished).sort()
// After lesson 90 keep practising the advanced block. Older records use their own numbering.
export const unitFor=(units,s)=>units[s.edition===edition&&s.index>=90?60+s.index%30:s.index%units.length]
export const savedTitle=(pack,s)=>s.edition===edition?unitFor(pack.units,s).title:
  s.edition===2?unitFor(pack.previousUnits??pack.units,s).title:pack.legacyTitles[s.index%pack.legacyTitles.length]
export function englishSession(ws,date){
  const past=finishedBefore(ws,date)
  const previous=ws.days[past.at(-1)]?.english
  const row=ws.days[date],old=row.english
  if(!old||old.edition!==edition&&!old.finished){
    if(old)row.previousEnglish=old
    row.english={edition,index:past.filter(k=>ws.days[k].english.edition===edition).length,
      episode:past.filter(k=>ws.days[k].english.watched).length,minutes:old?.minutes,mode:old?.mode}
  }
  return {session:row.english,previous}
}

// One prompt per lesson even if several intervals fell inside a break.
// Record reviews with the finished day, so opening or skipping it doesn't consume them.
export function dueEnglish(ws,date){
  const past=finishedBefore(ws,date),last=new Map()
  for(const d of past){
    for(const origin of ws.days[d].english.reviewed||[])last.set(origin,d)
  }
  const due=[]
  for(const d of past){
    const s=ws.days[d].english
    if(s.edition!==edition&&!s.phrase?.trim()&&!s.bookmark)continue
    const gap=intervals.findLast(n=>plus(d,n)<=date)
    if(!gap)continue
    const when=plus(d,gap)
    if((last.get(d)||'')<when)due.push({d,s,when})
  }
  return due.sort((a,b)=>a.when.localeCompare(b.when)||b.d.localeCompare(a.d)).slice(0,4)
}

export function englishSteps(minutes,review){
  const steps=[]
  function add(id,min){steps.push({id,min})}
  const full=minutes>=45
  const reviewTime=review?(Number(review)>2?2:1):0
  if(review)add('review',reviewTime)
  add('listen',review?2:3)
  add('check',reviewTime===2?1:2)
  add('repeat',2)
  add('say',full?3:2)
  if(full){
    add('watch',20)
    add('replay',10)
    if(minutes>45)add('discuss',minutes-45)
  }else if(minutes>10)add('practice',minutes-10)
  add('note',full?5:1)
  if(minutes<10)for(const step of steps)step.min=null
  return steps
}

export function validEnglish(x){
  return x==null||Number.isSafeInteger(x.index)&&x.index>=0&&validSpeech(x)&&
    (x.showId==null||Number.isSafeInteger(x.showId)&&x.showId>=-1)&&
    (x.sceneWork==null||typeof x.sceneWork==='object'&&!Array.isArray(x.sceneWork)&&validSpeech(x.sceneWork))&&
    (x.episode==null||Number.isSafeInteger(x.episode)&&x.episode>=0)&&
    (x.watched==null||typeof x.watched==='boolean')&&
    (x.rating==null||Number.isInteger(x.rating)&&!!ratingText[x.rating])&&
    (x.reviewed==null||Array.isArray(x.reviewed)&&x.reviewed.length<=4&&x.reviewed.every(d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)))&&
    (x.mode==null||typeof x.mode==='string')&&
    [undefined,10,45].includes(x.minutes)&&(x.finished==null||typeof x.finished==='boolean')&&
    ['step','phrase','bookmark'].every(k=>x[k]==null||typeof x[k]==='string')
}

const clock=t=>[Math.floor(t/3600),Math.floor(t/60)%60,t%60].slice(t>=3600?0:1).map(n=>String(n).padStart(2,'0')).join(':')
const excerpt=u=>clock(u.start)+'–'+clock(u.end)

export function drawEnglish({pack,ws,date,day,block,personal,save,finish,refresh,escape:e,link}){
  const stage=byId('stage')
  const {session:s,previous}=englishSession(ws,date)
  const {units}=pack,episodes=episodesFor(pack.episodes)
  const p=t=>'<p>'+e(t)+'</p>'
  const highlight=t=>'<div class="note">'+p(t)+'</div>'
  const details=(label,body)=>'<details class="help"><summary>'+e(label)+'</summary>'+body+'</details>'
  if(s.edition!==edition){
    stage.innerHTML='<h2>Сегодня уже занимались</h2>'+p(savedTitle(pack,s))+
      p('Следующий урок начнётся с B2. Если хочешь начать сейчас, сегодняшняя запись останется в истории.')+
      '<button class="primary" id="engStart">Начать B2 сегодня →</button><button class="quiet" id="engDone">Дальше по плану</button>'
    byId('engStart').onclick=()=>{
      day.previousEnglish=s
      delete day.english
      day.timer=null
      englishSession(ws,date)
      save()
      refresh()
    }
    byId('engDone').onclick=()=>finish()
    return
  }
  const unit=unitFor(units,s)
  const number=units.indexOf(unit)+1
  const band=ranges.find(([a,b])=>number>=a&&number<=b)
  const showId=s.showId??(s.episode||0)%episodes.length
  const episode=episodes[showId]
  const selected=showId===-1?unit:episode
  const choice='<label for="engShow">Что смотреть дальше?</label><select id="engShow">'+
    '<option value="-1" '+(showId===-1?'selected':'')+'>Продолжить это интервью</option>'+
    episodes.map((ep,i)=>({ep,i})).sort((a,b)=>Number(!!b.ep.source)-Number(!!a.ep.source)).map(({ep,i})=>
      '<option value="'+i+'" '+(showId===i?'selected':'')+'>'+e(ep.name)+'</option>').join('')+'</select>'
  const due=dueEnglish(ws,date)
  const legacy=!previous&&ws.notes.english?.trim()
  const reviews=due.length||Number(!!legacy)
  const steps=englishSteps(block.min,reviews)
  const index=Math.max(0,steps.findIndex(x=>x.id===s.step))
  const {id,min}=steps[index]
  const video=item=>link(item.url,'YouTube · '+excerpt(item))
  const transcript=item=>link(item.transcript,'Текст с начала фрагмента · '+clock(item.start))
  const alternative=item=>link(item.track+'#t='+item.start+','+item.end,'Аудио выпуска · '+excerpt(item))+
    p('Если плеер начал с нуля, перемотай на '+clock(item.start)+'. В аудиоверсии время может отличаться. Ориентир — начало главы в расшифровке.')
  const material=item=>video(item)+transcript(item)+details('Аудио без YouTube',alternative(item))
  const instruction='Слушай с '+clock(unit.start)+' до '+clock(unit.end)+' без субтитров на скорости 1×. Останови запись сам.'
  const help=details('Если сложно или YouTube не открывается',
    p('Сначала возьми 15 секунд. Повтори этот кусок на обычной скорости, затем продолжи. Если слова сливаются, сверь одну реплику с текстом.')+
    alternative(unit)+transcript(unit))
  const cue='Lex Fridman Podcast · '+unit.guest
  const nextUnit=unitFor(units,{edition,index:s.index+1})
  const bookmark='<label for="engTime">Серия и время начала сцены (по желанию)</label>'+
    '<input id="engTime" maxlength="160" placeholder="Например, S01E02, 04:15" value="'+e(s.bookmark||'')+'">'
  let heading,body,next
  switch(id){
    case 'review':
      heading='Вспомни выражения'
      body=p('Скажи одну фразу по-английски по памяти. Открой ответ для сверки. Если забыл, повтори образец вслух.')+
        due.map(({d,s:old})=>{
          const item=old.edition===edition?unitFor(units,old):null
          return '<div class="engRecall"><b>'+e(d+' · '+savedTitle(pack,old))+'</b>'+
            p(old.phrase?.trim()?'Какие выражения ты записал в тот день?':item?.question||'Какую сцену ты выбрал?')+
            details('Сверить фразу',p(old.phrase?.trim()||item?.example||'Вспомни реплику из сцены.')+
              (old.bookmark?p('Сцена · '+old.bookmark):'')+(item?material(item):''))+'</div>'
        }).join('')+(legacy?details('Проверить прошлую запись',p(legacy)):'')
      next='К новому заданию'
      break
    case 'listen':
      heading=unit.title
      body=p(cue)+highlight(unit.question)+p(instruction)+video(unit)+
        p('Ответь вслух, можно по-русски. Затем проверь себя.')+help
      next='Сверить ответ'
      break
    case 'check':
      heading='Проверь, что ты услышал'
      body=p(unit.question)+highlight(unit.answer)+
        p('Открой текст главы. Найди слова, которые помогли бы ответить. Нажми на время слева от реплики и послушай ещё раз.')+
        transcript(unit)+details('Послушать ещё раз',video(unit)+alternative(unit))+
        '<h3>Как ты понял ответ на слух?</h3>'+p('Оцени попытку до открытия ответа. Оценка появится в истории.')+
        '<div class="engRating">'+ratingText.map((label,i)=>'<button type="button" data-rating="'+i+'" aria-pressed="'+(s.rating===i)+'">'+label+'</button>').join('')+'</div>'
      next='К повторению вслух'
      break
    case 'repeat':
      heading='Потренируйся на том же видео'
      body=p(s.rating<2?'Найди в тексте 3–5 слов, которые пропустил. Послушай их, закрой текст и повтори вслух.':
        'Послушай реплику с ответом. Поставь на паузу и повтори в том же ритме.')+material(unit)+drillBox
      next='Повторил вслух'
      break
    case 'say':
      heading='Теперь ответь сам'
      body=p(unit.question)+highlight(unit.challenge)+writingBox
      next=block.min>=45?'К просмотру':block.min>10?'К практике':'К заметке'
      break
    case 'practice':
      heading='Перескажи другими словами'
      body=p(unit.question)+p('Открой пример и запомни одно выражение. Закрой его и перескажи ответ с этим выражением. Сохрани факты из интервью.')+details('Пример',p(unit.example))
      next='К заметке'
      break
    case 'watch':
      heading='Посмотри на английском'
      body=choice+(episode?highlight(episode.scene)+p('Смотри до 20 минут с английской озвучкой и английскими субтитрами. Выбери разговор на 1–2 минуты. Если сцена недоступна, выбери другое видео выше.')+
        (episode.source?link(episode.source,'Описание сезона ↗'):''):
        p('Продолжи с '+clock(unit.end)+' и слушай до 20 минут. Выбери один вопрос и ответ для пересказа.')+link(unit.url.replace(/&t=\d+s$/,'&t='+unit.end+'s'),'Продолжить с '+clock(unit.end))+transcript(unit))+
        link(personal,'Мой материал для английского')+bookmark
      next='Выбрал фрагмент'
      break
    case 'replay':
      heading='Разбери выбранный диалог'
      body=p(selected?.name||unit.guest)+(s.bookmark?highlight(s.bookmark):'')+highlight(episode?.scene||'О чём спросил ведущий и что ответил гость?')+p('1. Послушай фрагмент без текста.')+
        p('2. Открой английские субтитры или текст. Найди одну пропущенную фразу и дважды скажи её вслух.')+
        p('3. Закрой текст. Ответь на вопрос в двух предложениях.')+writingBox+(episode?drillBox:'')
      next='Пересказал'
      break
    case 'discuss':
      heading='Обсуди услышанное'
      body=p('Запиши голосовое сообщение или проговори вслух, как бы ты поступил на месте героя. Назови одну причину.')+
        p('Прослушай себя, если сделал запись. Попробуй ещё раз без подсказки.')+
        details('Как начать',p('I would do it differently because… What would you do?'))
      next='К заметке'
      break
    case 'note':
      heading='Что повторить в следующий раз?'
      body=p('Запиши до трёх выражений, каждое с новой строки. Если оставить поле пустым, вернётся пример из интервью.')+
        '<label for="engPhrase">Твои фразы</label><textarea id="engPhrase" maxlength="800" rows="3" placeholder="Например, What surprised me was…">'+e(s.phrase||'')+'</textarea>'+
        details('Выражения из тренировки',(expressions[number-1]||[]).map(([en,ru])=>p(en+' — '+ru)).join(''))+
        (s.written?details('Твой ответ',p(s.written)):'')+
        (block.min>=45||s.bookmark?bookmark:'')+details('Пример из занятия',p(unit.example))+
        p('Повторение через 1, 3, 7 и 14 дней. Ближайшее — '+plus(date,1)+'.')+
        (s.rating!=null?p('На слух · '+ratingText[s.rating]):'')+
        p((number===units.length?'Дальше повторяем C2 · ':'Следующее занятие · '+nextUnit.level+' · ')+nextUnit.title)
      next='Завершить английский'
      break
  }
  const following=nextExcerpt(units,number-1)
  const shortcuts=(id==='note'||id==='say')?
    '<div class="speechTools">'+(following!=null?'<button type="button" id="engStay" data-clip="'+following+'">Ещё фрагмент этого интервью · '+e(clock(units[following].start))+'</button>':'')+
    '<button type="button" id="engMore" data-unit="'+(number-1)+'">Ещё задания по этим фразам через Codex</button></div>':''
  const full=block.min>=45
  const progress='Английский · шаг '+(index+1)+' из '+steps.length
  const month=Object.entries(ws.days).filter(([d,row])=>d<date&&row.english?.edition===edition&&row.english.finished&&row.english.rating!=null).sort(([a],[b])=>a.localeCompare(b)).slice(-7).map(([,row])=>row.english.rating)
  const report=month.length?p('Последние оценки · '+month.length+'. С первого раза — '+month.filter(x=>x===3).length+', после повтора — '+month.filter(x=>x===2).length+', с текстом — '+month.filter(x=>x===1).length+', пока не понял — '+month.filter(x=>x===0).length+'.'):''
  stage.innerHTML='<p class="kicker">'+e(progress)+'</p><h2 tabindex="-1">'+e(heading)+'</h2>'+
    '<p class="footline">'+(min?min+' мин · ':'')+'Занятие '+number+' из '+units.length+(s.index>=units.length?' · повторение':'')+' · '+e(band[2])+'</p>'+
    body+'<button class="primary" id="engNext">'+e(next)+' →</button>'+
    shortcuts+'<div class="engControls">'+(index?'<button class="quiet" id="engBack">← Назад</button>':'')+
    '<button class="quiet" id="engLength">'+(full?'Сегодня только 10 минут':'Интервью или сериал · 45 мин')+'</button></div>'+
    details('Весь план и материалы','<ol>'+steps.map((x,i)=>'<li'+(i===index?' aria-current="step"':'')+'>'+
      (i<index?'✓ ':'')+({review:'Вспомнить фразы',listen:'Послушать без текста',check:'Сверить с текстом и оценить понимание',repeat:'Повторить и проверить три выражения',say:'Ответить своими словами и сверить',practice:'Использовать выражение из примера',watch:'Посмотреть серию или послушать разговор',replay:'Пересказать сцену',discuss:'Обсудить',note:'Сохранить фразы'})[x.id]+(x.min?' · '+x.min+' мин':'')+'</li>').join('')+'</ol>'+
      p(instruction)+material(unit)+link(personal,'Мой материал для английского')+link('https://avaricej.github.io/DE-learn/listen/','Открыть аудиотеку')+
      p('Выбор длительности меняет план только на сегодня и сбрасывает таймер этого блока. Пропущенные дни не сдвигают уроки.'))+
    details('B2 → C1 → C2 · 90 занятий',report+
      p('Пройдено в новой программе — '+Math.min(90,s.index+Number(!!s.finished))+' из 90. Каждые 30 занятий меняется задача. После 90-го повторяются занятия 61–90.')+
      p('Уровни — ориентиры для аудирования. Переход зависит от завершённых занятий. Оценки помогают следить за пониманием. Фразы вернутся через 1, 3, 7 и 14 дней, до четырёх за раз.')+
      '<div id="engCatalog"></div>')
  if(id==='say'||id==='repeat')bindSpeech(stage,{state:s,unit,phrases:expressions[number-1],e,save,ranch:number===1})
  if(id==='replay'){
    const sceneWork=s.sceneWork||{}
    bindSpeech(stage,{state:sceneWork,unit:episode||{title:unit.guest,question:'О чём спросил ведущий и что ответил гость?',level:unit.level},
      phrases:episode?.phrases,e,save:()=>{s.sceneWork=sceneWork;save()}})
  }
  if(byId('engShow'))byId('engShow').onchange=ev=>{
    const id=Number(ev.target.value)
    if(id===showId)return
    if(s.sceneWork||s.bookmark){
      s.sceneDrafts??={}
      s.sceneDrafts[showId]={work:s.sceneWork,bookmark:s.bookmark}
    }
    s.showId=id
    s.sceneWork=s.sceneDrafts?.[id]?.work
    s.bookmark=s.sceneDrafts?.[id]?.bookmark||''
    save()
    refresh()
  }
  const catalog=byId('engCatalog')
  catalog.parentElement.ontoggle=()=>{
    if(!catalog.parentElement.open||catalog.childElementCount)return
    catalog.innerHTML=ranges.map(([a,b,name])=>details(a+'–'+b+' · '+name,
      units.slice(a-1,b).map((x,i)=>details((a+i===number?'Сегодня · ':'')+(a+i)+'. '+x.title,
        p(x.guest+' · '+excerpt(x))+highlight(x.question)+material(x)+
        details('Ответ и практика',p(x.answer)+p(x.challenge)+p(x.example)))).join(''))).join('')
  }
  for(const btn of stage.querySelectorAll('[data-rating]'))btn.onclick=()=>{
    s.rating=Number(btn.dataset.rating)
    for(const item of stage.querySelectorAll('[data-rating]'))item.setAttribute('aria-pressed',item===btn)
    save()
  }
  for(const [field,key] of [['engPhrase','phrase'],['engTime','bookmark']]){
    const input=byId(field)
    if(input)input.oninput=()=>{s[key]=input.value;save()}
  }
  function move(step){
    s.step=step
    save()
    refresh()
    stage.querySelector('h2').focus({preventScroll:true})
    stage.scrollIntoView({block:'start'})
  }
  byId('engNext').onclick=()=>{
    if(id==='note'){finish();return}
    if(id==='review')s.reviewed=due.map(x=>x.d)
    if(id==='watch')s.watched=!!episode
    move(steps[index+1].id)
  }
  if(index)byId('engBack').onclick=()=>move(steps[index-1].id)
  byId('engLength').onclick=()=>{
    s.mode=ws.mode
    s.minutes=full?10:45
    day.timer=null
    const enabled=englishSteps(s.minutes,reviews)
    move(!full&&['note','practice'].includes(id)?'watch':enabled.some(x=>x.id===id)?id:'note')
  }
}
