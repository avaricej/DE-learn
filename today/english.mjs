import {plus} from './engine.mjs?v=3'
const byId=id=>document.getElementById(id)
export const ratingText=['Пока не понял','Понял с текстом','После повтора','С первого раза']
const ranges=[[1,14,'Первые диалоги'],[15,30,'Повседневные ситуации'],[31,45,'Общение на работе'],[46,60,'Английский для работы с данными'],[61,75,'Тренировка собеседования'],[76,90,'Живая речь и пересказ']]
const intervals=[1,3,7,14]
const finishedBefore=(ws,date)=>Object.keys(ws.days).filter(k=>k<date&&ws.days[k].english?.finished).sort()
export const unitFor=(units,s)=>units[s.index%units.length]
export const savedTitle=(pack,s)=>s.edition===2?unitFor(pack.units,s).title:pack.legacyTitles[s.index%pack.legacyTitles.length]
export function englishSession(ws,date){
  const past=finishedBefore(ws,date)
  const previous=ws.days[past.at(-1)]?.english
  const session=ws.days[date].english??={index:past.length,episode:past.filter(k=>ws.days[k].english.watched).length}
  if(session.edition!==2&&!session.finished){
    // The original provider became unavailable. Restart only the unfinished recording.
    if(session.step && session.step!=='note')session.step='listen'
    session.edition=2
  }
  return {session,previous}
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
    if(s.edition!==2&&!s.phrase?.trim()&&!s.bookmark)continue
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
  add('listen',3-reviewTime)
  add('check',2)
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
  return x==null||Number.isSafeInteger(x.index)&&x.index>=0&&
    (x.episode==null||Number.isSafeInteger(x.episode)&&x.episode>=0)&&
    (x.watched==null||typeof x.watched==='boolean')&&
    (x.rating==null||Number.isInteger(x.rating)&&!!ratingText[x.rating])&&
    (x.reviewed==null||Array.isArray(x.reviewed)&&x.reviewed.length<=4&&x.reviewed.every(d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)))&&
    (x.mode==null||typeof x.mode==='string')&&
    [undefined,10,45].includes(x.minutes)&&(x.finished==null||typeof x.finished==='boolean')&&
    ['step','phrase','bookmark'].every(k=>x[k]==null||typeof x[k]==='string')
}

const clock=t=>[Math.floor(t/3600),Math.floor(t/60)%60,t%60].slice(t>=3600?0:1).map(n=>String(n).padStart(2,'0')).join(':')
const excerpt=u=>u.start!=null?clock(u.start)+'–'+clock(u.end):'первые 30–45 секунд'
function bindPracticeVoice(unit){
  const btn=byId('engVoice')
  if(!btn)return
  const synth=window.speechSynthesis
  const tip=byId('voiceTip')
  const fail=()=>{tip.textContent='Нет английского голоса или озвучка недоступна. Открой текст ниже, прочитай его и закрой перед ответом.'}
  if(!synth||!window.SpeechSynthesisUtterance){btn.hidden=true;fail();return}
  btn.onclick=()=>{
    const voice=synth.getVoices().find(v=>v.localService&&/^en[-_]/i.test(v.lang))
    const speech=new SpeechSynthesisUtterance(unit.backup)
    speech.lang='en-US'
    if(voice){speech.voice=voice;speech.lang=voice.lang}
    speech.rate=0.88
    speech.onerror=fail
    speech.onend=()=>{tip.textContent='Теперь ответь на вопрос своими словами.'}
    if(!synth.speaking){tip.textContent='Если звука нет, открой текст ниже.';synth.speak(speech)}
  }
}

