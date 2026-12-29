const resource='https://learnenglish.britishcouncil.org/free-resources/'
const byId=id=>document.getElementById(id)

// Advance on completion, not on a new calendar date. There is no catch-up queue.
export function englishSession(ws,date){
  const past=Object.keys(ws.days).filter(k=>k<date&&ws.days[k].english?.finished).sort()
  const previous=ws.days[past.at(-1)]?.english
  const session=ws.days[date].english??={index:past.length,episode:past.filter(k=>ws.days[k].english.watched).length}
  return {session,previous}
}

export function englishSteps(minutes,review){
  const steps=[]
  function add(id,min){steps.push({id,min})}
  const full=minutes>=45
  const reviewTime=review?1:0
  if(review)add('review',1)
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
    (x.mode==null||typeof x.mode==='string')&&
    [undefined,10,45].includes(x.minutes)&&(x.finished==null||typeof x.finished==='boolean')&&
    ['step','phrase','bookmark'].every(k=>x[k]==null||typeof x[k]==='string')
}

export function drawEnglish({pack,ws,date,day,block,personal,save,finish,refresh,escape:e,link}){
  const stage=byId('stage')
  const {session:s,previous}=englishSession(ws,date)
  const {units,episodes}=pack
  const unit=units[s.index%units.length]
  const episode=episodes[(s.episode||0)%episodes.length]
  const video=unit.path.startsWith('speaking/')
  const level=unit.path.split('/')[1].toUpperCase()
  const previousPhrase=previous?.phrase?.trim()||(!previous&&ws.notes.english?.trim())
  const steps=englishSteps(block.min,previousPhrase||previous?.bookmark)
  const index=Math.max(0,steps.findIndex(x=>x.id===s.step))
  const {id,min}=steps[index]
  const p=t=>'<p>'+e(t)+'</p>'
  const highlight=t=>'<div class="note">'+p(t)+'</div>'
  const details=(label,body)=>'<details class="help"><summary>'+e(label)+'</summary>'+body+'</details>'
  const open=(item=unit)=>link(resource+item.path,'Открыть '+(item.path.startsWith('speaking/')?'видео':'аудио')+' · British Council')
  const help=details('Мне сложно',p('Возьми 10–15 секунд. Открой Transcript под плеером и прочитай одну реплику. Послушай её с текстом, закрой текст и повтори вслух. Этого достаточно.')+
    p('Если плеер не открылся, прочитай пример ниже, закрой его и замени одну деталь своей.')+p(unit.example))
  const bookmark='<label for="engTime">Серия и время начала сцены (по желанию)</label>'+
    '<input id="engTime" maxlength="160" placeholder="Например, S01E02, 04:15" value="'+e(s.bookmark||'')+'">'
  const videos=units.filter(u=>u!==unit&&u.path.startsWith('speaking/'))
  const bonus=videos[(s.episode||0)%videos.length]
  let heading,body,next
  switch(id){
    case 'review':{
      const last=previous&&units[previous.index%units.length]
      heading='Начни с прошлого занятия'
      body=(last?p(last.title):'')+(previousPhrase?p('Скажи по памяти одну фразу с прошлого раза. Затем открой запись и замени в ней одну деталь.')+
        details('Проверить себя',p(previousPhrase)):'')+
        (previous?.bookmark?highlight('Прошлая сцена · '+previous.bookmark)+p('Если удобно, послушай 15 секунд без субтитров и назови одну реплику.'):'')
      next='К новому диалогу'
      break
    }
    case 'listen':
      heading=unit.title
      body=p(video?'После вступления посмотри разговор до того, как ведущая вернётся в кадр. Субтитры пока выключи.':
        'Нажми ▶ в плеере под заголовком урока. Слушай без текста до ответа на вопрос. Если упустил деталь, повтори этот момент один раз.')+
        highlight(unit.question)+open()+p('Вернись сюда и ответь вслух. Можно по-русски.')+help
      next='Сверить ответ'
      break
    case 'check':
      heading='Проверь, что ты услышал'
      body=p(unit.question)+highlight(unit.answer)+p('Вернись во вкладку с уроком. Открой Transcript (расшифровку) под плеером. Найди реплику с ответом и послушай её, следя за текстом.')+open()
      next='Нашёл реплику'
      break
    case 'repeat':
      heading='Повтори одну реплику'
      body=p('Прослушай эту реплику без текста. Поставь на паузу и повтори вслух. Включи ещё раз и проверь, что уловил все слова.')+open()+help
      next='Повторил вслух'
      break
    case 'say':
      heading='Теперь ответь сам'
      body=p(unit.challenge)+p('Скажи две короткие фразы на английском. Можно просто вслух или голосовым сообщением.')+
        details('Показать пример',p(unit.example))
      next=block.min>=45?'К просмотру':'Дальше'
      break
    case 'practice':
      heading='Измени одну деталь'
      body=p(unit.challenge)+p('Открой запись ещё раз. Останови её перед ответом и подставь свою реплику. Поменяй время, причину или пример. Ответь без текста.')+open()
      next='К заметке'
      break
    case 'watch':
      heading='Посмотри на английском'
      body=highlight(episode.name)+p(episode.scene)+p('Открой серию там, где обычно смотришь. Звук и субтитры — на английском. Смотри до 20 минут без пауз на перевод. Выбери один диалог на 1–2 минуты.')+
        details('Без сериала · бесплатный вариант',p('Посмотри разговор из урока «'+bonus.title+'». '+bonus.question+' Повтори реплики за ведущей и сделай задания под видео.')+open(bonus))+
        link(personal,'Мой материал для английского')+bookmark
      next='Выбрал фрагмент'
      break
    case 'replay':
      heading='Разбери выбранный диалог'
      body=(s.bookmark?highlight(s.bookmark):'')+p('1. Посмотри 1–2 минуты без текста. Что хотел герой?')+
        p('2. Включи английские субтитры или Transcript. Найди одну пропущенную фразу и дважды скажи её вслух.')+
        p('3. Снова выключи текст. Скажи двумя предложениями, чего хотел герой и что ему ответили.')+
        details('Мне сложно',p('Сократи отрывок до одной реплики. Начни с “He wanted…” или “She asked…”.'))
      next='Пересказал'
      break
    case 'discuss':
      heading='Поговори о том, что посмотрел'
      body=p('Запиши голосовое сообщение или проговори вслух, как бы ты поступил на месте героя. Назови одну причину.')+
        p('Прослушай себя, если сделал запись. Попробуй ещё раз без подсказки.')+
        details('Как начать',p('I would do it differently because… What would you do?'))
      next='К заметке'
      break
    case 'note':
      heading='Оставь фразу на следующий раз'
      body=p('Запиши 1–3 полезных выражения. Если сил мало, хватит одного. На следующем занятии попробуешь сказать его по памяти.')+
        '<label for="engPhrase">Что повторить</label><textarea id="engPhrase" maxlength="800" rows="2" placeholder="Например, Could we meet earlier?">'+e(s.phrase||'')+'</textarea>'+
        (block.min>=45||s.bookmark?bookmark:'')+details('Пример из сегодняшней практики',p(unit.example))
      next='Завершить английский'
      break
  }
  const full=block.min>=45
  const progress='Английский · '+level+' · шаг '+(index+1)+' из '+steps.length
  stage.innerHTML='<p class="kicker">'+e(progress)+'</p><h2 tabindex="-1">'+e(heading)+'</h2>'+
    '<p class="footline">'+(min?min+' мин · ':'')+'Занятие '+(s.index%units.length+1)+' из '+units.length+(s.index>=units.length?' · повторение':'')+'</p>'+
    body+'<button class="primary" id="engNext">'+e(next)+' →</button>'+
    '<div class="engControls">'+(index?'<button class="quiet" id="engBack">← Назад</button>':'')+
    '<button class="quiet" id="engLength">'+(full?'Сегодня только 10 минут':'С сериалом · 45 мин')+'</button></div>'+
    details('Весь план и материалы','<ol>'+steps.map((x,i)=>'<li'+(i===index?' aria-current="step"':'')+'>'+
      (i<index?'✓ ':'')+({review:'Вспомнить прошлую фразу',listen:'Послушать без текста',check:'Сверить с текстом',repeat:'Повторить вслух',say:'Ответить своими словами',practice:'Изменить ответ',watch:'Посмотреть серию или видео',replay:'Пересказать сцену',discuss:'Обсудить',note:'Записать выражение'})[x.id]+(x.min?' · '+x.min+' мин':'')+'</li>').join('')+'</ol>'+
      open()+link(personal,'Мой материал для английского')+link('https://avaricej.github.io/DE-learn/listen/','Открыть аудиотеку')+
      p('Выбор длительности меняет план только на сегодня и сбрасывает таймер этого блока. Пропущенные дни не сдвигают уроки.'))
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
    if(id==='watch')s.watched=true
    move(steps[index+1].id)
  }
  if(index)byId('engBack').onclick=()=>move(steps[index-1].id)
  byId('engLength').onclick=()=>{
    s.mode=ws.mode
    s.minutes=full?10:45
    day.timer=null
    const enabled=englishSteps(s.minutes,previousPhrase||previous?.bookmark)
    move(!full&&['note','practice'].includes(id)?'watch':enabled.some(x=>x.id===id)?id:'note')
  }
}
