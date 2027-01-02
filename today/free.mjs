import {mountWritten} from './write-ui.mjs?v=1'
import {describe,dockerList,dockerTask} from './written.mjs?v=1'
import {sqlTasks,sqlHTML,bindSQL} from './sql-ui.mjs?v=1'
import {bindSpeech,drillBox,writingBox,pastEnglish,historyPrompt,sameInterview,nextExcerpt,quizScore} from './speech.mjs?v=1'
import {episodesFor,generic} from './shows.mjs?v=1'
import {expressions} from './expressions.mjs?v=1'
import {workshop} from './workshop.mjs?v=2-cn1'
import {series,isScene} from './scene.mjs?v=2'
import {areas,freshPractice,draftKey,totals,duration,completePractice,suggest} from './practice.mjs?v=3-cn1'
import {coursePrompt,safeUrl,interviewRounds} from './day.mjs?v=speak1-cn1'
import {localDate,orderOf,isRight} from './engine.mjs?v=3'
import {hasQuiz} from './course.mjs?v=3'
import {chinesePractice,extraCard,extraPrompt,bindTyping,cnQuiz} from './mandarin.mjs?v=2'
import {englishSession,unitFor} from './english.mjs?v=4'
import {projectPlan,projectPosition,projectAddress,projectInstructions} from './projects.mjs?v=1'

const $=id=>document.getElementById(id)
const two=n=>String(n).padStart(2,'0')
const stamp=s=>(s>=3600?Math.floor(s/3600)+':':'')+two(Math.floor(s/60)%60)+':'+two(s%60)
const pCount=n=>n+' '+(n%100>=11&&n%100<=14?'занятий':n%10===1?'занятие':[2,3,4].includes(n%10)?'занятия':'занятий')
const descriptions={
  mentor:'Разобрать тему в «КУРС»',topic:'Карточки и самопроверка',sql:'Написать запрос',
  python:'Решить задачу',pc:'Продолжить пет-проект',mock:'Ответить вслух или в боте',
  english:'Сериал или интервью',mandarin:'32 урока · ситуации и вопросы',audio:'Выбрать выпуск',
  business:'Открыть практикум',custom:'Любое название и ссылка'
}
const heardKey='de-listen-v1'
function played(){
  try{return new Set([...(localStorage.getItem(heardKey+'-initialized')?[]:[1,2,3,4,5]),
    ...JSON.parse(localStorage.getItem(heardKey)||'[]')])}catch{return new Set()}
}