export function drawEnglish({pack,ws,date,day,block,personal,save,finish,refresh,escape:e,link}){
  const stage=byId('stage')
  const {session:s,previous}=englishSession(ws,date)
  const {units,episodes}=pack
  const unit=unitFor(units,s)
  const number=s.index%units.length+1
  const band=ranges.find(([a,b])=>number>=a&&number<=b)
  const episode=episodes[(s.episode||0)%episodes.length]
  const due=dueEnglish(ws,date)
  const legacy=!previous&&ws.notes.english?.trim()
  const reviews=due.length||Number(!!legacy)
  const steps=englishSteps(block.min,reviews)
  const index=Math.max(0,steps.findIndex(x=>x.id===s.step))
  const {id,min}=steps[index]
  const p=t=>'<p>'+e(t)+'</p>'
  const highlight=t=>'<div class="note">'+p(t)+'</div>'
  const details=(label,body)=>'<details class="help"><summary>'+e(label)+'</summary>'+body+'</details>'
  const material=(item=unit)=>item.transcript?
    link(item.track+'#t='+item.start+','+item.end,'Слушать CS50 · '+excerpt(item))+
    link(item.transcript,'Текст лекции на английском')+link(item.url,'Конспект CS50 · нужный раздел'):
    link(item.url,'Открыть разговор и текст · ELLLO')
  const instruction=unit.transcript?
    'Включи фрагмент '+excerpt(unit)+'. Если плеер открыл лекцию с начала, перемотай на '+clock(unit.start)+'. Остановись на '+clock(unit.end)+'.':
    'Открой ELLLO и запусти '+(unit.embedded?'видео или плеер разговора над текстом':'основную аудиозапись над текстом')+'. Начни с первых 30–45 секунд. Плееры отдельных слов в разделе Vocabulary пропусти.'
  const help=details('Мне сложно или запись не открывается',
    p('Возьми сначала одну реплику. Прослушай её, затем посмотри текст и повтори вслух.')+
    p('Запасной вариант — короткий пересказ для того же вопроса. Его прочитает устройство, если доступен английский голос.')+
    '<button id="engVoice" type="button" class="wide">Послушать упрощённую версию</button><p id="voiceTip" role="status"></p>'+
    details('Открыть текст короткой версии',p(unit.backup)))
  const bookmark='<label for="engTime">Серия и время начала сцены (по желанию)</label>'+
    '<input id="engTime" maxlength="160" placeholder="Например, S01E02, 04:15" value="'+e(s.bookmark||'')+'">'
  const bonus=units[75+(s.episode||0)%15]===unit?units[75+((s.episode||0)+1)%15]:units[75+(s.episode||0)%15]
  let heading,body,next
  switch(id){
    case 'review':
      heading='Вспомни по одной фразе'
      body=p('Прочитай ситуацию, скажи по-английски одну фразу и открой ответ для сверки. Если забыл, повтори образец вслух.')+
        due.map(({d,s:old})=>{
          const item=unitFor(units,old)
          return '<div class="engRecall"><b>'+e(d+' · '+savedTitle(pack,old))+'</b>'+
            p(old.edition===2?item.challenge:'Какую фразу ты записал в тот день?')+
            details('Сверить фразу',p(old.phrase?.trim()||(old.edition===2?item.example:'Вспомни реплику из сцены.'))+
              (old.bookmark?p('Сцена · '+old.bookmark):'')+(old.edition===2?material(item):''))+'</div>'
        }).join('')+(legacy?details('Проверить прошлую запись',p(legacy)):'')
      next='К новому заданию'
      break
    case 'listen':
      heading=unit.title
      body=p('Сначала прочитай вопрос. Слушай без текста и попробуй ответить вслух. Можно по-русски.')+
        highlight(unit.question)+p(instruction)+material()+help
      next='Сверить ответ'
      break
    case 'check':
      heading='Проверь, что ты услышал'
      body=p(unit.question)+highlight(unit.answer)+
        p(unit.transcript?'Открой текст лекции и найди «'+unit.keyword+'» поиском по странице. Сверь фразу с записью на '+clock(unit.start)+'.':
          'Открой текст разговора под плеером (Script или Transcript). Найди реплику с ответом в начале и послушай её ещё раз, следя за текстом.')+
        material()+details('Сверить короткую версию',p(unit.backup))+
        '<h3>Как ты понял ответ на слух?</h3>'+p('Отметь свой результат. Он сохранится в истории. На баллы за задания DE это не влияет.')+
        '<div class="engRating">'+ratingText.map((label,i)=>'<button type="button" data-rating="'+i+'" aria-pressed="'+(s.rating===i)+'">'+label+'</button>').join('')+'</div>'
      next='К повторению вслух'
      break
    case 'repeat':
      heading='Повтори одну реплику'
      body=p(s.rating<2?'Начни с текстом. Выбери 3–5 слов из ответа. Послушай их, затем закрой текст и скажи вслух.':
        'Вернись к реплике с ответом. Послушай её без текста, поставь на паузу и повтори вслух. Сравни с оригиналом.')+
        p('Нужный фрагмент · '+excerpt(unit))+material()+help
      next='Повторил вслух'
      break
    case 'say':
      heading=number>=61&&number<=75?'Ответь на собеседовании':'Теперь ответь сам'
      body=highlight(unit.challenge)+p('Скажи две короткие фразы по-английски. Подставь свои данные, даже если они отличаются от примера.')+
        details('Показать пример',p(unit.example))
      next=block.min>=45?'К просмотру':'Дальше'
      break
    case 'practice':
      heading='Измени одну деталь'
      body=p(unit.challenge)+p('Повтори свой ответ без текста. Измени одну деталь, например число, условие или причину, и произнеси новый вариант.')+details('Пример',p(unit.example))
      next='К заметке'
      break
    case 'watch':
      heading='Посмотри на английском'
      body=highlight(episode.name)+p(episode.scene)+p('Открой серию там, где обычно смотришь. Звук и субтитры — на английском. Смотри до 20 минут без пауз на перевод. Выбери один диалог на 1–2 минуты.')+
        details('Без сериала · бесплатный вариант',p('Послушай разговор «'+bonus.title+'». '+bonus.question+' Повтори реплики за участниками и выполни задания на странице.')+material(bonus)+details('Проверить',p(bonus.answer)))+
        link(personal,'Мой материал для английского')+bookmark
      next='Выбрал фрагмент'
      break
    case 'replay':
      heading='Разбери выбранный диалог'
      body=(s.bookmark?highlight(s.bookmark):'')+p('1. Послушай 1–2 минуты без текста. Чего хотел один из собеседников?')+
        p('2. Открой английские субтитры или текст. Найди одну пропущенную фразу и дважды скажи её вслух.')+
        p('3. Снова закрой текст. Скажи двумя предложениями, чего хотел собеседник и что ему ответили.')+
        details('Мне сложно',p('Сократи отрывок до одной реплики. Начни с “He wanted…” или “She asked…”.'))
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
      body=p('Запиши одну полезную фразу. Если оставить поле пустым, для повторения появится пример из урока.')+
        '<label for="engPhrase">Твоя фраза</label><textarea id="engPhrase" maxlength="800" rows="2" placeholder="Например, Which floor is it on?">'+e(s.phrase||'')+'</textarea>'+
        (block.min>=45||s.bookmark?bookmark:'')+details('Пример из занятия',p(unit.example))+
        p('Повторение через 1, 3, 7 и 14 дней. Ближайшее — '+plus(date,1)+'.')+
        (s.rating!=null?p('На слух · '+ratingText[s.rating]):'')+
        p((number===units.length?'Дальше начнётся повторение · ':'Следующее занятие · ')+units[number%units.length].title)
      next='Завершить английский'
      break
  }
  const full=block.min>=45
  const progress='Английский · шаг '+(index+1)+' из '+steps.length
  const month=Object.entries(ws.days).filter(([d,row])=>d<date&&row.english?.finished&&row.english.rating!=null).sort(([a],[b])=>a.localeCompare(b)).slice(-7).map(([,row])=>row.english.rating)
  const report=month.length?p('Последние оценки · '+month.length+'. С первого раза — '+month.filter(x=>x===3).length+', после повтора — '+month.filter(x=>x===2).length+', с текстом — '+month.filter(x=>x===1).length+', пока не понял — '+month.filter(x=>x===0).length+'.'):''
  stage.innerHTML='<p class="kicker">'+e(progress)+'</p><h2 tabindex="-1">'+e(heading)+'</h2>'+
    '<p class="footline">'+(min?min+' мин · ':'')+'Занятие '+number+' из '+units.length+(s.index>=units.length?' · повторение':'')+' · '+e(band[2])+'</p>'+
    body+'<button class="primary" id="engNext">'+e(next)+' →</button>'+
    '<div class="engControls">'+(index?'<button class="quiet" id="engBack">← Назад</button>':'')+
    '<button class="quiet" id="engLength">'+(full?'Сегодня только 10 минут':'С сериалом · 45 мин')+'</button></div>'+
    details('Весь план и материалы','<ol>'+steps.map((x,i)=>'<li'+(i===index?' aria-current="step"':'')+'>'+
      (i<index?'✓ ':'')+({review:'Вспомнить фразы',listen:'Послушать без текста',check:'Сверить с текстом и оценить понимание',repeat:'Повторить вслух',say:'Ответить своими словами',practice:'Изменить ответ',watch:'Посмотреть серию или послушать разговор',replay:'Пересказать сцену',discuss:'Обсудить',note:'Записать выражение'})[x.id]+(x.min?' · '+x.min+' мин':'')+'</li>').join('')+'</ol>'+
      p(instruction)+material()+link(personal,'Мой материал для английского')+link('https://avaricej.github.io/DE-learn/listen/','Открыть аудиотеку')+
      p('Выбор длительности меняет план только на сегодня и сбрасывает таймер этого блока. Пропущенные дни не сдвигают уроки.'))+
    details('Программа и прогресс · 90 занятий',report+
      p('Пройдено занятий — '+s.index+'. После 90-го начнётся новый круг. Для повторения фраз запланированы дни 1, 3, 7 и 14 после урока. За один раз вернёмся максимум к четырём фразам.')+
      '<div id="engCatalog"></div>')
  const catalog=byId('engCatalog')
  catalog.parentElement.ontoggle=()=>{
    if(!catalog.parentElement.open||catalog.childElementCount)return
    catalog.innerHTML=ranges.map(([a,b,name])=>details(a+'–'+b+' · '+name,
      units.slice(a-1,b).map((x,i)=>details((a+i===number?'Сегодня · ':'')+(a+i)+'. '+x.title,
        p('Послушай без текста · '+excerpt(x))+highlight(x.question)+material(x)+
        details('Ответ и практика',p(x.answer)+p(x.challenge)+p(x.example)))).join(''))).join('')
  }
  bindPracticeVoice(unit)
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
    if(id==='watch')s.watched=true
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