export function freePractice({state,guide,data,tasks,catalog,save,escape:e,table,code,fold,readLibrary,
  diagram,snapshot,theory,studyNotes,choice,support,blocked}){
  const dialog=$('free'),body=$('freeBody'),clock=$('freeClock')
  // Do not create a new cloud revision simply by opening Today.
  const f=state.free||freshPractice()
  const persist=()=>{state.free=f;save()}
  const project=projectPlan(data.pc)
  const source=()=>({...data.links,...state.workspace.links})
  const p=t=>t?'<p>'+e(t)+'</p>':''
  const heading=t=>'<h2 tabindex="-1">'+e(t)+'</h2>'
  const button=(action,text,cls='',value='')=>'<button type="button" data-do="'+action+'" data-value="'+e(value)+'" class="'+cls+'">'+e(text)+'</button>'
  const link=(url,label)=>safeUrl(url)?'<a class="out" target="_blank" rel="noopener noreferrer" href="'+e(safeUrl(url))+'">'+e(label)+' ↗</a>':''
  const picker=()=>button('menu','Выбрать другую тему','wide')
  const back=()=>button('exit','Вернуться к основному плану','wide')
  const freeNote=(label='С чего продолжить в следующий раз?')=>
    '<label for="freeNote">'+e(label)+'</label><textarea id="freeNote" rows="2" maxlength="900" data-field="note" placeholder="Можно оставить пустым">'+e(a.note||'')+'</textarea>'
  const allCards=()=>[...catalog().values()]
  const docker=dockerList(tasks)
  const questions=()=>[
    ...allCards().map(c=>({id:'card:'+c.id,title:c.title,group:'Справочник'})),
    ...[...tasks.values()].map(q=>({id:q.id,title:q.title,group:q.parts?'Собери решение':q.options?'Короткий вопрос':'Ответ числом'}))]
  const labs=k=>k==='sql'?allCards().filter(c=>c.id.startsWith('sql-')&&c.practice?.answer):data.labs
  const rounds=()=>new Map(['Базы данных','SQL','Python'].flatMap(k=>[...interviewRounds(catalog(),k,data.labs)]))
  const english=data.english.units,episodes=episodesFor(data.english.episodes)
  const past=()=>pastEnglish(state.workspace,f,english,episodes,unitFor)
  const recall=x=>x?.kind==='english'&&x.id.startsWith('recall:')
  const topicFor=(unit,phrases)=>[unit?.level||'B2',unit?.title||unit?.name||'Разговорный английский',phrases?.map(([en])=>en).join(', ')].filter(Boolean).join(' · ').slice(0,220)
  const lessonId=x=>x.id.replace(/^recall:/,'')
  const chosen=x=>lessonId(x).startsWith('scene:')?episodes[Number(lessonId(x).slice(6))]:english[Number(lessonId(x))]
  const saved=x=>past().find(row=>row.id===lessonId(x))
  function reviewList(){
    leave()
    const rows=past()
    show(heading('Проверить пройденный английский')+
      (rows.length?p('Вспомни ответ по одному видео и проверь три выражения. Повтор не меняет очередь интервью.')+
        rows.map((row,i)=>{
          const last=f.entries?.findLast(x=>x.recall&&x.lesson===row.id)
          const q=last?.wordQuiz||row.score
          return button('recall',row.date+' · '+row.title+(q?.answers?.length===3?' · '+quizScore(q)+' из 3':''),i?'wide':'primary',row.id)
        }).join('')+
        '<h3>Подробный разбор в Codex</h3>'+
        p('В запрос войдут вопросы и сохранённые ответы или заметки по последним видео (до двух). Если ты только говорил вслух, Codex спросит заново.')+
        button('copyHistory','Скопировать запрос на проверку','wide')+
        '<p id="pastStatus" role="status"></p><textarea hidden id="pastText" readonly rows="6" aria-label="Запрос на проверку пройденного"></textarea>':
        p('В этой истории пока нет завершённых интервью или серий. Можно выбрать уже знакомый отрывок вручную.'))+
      button('area','Выбрать интервью','wide','english')+button('series','Выбрать серию','wide')+picker())
  }
  async function copyHistory(){
    const target=$('pastText'),status=$('pastStatus')
    target.value=historyPrompt(past(),english,episodes)
    try{await navigator.clipboard.writeText(target.value);status.textContent='Вставь запрос в чат Codex. Сайт ничего не отправлял.'}
    catch{target.hidden=false;target.select();status.textContent='Скопируй выделенный запрос и вставь в чат.'}
  }
  function openPast(id){
    const row=past().find(x=>x.id===id)
    if(row)begin({id:'recall:'+id,title:row.title,kind:'english'})
  }
  function startClip(id){
    if(english[+id])begin({kind:'english',id:String(+id),title:english[+id].title})
  }
  function clips(index){
    const order=sameInterview(english,index)
    return order.map(i=>button('clip',stamp(english[i].start)+' · '+english[i].title+' · '+english[i].level,'wide',i)).join('')
  }
  function interviews(){
    leave()
    const seen=new Set(),groups=[]
    for(let i=0;i<english.length;i++){
      if(seen.has(i))continue
      const group=sameInterview(english,i)
      for(const index of group)seen.add(index)
      groups.push(fold(english[i].guest+' · '+group.length+' фрагм.',clips(i)))
    }
    show(heading('Одно интервью за раз')+p('Открой гостя и выбери фрагмент. После задания можно продолжить это же видео.')+groups.join('')+picker())
  }
  const nextEnglish=()=>{
    const ws=state.workspace,date=localDate(),day=ws.days[date]
    const {session}=englishSession({...ws,days:{...ws.days,[date]:{...day}}},date)
    const next=session.index+Number(!!day?.english)
    return english.indexOf(unitFor(english,{...session,index:next}))
  }
  let a,started=null,interval,release,entries=[],last,audio,version=0
  const ui={f,e,p,heading,button,fold,show,begin,persist,leave,picker}
  const packs=workshop(ui)
  const scenes=series({...ui,episodes,link,source,redraw,current:()=>a})
  const cn=chinesePractice({...ui,state,packs,current:()=>a,redraw})
  const actions={...cn.actions,...packs.actions,...scenes.actions,reviewList,copyHistory,recall:openPast,clip:startClip,interviews}
  const generated=x=>x.id.startsWith('set:')
  const questionTask=x=>generated(x)||x.kind==='topic'||x.kind==='mandarin'&&cnQuiz(x.id)
  const exercise=id=>cnQuiz(id)||packs.question(id)||tasks.get(id)||dockerTask({id})
  function elapsed(){return a.ms+(started===null?0:Math.max(0,Date.now()-started))}
  function tick(){
    const label=stamp(Math.floor(elapsed()/1000)),running=started!==null
    clock.textContent=(running?'Ⅱ ':'▷ ')+label
    clock.setAttribute('aria-label',(running?'Пауза':'Продолжить отсчёт')+' · '+label)
  }
  function checkpoint(){
    if(!a||started===null)return
    a.ms=elapsed()
    started=Date.now()
    persist()
  }
  function pause(){
    checkpoint()
    clearInterval(interval)
    started=null
    if(a)tick()
  }
  function run(){
    if(started!==null)return
    started=Date.now()
    tick()
    interval=setInterval(tick,1000)
  }
  clock.onclick=()=>started===null?run():pause()
  // External audio, the mentor and SQLka open in a separate tab. Keep their time,
  // but never restore a running interval from storage on another device.
  const visibility=()=>{if(document.hidden)checkpoint()}
  document.addEventListener('visibilitychange',visibility)
  window.addEventListener('pagehide',checkpoint)
  function leave(){
    pause()
    version++
    a=null
    clock.hidden=true
    $('freeMode').textContent='Свободная практика'
  }
  function enter(){
    if(dialog.open)return
    release=guide.holdTimer()
    dialog.showModal()
  }
  function exit(){
    leave()
    dialog.close()
    release?.()
    release=null
    body.replaceChildren()
    update()
    const target=$('stage')
    target.scrollIntoView({block:'start'})
    target.querySelector('h2')?.focus({preventScroll:true})
  }
  $('freeExit').onclick=exit
  dialog.oncancel=ev=>{ev.preventDefault();exit()}
  function show(html,top=true){
    body.innerHTML=(blocked()?'<p class="feedback warm">Сохранение приостановлено. Вернись к плану и проверь сообщение о сохранении.</p>':'')+html
    if(top){
      dialog.scrollTop=0
      body.querySelector('h2')?.focus({preventScroll:true})
    }
  }
  function stats(day,includeMain=false){
    const rows=f.days[day]||{},s=totals(rows)
    const [done,total]=guide.progress,plan=guide.completedTime
    const label=includeMain?(plan.estimate?'Всего за день ≈ ':'Всего за день · ')+duration(plan.ms+s.ms):''
    return '<div class="freeStats">'+(includeMain?'<p>Основной план · '+done+' из '+total+' · '+duration(plan.ms)+'</p>':'')+
      '<b>Дополнительно · '+pCount(s.count)+' · '+duration(s.ms)+'</b>'+
      Object.entries(rows).map(([k,v])=>'<div><span>'+e(areas[k])+' × '+v.count+'</span><span>'+duration(v.ms)+'</span></div>').join('')+
      (includeMain?'<strong>'+label+'</strong><small>Только завершённые занятия, без перерывов. '+
        (plan.estimate?'Для шагов без таймера взято время из плана. ':'')+'В основном плане таймер считает до конца блока.</small>':'')+'</div>'
  }
  const resumeButton=x=>button('resume','Продолжить · '+x.title,'wide freeResume',draftKey(x))
  const drafts=()=>Object.values(f.drafts).sort((x,y)=>y.at-x.at)
  function update(){
    const open=drafts(),today=localDate(),s=totals(f.days[today])
    $('freeToday').innerHTML=(open.length?resumeButton(open[0]):'')+
      (s.count?fold('Сегодня ещё '+pCount(s.count)+' · '+duration(s.ms),stats(today,true)):'')
    $('freeToday').onclick=click
    const stay=$('engStay'),moreEnglish=$('engMore')
    if(stay)stay.onclick=()=>startClip(stay.dataset.clip)
    if(moreEnglish)moreEnglish.onclick=()=>{
      const i=+moreEnglish.dataset.unit
      enter();packs.library('english',topicFor(english[i],expressions[i]),true)
    }
    $('freeHistory')?.remove()
    const dates=Object.keys(f.days).sort().reverse().slice(0,7)
    if(dates.length)$('historyBody').insertAdjacentHTML('beforeend','<div id="freeHistory"><h3>Свободная практика</h3>'+
      dates.map(day=>{
        const notes=(f.entries||[]).filter(x=>x.date===day).reverse().map(x=>
          '<p><b>'+e(x.title)+'</b> · '+duration(x.ms)+'</p>'+p(x.note)).join('')
        return fold(day+' · '+duration(totals(f.days[day]).ms),stats(day,day===today)+notes)
      }).join('')+'</div>')
  }
  function menu(){
    enter()
    leave()
    const list=drafts()
    show(heading('Чем займёмся?')+p('Тренируйся в своём темпе. Можно остановиться и вернуться сюда позже.')+
      button('suggest','Дай мне задание','primary')+
      button('docker','Docker · 2 задания','wide')+button('workshop','Задания от Codex','wide')+
      (list.length?'<h3>Можно продолжить</h3>'+list.map(resumeButton).join(''):'')+
      '<h3>Выбрать самому</h3><div class="freeGrid">'+Object.entries(areas).map(([k,label])=>
        '<button data-do="area" data-value="'+k+'"><b>'+e(label)+'</b><small>'+e(descriptions[k])+'</small></button>').join('')+
      '</div>'+back())
  }
  function choose(kind){
    leave()
    const recent=f.recent[kind]
    let start=0
    if(kind==='mandarin')return cn.menu()
    if(kind==='topic')entries=questions()
    else if(kind==='sql'||kind==='python'){
      entries=labs(kind).map(x=>({id:x.id,title:sqlTasks.get(x.id)?.title||x.title}))
      start=state.workspace.lab[kind]||0
    }else if(kind==='mock'){
      entries=[...rounds()].map(([id,items])=>({id,title:id,group:items.length+' в подборке'}))
      entries.push({id:'bot',title:'Telegram-бот ментора',group:'Внешний мок'})
    }else if(kind==='english'){
      entries=english.map((x,i)=>({id:String(i),title:x.title,group:(i+1)+' / '+english.length+' · '+x.guest+' · '+x.level}))
      start=nextEnglish()
    }else if(kind==='pc'){
      const current=projectPosition(state,project).current
      entries=project.steps.map((x,i)=>({id:String(x.key),title:x.title,group:x.project+' · шаг '+(i+1)}))
      start=project.steps.indexOf(current)
    }else if(kind==='audio'){
      if(!audio)return loadAudio()
      const heard=played()
      entries=audio.map(([n,,,,,,title,who])=>({id:String(n),title,group:(heard.has(n)?'✓ ':'')+who}))
      start=audio.findIndex(([n])=>!heard.has(n))
    }else if(kind==='custom'){
      show(heading('Своё занятие')+'<form id="freeOwn"><label for="freeName">Что хочешь сделать?</label>'+
        '<input id="freeName" required maxlength="80" pattern=".*\\S.*" placeholder="Например, настроить Airflow">'+
        '<label for="freeTask">Первый шаг, если нужен</label><textarea id="freeTask" rows="2" maxlength="500"></textarea>'+
        '<label for="freeUrl">Ссылка HTTPS, если нужна</label><input type="url" id="freeUrl" maxlength="600" placeholder="https://">'+
        '<button class="primary">Начать занятие</button></form>'+picker())
      $('freeOwn').onsubmit=ev=>{
        ev.preventDefault()
        const url=$('freeUrl'),title=$('freeName').value.trim()
        if(url.value&&!safeUrl(url.value)){url.setCustomValidity('Укажи адрес https:// без логина и пароля');url.reportValidity();return}
        if(title)begin({kind,id:crypto.randomUUID(),title,url:url.value,task:$('freeTask').value})
      }
      $('freeUrl').oninput=ev=>ev.target.setCustomValidity('')
      return
    }else return begin({kind,id:kind,title:areas[kind]})
    if(!entries.length)return show(heading(areas[kind])+p('Пока нет доступных задач. Обнови темы в разделе «КУРС» под планом.')+picker())
    if(recent&&['sql','python','english','pc'].includes(kind)){
      const i=entries.findIndex(x=>x.id===recent.id)
      if(i>=0)start=i+1
    }
    if(start<0||start>=entries.length)start=0
    entries=entries.map(x=>({...x,kind}))
    const first=entries[start]
    const retries=kind==='sql'?entries.map((x,i)=>state.workspace.sqlChecks?.[x.id]?.retry?
      button('pick',x.title+' · '+state.workspace.sqlChecks[x.id].retry,'wide',i):'').join(''):''
    show(heading(areas[kind])+(retries?'<h3>Повторить после ошибки</h3>'+retries+'<h3>Все задания</h3>':'')+(kind==='english'?button('reviewList','Проверить пройденное','primary')+button('interviews','Выбрать интервью по гостю','wide')+button('series','South Park или свой сериал','wide')+'<h3>Интервью · 90 уроков</h3>':'')+
      (kind==='topic'?button('suggest','Дай мне задание','primary')+p('Или найди карточку справочника и короткие задания ниже.'):
      kind==='mock'?p('Выбери подборку. Отвечай по одному вопросу и сверяй себя. Закончить раунд можно в любой момент.'):
      button('pick','Начать · '+first.title,kind==='english'?'wide':'primary',start))+
      (entries.length>6?'<input type="search" id="freeFilter" aria-label="Найти тему" placeholder="Поиск по названию">':'')+
      '<div id="freeList"></div>'+picker())
    function filter(){
      const term=$('freeFilter')?.value.trim().toLowerCase()||''
      $('freeList').innerHTML=entries.map(({title,group},i)=>
        (title+' '+(group||'')).toLowerCase().includes(term)?
        '<button data-do="pick" data-value="'+i+'">'+(group?'<small>'+e(group)+'</small>':'')+e(title)+'</button>':'').join('')||p('Совпадений нет. Попробуй одно слово.')
    }
    if($('freeFilter'))$('freeFilter').oninput=filter
    filter()
  }
  async function loadAudio(resume){
    const rev=++version
    show(heading('Загружаю аудиотеку…')+picker())
    try{audio=await readLibrary()}catch{
      if(rev===version)show(heading('Аудиотека не загрузилась')+link('https://avaricej.github.io/DE-learn/listen/','Открыть отдельно')+button('area','Попробовать снова','wide','audio')+picker())
      return
    }
    if(rev===version)resume?begin(resume):choose('audio')
  }
  function begin(item){
    enter()
    leave()
    if(!item)return menu()
    if(item.kind==='audio'&&!audio)return loadAudio(item)
    const key=draftKey(item)
    a=f.drafts[key]??={...item,ms:0}
    if(a.kind==='sql'&&sqlTasks.has(a.id))a.title=sqlTasks.get(a.id).title
    a.at=Date.now()
    if(a.kind==='mock'&&a.id!=='bot'&&a.index==null){
      const past=f.recent.mock
      a.index=past?.id===a.id?past.next||0:0
    }
    persist()
    $('freeMode').textContent=areas[a.kind]
    clock.hidden=false
    run()
    draw()
  }
  function recommend(){
    begin(suggest(state,[...packs.imported(),...questions()],localDate()))
  }
  const card=()=>a.id.startsWith('card:')?catalog().get(a.id.slice(5)):null
  function question(){
    const c=card(),q=c?{...c,...c.today}:exercise(a.id)
    if(!q)return
    const finished=a.mark!=null
    const base=c?(fold('Разобрать пример',theory(c))):
      p(q.context)+snapshot(q.before)+(q.visual?table(q.visual):'')+(q.code?code(q.code):'')+p(q.rule)
    const reason=a.reason?'<div class="note"><b>Почему это задание</b>'+e(a.reason)+'</div>':''
    if(c&&!a.attempt&&!a.reason)return reason+theory(c)+button('try','Проверить себя','primary')
    const self=c&&!hasQuiz(c)
    let controls=''
    if(self)controls=a.revealed?'<div class="note">'+p(c.answer)+'</div>'+
      (finished?'':button('grade','Смысл совпал','wide','1')+button('grade','Стоит повторить','wide','0')):
      freeNote('Ответь своими словами')+button('reveal','Сверить ответ','wide')
    else if(q.options)controls=choice(q,finished?a:null)
    else if(q.parts){
      const parts=a.parts||[]
      controls=code(parts.map(i=>q.parts[i]).join('\n')||'Собери решение по строкам')
      if(!finished)controls+='<div class="parts">'+orderOf(q,state.sessions+f.count).filter(i=>!parts.includes(i))
        .map(i=>button('part',q.parts[i],'part',i)).join('')+'</div>'+
        (parts.length?button('undo','Убрать последнюю строку','wide'):'')+
        (parts.length===q.parts.length?button('check','Проверить порядок','primary'):'')
    }else controls=finished?p('Твой ответ — '+a.value):
      '<form id="freeNumber"><label for="freeValue">Введи число</label><input id="freeValue" inputmode="decimal" required maxlength="24" data-field="value" value="'+e(a.value||'')+'"><button class="primary">Проверить</button></form>'
    const hint=q.hint?(a.hint?'<div class="note">'+e(q.hint)+'</div>':button('hint','Подсказка','tip')):''
    const prompt=reason+base+'<h3>'+e(q.question)+'</h3>'+controls
    if(!finished)return prompt+(!a.revealed?hint:'')
    const right=self||a.mark?'':q.parts?code(q.parts.join('\n')):p('Правильный ответ — '+(q.options?q.options[q.correct]:q.answer))
    return prompt+'<div id="freeResult" role="status" class="feedback '+(a.mark?'good':'warm')+'"><b>'+
      (a.mark?(a.hint?'Получилось с подсказкой':'Верно'):'Разберём ещё раз')+'</b>'+right+p(c?c.answer:q.explain)+
      '</div>'+(c?diagram(c.today?.visual?c.today:c)+studyNotes(c):snapshot(q.after)+support(q))
  }
  function grade(value){
    const c=card(),q=c?{...c,...c.today}:exercise(a.id)
    if(!q||a.mark!=null)return
    const ok=c&&!hasQuiz(c)?!!value:isRight(q,value)
    a.mark=ok?(a.hint?1:2):0
    a.value=value
    redraw(false)
    $('freeResult')?.scrollIntoView({block:'nearest'})
  }
  function lab(){
    const c=labs(a.kind).find(c=>c.id===a.id)
    if(!c)return
    if(a.kind==='sql'&&sqlTasks.has(c.id))return sqlHTML(c.id,a.draft,{e,table,fold,code})
    const q=c.practice||c
    return p(c.context)+(c.practice?p(q.setup)+fold('Исходные данные и пример',code(q.example)):table(q.visual)+code(q.example))+
      '<h3>'+e(q.question)+'</h3><label for="freeCode">Напиши решение</label>'+
      '<textarea rows="6" spellcheck="false" maxlength="4500" id="freeCode" data-field="draft">'+e(a.draft||'')+'</textarea>'+
      '<p class="footline">Черновик сохранится. Код здесь не запускается.</p>'+fold('Подсказка',p(q.hint))+
      (a.revealed?'<div class="note"><b>Сравни со своим решением</b>'+code(q.answer)+p(q.explanation)+'</div>'+diagram(q)+snapshot(q.after)+freeNote('Что получилось или что исправил?'):
        button('reveal','Сверить с решением','primary'))
  }
  function mock(){
    if(a.id==='bot')return p('Пройди один раунд, затем запиши балл и один сложный вопрос.')+
      link(source().mock,'Открыть бота в Telegram')+freeNote('Результат и вопрос для повтора')
    const items=rounds().get(a.id)
    if(!items?.length)return
    const i=a.index%items.length,x=items[i]
    const examples=(x.examples||[]).filter(t=>t.code).map(t=>p(t.title)+p(t.setup)+code(t.code)+p(t.result)).join('')
    return p('Вопрос '+(i+1)+' из '+items.length+'. Сначала ответь вслух.')+'<h3>'+e(x.question)+'</h3>'+
      (a.revealed?'<div class="note">'+p(x.answer)+p(x.note)+'</div>'+diagram(x)+examples+
        button('nextMock',i+1===items.length?'Новый круг вопросов':'Следующий вопрос','primary'):button('reveal','Сверить ответ','primary'))+
      freeNote('Что хочешь повторить?')
  }
  function listening(){
    const x=chosen(a)
    if(!x)return
    if(recall(a))return p('По памяти · '+(x.guest||x.name))+
      '<div class="note">'+e(x.question||x.scene)+'</div>'+writingBox+drillBox+
      (x.guest?fold('Послушать заново',link(x.url,'Видео · '+stamp(x.start)+'–'+stamp(x.end))+link(x.transcript,'Текст фрагмента')):'')
    return p(x.guest+' · '+x.level)+'<div class="note"><b>На что обратить внимание</b>'+e(x.question)+'</div>'+
      p('Послушай от '+stamp(x.start)+' до '+stamp(x.end)+' без субтитров. Останови запись и ответь вслух.')+
      link(x.url,'Включить отрывок на YouTube')+link(x.track+'#t='+x.start+','+x.end,'Послушать без YouTube')+
      (a.revealed?'<div class="note">'+p(x.answer)+'</div>'+link(x.transcript,'Сверить с текстом')+
        drillBox+p(x.challenge)+writingBox+freeNote('Какие выражения пригодятся? Запиши до трёх.'):
        button('reveal','Сверить ответ и потренироваться','primary'))
  }
  function external(){
    const ws=state.workspace,k=a.kind,links=source(),lastSession=f.recent[k]
    const previous=lastSession?.note||ws.notes[k]
    const memory=note=>note?'<div class="note"><b>В прошлый раз</b>'+e(note)+'</div>':''
    const copy=label=>button('copy',label,'wide')+'<p id="freeStatus" role="status"></p>'+
      '<textarea hidden readonly id="freePrompt" rows="6" aria-label="Запрос для чата"></textarea>'
    switch(k){
      case 'mentor':return memory(previous)+p('Открой следующий урок. Скопируй запрос и вставь в чат «КУРС».')+
        link(links.mentor,'Открыть курс ментора')+'<label for="freeSubject">Тема урока, если уже выбрал</label>'+
        '<input id="freeSubject" maxlength="160" data-field="subject" value="'+e(a.subject||'')+'" placeholder="Или оставь пустым для следующей темы">'+
        copy('Скопировать запрос в «КУРС»')+freeNote()
      case 'mandarin':return extraCard(a,ws)+copy('Скопировать задание в «Уроки»')+freeNote()
      case 'pc':{
        const step=project.steps.find(x=>String(x.key)===a.id)
        if(!step)return
        const {task,command}=projectInstructions(step,ws.pcShell==='powershell')
        return p(step.project)+memory(previous||ws.notes['project:'+step.group])+p(task)+(command?code(command):'')+
          link(projectAddress(step,ws.links),'Перейти к SQLka')+
          (step.check?'<div class="note"><b>Что проверить</b>'+e(step.check)+'</div>':'')+
          p('Продолжение сохранится в свободной практике. Галочки проекта и план останутся как были.')+freeNote()
      }
      case 'business':return memory(previous)+p('Открой практикум. Продолжи со своей последней отметки и выполни одно упражнение.')+
        link(links.business||'https://avaricej.github.io/DE-learn/business/','Открыть бизнес-практикум')+freeNote('Что проверишь на практике?')
      case 'custom':return memory(lastSession?.id===a.id?previous:'')+p(a.task||'Когда закончишь, запиши результат или следующий шаг.')+link(a.url,'Открыть материал')+freeNote()
      case 'audio':{
        const row=audio?.find(x=>String(x[0])===a.id)
        if(!row)return
        const [n,id,,,,,,who,benefit,,range]=row
        const at=range?range.split('–')[0].split(':').reduce((v,s)=>v*60+Number(s),0):0
        return p(who+' · '+(range||'Целиком'))+p(benefit)+
          link('https://www.youtube.com/watch?v='+encodeURIComponent(id)+(at?'&t='+at+'s':''),'Слушать на YouTube')+
          (played().has(n)?p('✓ Отмечено в аудиотеке'):button('heard','Отметить прослушанным в аудиотеке','wide'))+freeNote('Одна идея или время остановки')
      }
    }
  }
  function draw(top=true){
    const k=a.kind
    const c=questionTask(a)?card():null
    const q=questionTask(a)?c||exercise(a.id):null
    const manual=q&&(!c||hasQuiz(c))&&(!c||a.attempt||a.reason)&&(a.writing||a.mark==null&&!a.parts?.length&&!a.value)
    const content=manual?(a.reason?p(a.reason):'')+'<div data-written></div>':isScene(a)?scenes.draw(a):questionTask(a)?question():k==='sql'||k==='python'?lab():k==='mock'?mock():k==='english'?listening():external()
    const sql=k==='sql'&&sqlTasks.has(a.id)&&!questionTask(a)
    const ready=recall(a)?true:isScene(a)?a.step===3:questionTask(a)?a.mark!=null:['sql','python','english'].includes(k)?a.revealed:true
    const finish=button('finish','Завершить занятие','primary')+
      fold('Уточнить время вручную','<label for="freeActual">Всего минут за это занятие. Оставь пустым, чтобы взять время с таймера.</label>'+
        '<input id="freeActual" type="number" min="0" step="any" data-field="actual" value="'+e(a.actual||'')+'" placeholder="Минуты">')
    show(heading(manual?describe(q).title:a.title)+(content??p('Материал недоступен. Проверь загрузку справочника или выбери другую тему.'))+
      (manual?'<div data-finish-written hidden>'+finish+'</div>':content&&sql?'<div data-sql-next hidden>'+freeNote('Что запомнить о запросе?')+finish+'</div>':content&&ready?finish:'')+
      '<div class="freeOther">'+button('menu','К выбору тем','quiet')+button('discard','Убрать черновик','quiet')+'</div>'+
      '<p class="footline">Время идёт и в другой вкладке. Нажми на таймер для паузы. «К плану» сохранит место без зачёта.</p>'+
      '<div id="freeConfirm" hidden>'+p('Удалить этот черновик вместе с ответом и временем?')+button('remove','Удалить','wide')+button('keep','Оставить','wide')+'</div>',top)
    if(manual){
      const draft=a, w=draft.writing??={hint:!!draft.hint}
      const finishBox=body.querySelector('[data-finish-written]')
      finishBox.hidden=!w.result?.ok
      mountWritten(body.querySelector('[data-written]'),q,w,{table,snapshot,diagram,save:persist,round:state.sessions+f.count,
        hinted(){draft.hint=true},
        grade(result){
          if(draft.mark==null){draft.mark=result.ok?(w.hint?1:2):0;draft.value=result.value??w.values.join('\n')}
          finishBox.hidden=!result.ok
        },after:()=>c?studyNotes(c):support(q)})
    }
    if(sql)bindSQL(body,a.id,{e,table,fold,code,ws:state.workspace,draft:a,key:'draft',save:persist})
    if(k==='mandarin')bindTyping(body)
    if(k==='english'&&!generated(a)){
      const unit=chosen(a)||{title:a.showName||a.title,scene:'Чего хочет один герой и как отвечает другой?'}
      const row=recall(a)?saved(a):null
      bindSpeech(body,{state:a,unit,phrases:unit.phrases||expressions[+lessonId(a)]||generic,e,save:persist,
        field:isScene(a)?'note':'written',ranch:lessonId(a)==='0',recall:recall(a),prior:row?.answer||row?.phrase})
    }
    if($('freeNumber'))$('freeNumber').onsubmit=ev=>{
      ev.preventDefault()
      if($('freeValue').value.trim())grade($('freeValue').value.trim())
    }
  }
  function redraw(top=true){persist();draw(top)}
  function finish(){
    if(!a)return
    if(a.kind==='sql'&&sqlTasks.has(a.id)&&!a['checked:draft'])return
    const input=$('freeActual')
    if(input&&!input.validity.valid){input.closest('details').open=true;input.reportValidity();return}
    const ms=input?.value?Math.round(Number(input.value)*60000):elapsed()
    if(!Number.isSafeInteger(ms)||ms<0){input.setCustomValidity('Проверь количество минут');input.reportValidity();return}
    pause()
    a.ms=ms
    if(!completePractice(f,a,localDate()))return
    last=a
    leave()
    persist()
    update()
    const extra=generated(last),scene=isScene(last)
    const another=last.kind==='english'&&!extra&&!scene&&!recall(last)?nextExcerpt(english,+last.id):undefined
    const next=!extra&&!scene&&!recall(last)&&['english','python','sql','pc','audio','mentor'].includes(last.kind)
    const linked=!extra&&related()
    show('<p class="kicker">Занятие завершено · '+duration(ms)+'</p>'+heading(last.title)+
      (last.id===docker[0].id?button('dockerNext','Дальше · '+docker[1].title,'primary'):'')+
      (last.written?p('Твой ответ · '+last.written):'')+
      (last.wordQuiz?.answers.length===3?p('Выражения · '+quizScore(last.wordQuiz)+' из 3'):'')+
      (last.note?'<div class="note">'+e(last.note)+'</div>':'')+
      (another!=null?button('clip','Дальше в этом интервью · '+english[another].title,'primary',another):'')+
      (last.kind==='english'&&!extra&&!scene&&!recall(last)?fold('Другие фрагменты этого интервью',clips(+last.id)):'')+
      (recall(last)?button('reviewList','К пройденным видео','primary'):'')+
      (last.kind==='mandarin'&&!extra?cn.after(last):'')+
      stats(localDate(),true)+(extra?packs.next(last.id):scene?button('series','Выбрать следующую сцену','primary'):'')+
      button('again',scene?'Повторить эту сцену':extra?'Повторить вопрос':'Продолжить эту тему',extra||scene||recall(last)||another!=null?'wide':'primary')+
      (next?button('next',({english:'Следующий урок по порядку',audio:'Следующий выпуск',pc:'Следующий шаг проекта',mentor:'Следующая тема у ментора'})[last.kind]||'Следующее задание','wide'):'')+
      (linked?button('related',linked.kind==='sql'?'Написать запрос по теме':linked.id.startsWith('card:')?'Разобрать тему по карточке':'Ещё вопрос по этой теме','wide'):'')+
      (['topic','sql','python','english','mandarin'].includes(last.kind)?button('similar','Ещё по теме через Codex','wide'):'')+
      button('suggest','Дай мне задание','wide')+picker()+back())
  }
  function related(){
    if(last.kind==='sql')return {kind:'topic',title:last.title,id:'card:'+last.id}
    if(last.kind!=='topic')return
    if(last.id.startsWith('card:')){
      const c=catalog().get(last.id.slice(5))
      if(!c)return
      if(c.id.startsWith('sql-')&&c.practice?.answer)return {kind:'sql',title:c.title,id:c.id}
      const q=data.reviews.find(q=>q.card===c.id)
      if(q)return {kind:'topic',id:q.id,title:q.title}
    }else{
      const c=catalog().get(tasks.get(last.id)?.card)
      if(c)return {kind:'topic',id:'card:'+c.id,title:c.title}
    }
  }
  function more(next){
    const {kind,title,id,subject,task,url,minutes}=last
    if(!next)return begin({kind,title,id,subject,task,url,minutes,showName:last.showName,bookmark:last.bookmark,attempt:kind==='topic'})
    if(kind==='mentor')return begin({kind,title,id})
    if(kind==='english'||kind==='pc'||kind==='audio'){
      const list=kind==='english'?english.map((x,i)=>({id:String(i),title:x.title})):
        kind==='pc'?project.steps.map(x=>({id:String(x.key),title:x.title})):audio.map(x=>({id:String(x[0]),title:x[6]}))
      return begin({kind,...list[(list.findIndex(x=>x.id===id)+1)%list.length]})
    }
    const list=labs(kind),x=list[(list.findIndex(x=>x.id===id)+1)%list.length]
    if(x)begin({kind,id:x.id,title:x.title})
    else choose(kind)
  }
  async function copy(){
    const status=$('freeStatus'),box=$('freePrompt')
    box.value=a.kind==='mentor'?coursePrompt(a.subject?.trim()||undefined):extraPrompt(a,state.workspace)
    try{await navigator.clipboard.writeText(box.value);status.textContent='Скопировано. Вставь сообщение в чат.'}
    catch{box.hidden=false;box.select();status.textContent='Скопируй выделенный текст вручную.'}
  }
  function click(ev){
    const btn=ev.target.closest('button')
    if(!btn||btn.disabled)return
    const {do:action,value,answer}=btn.dataset
    if(answer!=null&&a&&questionTask(a))return grade(+answer)
    if(Object.hasOwn(actions,action))return actions[action](value)
    if(action==='similar'&&last.kind==='mandarin'&&!generated(last))return cn.packFor(last)
    if(action==='similar'){
      const u=last.kind==='english'&&!generated(last)?chosen(last):null
      return packs.library(last.kind,u?topicFor(u,u.phrases||expressions[+lessonId(last)]):last.title,true)
    }
    switch(action){
      case 'dockerNext':return begin(docker[1])
      case 'docker':
        enter();leave();entries=docker
        return show(heading('Docker · 2 задания')+p('Пиши команды здесь. Запускать Docker на компьютере не нужно.')+
          entries.map((x,i)=>button('pick',(i+1)+'. '+x.title,'wide',i)).join('')+picker())
      case 'menu':return menu()
      case 'exit':return exit()
      case 'area':return choose(value)
      case 'resume':return begin(f.drafts[value])
      case 'pick':return begin(entries[+value])
      case 'suggest':return recommend()
      case 'related':return begin(related())
      case 'next':case 'again':return more(action==='next')
      case 'try':a.attempt=true;return redraw()
      case 'hint':a.hint=true;return redraw(false)
      case 'reveal':a.revealed=true;return redraw(false)
      case 'grade':return grade(+value)
      case 'nextMock':a.index++;a.revealed=false;return redraw()
      case 'part':(a.parts??=[]).push(+value);return redraw(false)
      case 'undo':a.parts.pop();return redraw(false)
      case 'check':return grade(a.parts)
      case 'copy':return copy()
      case 'heard':{
        const seen=played()
        seen.add(+a.id)
        try{
          localStorage.setItem(heardKey,JSON.stringify([...seen]))
          localStorage.setItem(heardKey+'-initialized','1')
          dispatchEvent(new CustomEvent('de-saved',{detail:'listen'}))
          draw(false)
        }catch{btn.textContent='Не получилось сохранить отметку'}
        return
      }
      case 'finish':return finish()
      case 'discard':$('freeConfirm').hidden=false;$('freeConfirm').scrollIntoView({block:'nearest'});return
      case 'remove':pause();delete f.drafts[draftKey(a)];persist();update();return menu()
      case 'keep':$('freeConfirm').hidden=true;return
    }
  }
  body.onclick=click
  body.oninput=ev=>{
    const key=ev.target.dataset.field
    if(!a||!key)return
    if(key==='actual')ev.target.setCustomValidity('')
    a[key]=ev.target.value
    checkpoint()
    persist()
  }
  body.onchange=ev=>{
    if(ev.target.id==='freeMinutes'){a.minutes=+ev.target.value;redraw(false)}
  }
  $('freeInterviews').onclick=()=>{enter();interviews()}
  function chinese(n){enter();cn.menu(n)}
  $('freeMandarin').onclick=()=>chinese()
  $('freeReview').onclick=()=>{enter();reviewList()}
  $('freePacks').onclick=()=>{enter();packs.library()}
  $('freeSeries').onclick=()=>{enter();scenes.list()}
  $('freeChoose').onclick=menu
  $('freeSuggest').onclick=recommend
  return {update,checkpoint,chinese,dispose(){
    version++
    clearInterval(interval)
    document.removeEventListener('visibilitychange',visibility)
    window.removeEventListener('pagehide',checkpoint)
    if(dialog.open)dialog.close()
    body.replaceChildren()
  }}
}
