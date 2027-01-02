import {sqlTasks,sqlHTML,bindSQL,sqlExercise} from './sql-ui.mjs?v=1'
import {names,modes,planFor,safeUrl,setupDay,complete,resume,pick,clock,timerLeft,pause,progress,interviewRounds} from './day.mjs?v=speak1-cn1'
import {mandarinMinutes,mandarinOptions,mandarinKey,setMandarinMinutes} from '../calendar/mandarin.mjs?v=1'
import {drawMandarin} from './mandarin.mjs?v=2'
import {mockForm,bindMockForm,drawReviews} from './mock.mjs?v=1'
import {drawEnglish,ratingText,savedTitle} from './english.mjs?v=4'
import {projectPlan,projectPosition,selectProjectStep,toggleProjectStep,isChecked,projectAddress,projectInstructions} from './projects.mjs?v=1'
import {localDate,tally,prepare,orderOf} from './engine.mjs?v=3'
import {begin,unseen,reviewCandidate,switchStudy,recommend} from './course.mjs?v=3'

const $=id=>document.getElementById(id)
const list=['custom','mentor','pc','mock','errors','topic','drill','quiz','python','sql','audio','english','hse','search','apply','interviews','promo','business','plan','rest','lunch']
const chooseWeek=()=>{
  try{return ['0','1','2','3'].includes(localStorage.getItem('scheduleMode'))?+localStorage.getItem('scheduleMode'):2}catch{return 2}
}
const instructions={
  mentor:'Открой урок ментора и впиши название темы ниже. Скопируй запрос и вставь его в чат «КУРС» в Codex. После разбора вернись сюда и отметь, на чём остановился.',
  hse:'Открой ближайшее задание или экзаменационный вопрос. Сделай один пункт. В конце запиши, что осталось сдать.',
  search:'Сохрани 2 подходящие вакансии. Для каждой выпиши один навык, который уже есть, и один, который нужно проверить.',
  apply:'Выбери одну вакансию. Сверь требования со своим опытом, адаптируй резюме и запиши результат отклика.',
  interviews:'Выбери один вопрос с собеседования. Запиши, где возникла трудность, и проговори исправленный ответ.',
  promo:'Выбери одну задачу SQLka. Опиши условие, ошибку и решение. Сохрани черновик или запиши, где вышел разбор.',
  plan:'Выбери один результат на следующую неделю. Сверь сроки ВШЭ и при необходимости поменяй режим дня.',
  business:'Выбери одно упражнение. Запиши, какой результат можно проверить на этой неделе.',
  rest:'Встань, попей воды и отойди от экрана. Начни следующий шаг, когда будешь готов.',
  lunch:'Пообедай и прогуляйся. Место остановки сохранено.'
}
const linkLabels={mentor:'Материалы ментора',mock:'Telegram-бот',hse:'Курс ВШЭ',search:'Вакансии',apply:'Мои отклики',english:'Английский'}
const option=(e,v,l)=>'<option value="'+e(v)+'">'+e(l)+'</option>'
const buttons=(e,id,label)=>'<button class="primary" id="'+id+'">'+e(label)+' →</button>'

export function createGuide({practice,state,data,tasks,catalog,save,render,escape:e,table,code,fold,readLibrary,diagram,snapshot}){
  let date,ws,d,plan,block,interval,exercise,cnLength
  const route=projectPlan(data.pc)
  const source=()=>({...data.links,...ws.links})
  const link=(url,label)=>safeUrl(url)?'<a class="out" href="'+e(safeUrl(url))+'" target="_blank" rel="noopener noreferrer">'+e(label)+' ↗</a>':''
  const p=text=>'<p>'+e(text)+'</p>'
  const watch=(id,obj,prop)=>{$(id).oninput=()=>{obj[prop]=$(id).value;save()}}
  const commit=()=>{save();render(true)}
  function jump(key){
    resume(d,key)
    commit()
  }
  function add(kind,now=false,extra={}){
    const key='extra-'+crypto.randomUUID()
    ws.extra.push({key,kind,title:names[kind],min:kind==='pc'?60:20,when:date,...extra})
    if(now)d.focus=key
    commit()
  }
  function jumpKind(kind){
    if(kind==='mandarin'){
      if(cnLength)jump('mandarin1')
      else {settings();$('settings').hidden=false;$('cnLength').focus()}
      return
    }
    const to=plan.find(x=>x.kind===kind&&(!d.done.includes(x.key)||kind==='english'))
    if(to)jump(to.key)
    else add(kind,true)
  }
  function finish(skip=false){
    if(!block)return
    if(block.kind==='english'&&d.english)d.english.finished=!skip
    if(block.kind==='mandarin'&&!skip)(d.mandarin??={}).minutes=block.min
    if(!skip&&!pause(block.kind)){
      const t=d.timer
      const spent=d.spent??={}
      if(t?.key===block.key)spent[block.key]=Math.max(0,block.min*60000-timerLeft(t)*1000)
      else delete spent[block.key]
    }
    complete(d,block.key,skip)
    commit()
  }
  function startDay(){
    const now=localDate()
    if(now!==date){
      date=now
      const initial=!state.workspace
      d=setupDay(state,date,chooseWeek())
      ws=state.workspace
      if(initial&&state.current.finished)d.done.push('quiz1')
      if(initial&&!state.current.finished&&(state.current.answers.length||state.current.hint||state.current.draft!=null)&&!state.course?.active)d.focus='quiz1'
      if(initial&&state.course?.paused)d.skip.push('topic1')
      if(ws.mode==='calendar')ws.week=chooseWeek()
      save()
    }
    const length=mandarinMinutes(date)
    if(d.timer?.key==='mandarin1'&&d.timer.duration!==length)d.timer=null
    if(!length&&d.focus==='mandarin1')d.focus=null
    cnLength=length
    plan=planFor(ws,date,data.weeks,length)
    if(location.hash==='#mandarin'){
      window.history.replaceState(null,'',location.pathname+location.search)
      const target=plan.find(x=>x.kind==='mandarin')
      if(target){d.focus=target.key;save()}
      else {settings();$('settings').hidden=false}
    }
    updateChineseSettings()
    if(location.hash==='#english'){
      window.history.replaceState(null,'',location.pathname+location.search)
      const target=plan.find(x=>x.kind==='english')
      if(target){
        d.focus=target.key
        save()
      }else{
        $('shortcuts').open=true
      }
    }
    block=pick(d,plan)
    if(switchStudy(state,block?.kind==='drill',date))save()
    const active=state.course?.active
    if(block&&['topic','drill'].includes(block.kind)){
      if(active){
        if(state.course.paused){state.course.paused=false;save()}
      }else{
        const cards=catalog()
        const target=block.kind==='drill'?reviewCandidate(cards,state,date):
          unseen(cards,state).find(c=>c.id!==state.course.other?.card.id)||recommend(cards,state,date)
        if(target){
          begin(state,target,date)
          if(block.kind==='drill')state.course.active.step='question'
          save()
        }
      }
    }
    if(block?.kind==='quiz'&&state.current.finished&&block.key!=='quiz1'&&!d.inputs[block.key]){
      state.current=null
      prepare(data,state,date)
      d.inputs[block.key]='started'
      save()
    }
  }
  function lessonDone(){
    const c=state.course
    if(c.active.step!=='result'){
      c.paused=true
      finish(true)
      return
    }
    delete c.active
    if(block.kind==='drill'){
      d.drills.push(block.key)
      if(d.drills.filter(k=>k===block.key).length<3&&reviewCandidate(catalog(),state,date)){commit();return}
    }
    finish()
  }
  function tick(){
    if(!block)return
    const timer=d.timer?.key===block.key?d.timer:null
    const seconds=timer?timerLeft(timer):block.min*60
    const time=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
    $('timer').textContent=!timer?'▷ '+block.min+' мин':seconds?(timer.until?'Ⅱ ':'▷ ')+time:'Время вышло'
    $('timer').setAttribute('aria-label',!timer?'Запустить таймер на '+block.min+' мин':seconds?(timer.until?'Пауза ':'Продолжить ')+time:'Начать отсчёт заново')
    if(!seconds)clearInterval(interval)
  }
  $('timer').onclick=()=>{
    const t=d.timer?.key===block.key?d.timer:null
    const left=t&&timerLeft(t)?timerLeft(t)*1000:block.min*60000
    d.timer=t?.until&&timerLeft(t)?{key:block.key,left}:{key:block.key,until:Date.now()+left}
    if(block.kind==='mandarin')d.timer.duration=block.min
    save();timer()
  }
  function timer(){
    clearInterval(interval)
    if(!block)return
    if(d.timer?.key===block.key&&d.timer.until)interval=setInterval(tick,1000)
    tick()
  }
  const label=x=>x.title+(x.subject?' · '+x.subject:'')
  function bar(){
    $('blockBar').hidden=$('below').hidden=!block
    const [done,total]=progress(d,plan)
    $('overview').textContent='План на день · '+done+' из '+total
    if(block){
      $('blockLabel').textContent=clock(block.start)+'–'+clock(block.end)+' · '+label(block)
      const after=plan.find(x=>x.key!==block.key&&!d.done.includes(x.key)&&!d.skip.includes(x.key))
      $('upcoming').textContent=after?'Далее · '+label(after):'Далее · итоги дня'
      $('skip').textContent='Пропустить'
    }
    timer()
    const panel=$('overviewBody')
    panel.innerHTML='<div class="flex"><h2>План на день</h2><button class="quiet" id="hidePlan">Закрыть план</button></div>'+
      '<p class="footline">'+e(modes[ws.mode].split(' · ')[0])+' · '+plan.reduce((s,x)=>s+x.min,0)+' мин с перерывами</p>'+
      plan.map(x=>'<button class="line'+(block===x?' current':'')+'" data-go="'+e(x.key)+'"><time>'+clock(x.start)+'</time><span>'+e(label(x))+'</span><small>'+
      (d.done.includes(x.key)?'✓':d.skip.includes(x.key)?'Пропуск':x.min+' мин')+'</small></button>').join('')
    for(const b of panel.querySelectorAll('[data-go]'))b.onclick=()=>jump(b.dataset.go)
    $('hidePlan').onclick=closePanels
  }
  function closePanels(){
    $('overviewBody').hidden=$('settings').hidden=true
    $('overview').setAttribute('aria-expanded','false')
  }
  $('overview').onclick=()=>{
    $('settings').hidden=true
    $('overviewBody').hidden=!$('overviewBody').hidden
    $('overview').setAttribute('aria-expanded',!$('overviewBody').hidden)
  }
  $('skip').onclick=()=>finish(true)
  $('settingsLink').onclick=()=>{
    const opening=$('settings').hidden
    closePanels()
    if(opening){settings();$('settings').hidden=false}
  }
  $('settingsDone').onclick=()=>{closePanels();render(true)}
  $('mode').innerHTML=Object.entries(modes).map(([k,v])=>option(e,k,v)).join('')
  $('type').innerHTML=list.map(k=>option(e,k,names[k])).join('')
  $('type').onchange=()=>{
    const hide=$('type').value!=='custom'
    $('customFields').disabled=$('customFields').hidden=hide
    $('extraName').required=!hide
  }
  $('type').onchange()
  function updateChineseSettings(){
    const cn=plan.find(x=>x.kind==='mandarin')
    $('cnLength').innerHTML=mandarinOptions(cnLength)
    $('cnWindow').textContent=cn?
      clock(cn.start)+'–'+clock(cn.end)+' · после остальных занятий. На другие даты по умолчанию 30 минут.':
      'Сегодня без китайского. На другие даты по умолчанию 30 минут.'
  }
  function changeChinese(minutes){
    if(minutes===cnLength)return
    const persisted=setMandarinMinutes(date,minutes)
    render()
    save()
    if(!persisted) {
      const notice=$('cnStatus')||$('cnWindow')
      notice.textContent='Выбор доступен только в этой вкладке.'
    }
  }
  function durationChanged(event){
    if(date&&event.key===mandarinKey(date)&&mandarinMinutes(date)!==cnLength){render();save()}
  }
  window.addEventListener('storage',durationChanged)
  $('cnLength').onchange=event=>changeChinese(Number(event.target.value))
  function settings(){
    $('mode').value=ws.mode
    $('weekBox').hidden=ws.mode!=='calendar'
    $('week').selectedIndex=ws.week
    $('extras').innerHTML=ws.extra.filter(x=>x.when===date||x.when.length<10).map(x=>
      '<div class="added"><span>'+e(x.title)+' · '+x.min+' мин · '+e(x.when===date?'сегодня':({work:'будни',all:'ежедневно'}[x.when]||['Пн','Вт','Ср','Чт','Пт','Сб','Вс'][+x.when]))+'</span>'+
      '<button class="quiet" data-toggle="'+e(x.key)+'">'+(x.disabled?'Включить':'Выключить')+'</button>'+
      '<button class="quiet" data-remove="'+e(x.key)+'">Убрать</button></div>').join('')
    for(const b of $('extras').querySelectorAll('[data-toggle]'))b.onclick=()=>{
      const x=ws.extra.find(x=>x.key===b.dataset.toggle)
      x.disabled=!x.disabled;save();render();settings()
    }
    for(const b of $('extras').querySelectorAll('[data-remove]'))b.onclick=()=>{
      ws.extra=ws.extra.filter(x=>x.key!==b.dataset.remove);save();render();settings()
    }
    $('personalLinks').innerHTML=Object.entries(linkLabels).map(([k,label])=>
      '<label>'+e(label)+'<input type="url" maxlength="600" placeholder="https://" data-url="'+k+'" value="'+e(source()[k]||'')+'"></label>').join('')
    for(const input of $('personalLinks').querySelectorAll('input')){
      input.oninput=()=>input.setCustomValidity('')
      input.onchange=()=>{
        const raw=input.value.trim()
        if(raw&&!safeUrl(raw)){input.setCustomValidity('Нужна обычная ссылка https://');input.reportValidity();return}
        if(raw)ws.links[input.dataset.url]=safeUrl(raw)
        else delete ws.links[input.dataset.url]
        save()
      }
    }
  }
  $('mode').onchange=()=>{
    ws.mode=$('mode').value
    if(ws.mode==='calendar')ws.week=chooseWeek()
    d.focus=null;d.timer=null
    save();render();settings()
    if(ws.mode==='own')$('addBlock').open=true
  }
  $('week').onchange=()=>{
    ws.week=$('week').selectedIndex
    try{localStorage.setItem('scheduleMode',ws.week);dispatchEvent(new CustomEvent('de-saved',{detail:'calendar'}))}catch{}
    d.focus=null;d.timer=null;save();render()
  }
  $('extraForm').onsubmit=event=>{
    event.preventDefault()
    const kind=$('type').value,raw=$('extraUrl').value.trim()
    if(kind==='custom'&&(!$('extraName').value.trim()||(raw&&!safeUrl(raw)))){
      const input=$(!$('extraName').value.trim()?'extraName':'extraUrl')
      input.setCustomValidity(input.id==='extraName'?'Укажи название':'Нужна ссылка https://')
      input.oninput=()=>input.setCustomValidity('')
      input.reportValidity();return
    }
    const when=$('frequency').value
    add(kind,false,{when:when==='once'?date:when,min:+$('minutes').value,
      ...kind==='custom'?{title:$('extraName').value.trim(),url:safeUrl(raw),task:$('extraTask').value.trim()}:{} })
    $('extraForm').reset();$('type').onchange();$('overview').click()
  }
  $('quick').innerHTML='<button data-now="mandarin">Китайский</button>'+list.filter(k=>!['custom','rest','lunch'].includes(k)).map(k=>'<button data-now="'+k+'">'+e(names[k])+'</button>').join('')
  for(const b of $('quick').querySelectorAll('button'))b.onclick=()=>jumpKind(b.dataset.now)
  const title=(k,t)=>'<p class="kicker">'+e(k)+'</p><h2>'+e(t)+'</h2>'
  const noteField=(key,caption='На чём остановился и с чего продолжить')=>
    '<label for="stopNote">'+e(caption)+'</label><textarea rows="2" id="stopNote" maxlength="1200" placeholder="Можно оставить пустым">'+e(ws.notes[key]||'')+'</textarea>'
  function openProjectStep(step){
    selectProjectStep(state,step,route)
    if(block?.kind==='pc')commit()
    else jumpKind('pc')
  }
  function projectStartLink(current,id){
    return current&&typeof current.key==='number'&&!ws.pcIntro?.done.length&&current.group===route.sessions[0].group?
      '<button class="wide pcIntro" id="'+id+'">Открыть начало проекта · папка и CSV</button>':''
  }
  function drawPC(){
    const {session,current:pc,remaining,next}=projectPosition(state,route)
    if(!pc){
      $('stage').innerHTML=title('Практика на ПК','Все шаги пройдены')+p('Повторить любой шаг можно в разделе «Практика на ПК».')+buttons(e,'doneBlock','Дальше')
      return
    }
    const {steps,goal}=session, pos=steps.indexOf(pc)
    const count=steps.length-remaining.length
    const checked=isChecked(ws,pc)
    const noteKey='project:'+pc.group
    const address=projectAddress(pc,ws.links)
    const needsLink=pc.step&&!address.includes('#')
    const time=block.min===60?'Цель на час':'Цель на '+block.min+' мин'
    const resumeAt=checked?next:pc
    const checklist=steps.map((s,i)=>{
      const done=isChecked(ws,s), active=s===pc
      return '<li class="pcRow'+(active?' active':'')+(done?' checked':'')+'">'+
        '<input type="checkbox" data-check="'+i+'" aria-label="'+e(s.title)+'"'+(done?' checked':'')+'>'+
        '<button data-step="'+i+'"'+(active?' aria-current="step"':'')+'><span>'+e(s.title)+'</span>'+
        (active&&!done?'<small>Сейчас</small>':'')+'</button></li>'
    }).join('')
    const {task,command,terminal}=projectInstructions(pc,ws.pcShell==='powershell')
    const details='<div class="pcDetail"><h3 tabindex="-1" id="stepHeading">'+(pos+1)+'. '+e(pc.title)+'</h3>'+
      p(task)+(terminal?'<div class="pcShell">'+terminal+'<button type="button" id="switchShell" class="quiet">Показать для '+
        (ws.pcShell==='powershell'?'Ubuntu / WSL':'PowerShell')+'</button></div>':'')+(command?code(command):'')+
      link(address,needsLink?'Выбрать проект в SQLka':'Открыть шаг в SQLka')+
      (pc.step&&(needsLink||ws.links[pc.group])?fold('Настроить прямую ссылку на шаг',p('Вставь адрес открытого проекта SQLka. Номер проекта сохранится для остальных шагов.')+
        '<input type="url" id="projectAddress" aria-label="Адрес открытого проекта" placeholder="https://sqlka.ru/projects#project=…"><button id="projectSave">Применить</button><p id="projectMessage" role="status"></p>'):'')+
      (pc.check?'<p class="pcCheck"><b>Что проверить</b>'+e(pc.check)+'</p>':'')+
      (checked?(remaining.length?buttons(e,'pcResume','Вернуться к невыполненному шагу'):''):
        buttons(e,'taskDone',remaining.length===1?'Отметить последний шаг':'Готово · следующий шаг'))+'</div>'
    exercise={title:pc.title,context:pc.project+' · '+goal,task,code:command}
    $('stage').innerHTML=title(pc.project+' · Этап '+session.stage,session.name)+
      '<p class="pcGoal"><b>'+time+'</b> '+e(goal)+'</p>'+
      projectStartLink(pc,'pcIntro')+
      '<div class="pcHead"><b>План занятия</b><span role="status">'+count+' из '+steps.length+'</span></div>'+
      '<ol id="pcList">'+checklist+'</ol>'+
      (!remaining.length?'<div class="result"><strong>Цель достигнута</strong>'+p(next?'Дальше · '+next.title:'Все шаги проектов пройдены.')+
        (next?buttons(e,'pcNext','Продолжить занятие'):'')+'</div>':'')+
      (remaining.length?details:fold('Повторить шаг · '+pc.title,details))+
      noteField(noteKey,'На чём остановился и с чего продолжить')+
      (resumeAt?'<p class="footline">Место продолжения · '+e(resumeAt.title)+'</p>':'')+
      '<button class="wide" id="keepProject">Закончить занятие и сохранить место</button>'
    watch('stopNote',ws.notes,noteKey)
    if($('pcIntro'))$('pcIntro').onclick=()=>openProjectStep(route.steps[0])
    if($('pcResume'))$('pcResume').onclick=()=>openProjectStep(next)
    if($('pcNext'))$('pcNext').onclick=()=>openProjectStep(next)
    if($('switchShell'))$('switchShell').onclick=()=>{
      ws.pcShell=ws.pcShell==='powershell'?'wsl':'powershell'
      save();render()
      const panel=$('switchShell').closest('details')
      if(panel)panel.open=true
      $('switchShell').focus({preventScroll:true})
    }
    if($('projectSave'))$('projectSave').onclick=()=>{
      try{
        const url=new URL($('projectAddress').value), id=new URLSearchParams(url.hash.slice(1)).get('project')
        if(url.origin!=='https://sqlka.ru'||!/^\/projects\/?$/.test(url.pathname)||!/^\d+$/.test(id))throw Error()
        ws.links[pc.group]=id;save();render()
      }catch{$('projectMessage').textContent='Нужна ссылка SQLka на открытый проект с #project= и его номером.'}
    }
    function toggle(i,focusRow){
      toggleProjectStep(state,route,steps[i])
      save();render()
      const target=focusRow?$('pcList').querySelector('[data-check="'+i+'"]'):$('pcNext')||$('taskDone')||$('keepProject')
      target.focus({preventScroll:true})
      if(!focusRow)$('pcList').scrollIntoView({block:'start'})
    }
    for(const box of $('pcList').querySelectorAll('input'))box.onchange=()=>toggle(+box.dataset.check,true)
    for(const row of $('pcList').querySelectorAll('button'))row.onclick=()=>{
      selectProjectStep(state,steps[+row.dataset.step],route)
      save();render()
      const heading=$('stepHeading')
      const panel=heading.closest('details')
      if(panel)panel.open=true
      heading.focus()
    }
    if($('taskDone'))$('taskDone').onclick=()=>toggle(pos,false)
    $('keepProject').onclick=()=>{
      selectProjectStep(state,resumeAt,route)
      finish()
    }
  }
  function projects(){
    const {current,done}=projectPosition(state,route)
    $('desk').querySelector('summary').textContent='Практика на ПК · '+done+' из '+route.steps.length
    $('pcTask').innerHTML=p(current?current.project+' · '+current.title:'Все шаги пройдены')+projectStartLink(current,'deskIntro')+
      '<label for="pcSelect">Продолжить с шага</label><select id="pcSelect">'+route.sessions.map(s=>
        '<optgroup label="'+e(s.project+' · '+s.name)+'">'+s.steps.map(x=>
          option(e,x.key,(isChecked(ws,x)?'✓ ':'')+x.title)).join('')+'</optgroup>').join('')+'</select>'+
      buttons(e,'pcStart','Открыть этот шаг')+p('Галочки и место остановки сохраняются в DE-learn. Отметки в SQLka остаются прежними.')
    if($('deskIntro'))$('deskIntro').onclick=()=>openProjectStep(route.steps[0])
    $('pcSelect').selectedIndex=Math.max(0,route.steps.indexOf(current))
    $('pcStart').onclick=()=>openProjectStep(route.steps[$('pcSelect').selectedIndex])
    $('pcStart').disabled=!route.steps.length
  }

  function lab(kind){
    const labs=kind==='python'?data.labs:[...catalog().values()].filter(c=>c.id.startsWith('sql-')&&c.practice?.answer)
    if(!labs.length){$('stage').innerHTML=title('Практика','Не удалось загрузить задания')+p('Нажми «Обновить темы» под занятием или пропусти этот шаг.')+buttons(e,'doneBlock','Дальше');return}
    const pos=(ws.lab[kind]||0)%labs.length, c=labs[pos], q=c.practice||c
    exercise={title:c.title,context:c.context,visual:q.visual,question:q.question,code:q.setup||q.example}
    const draft='draft:'+c.id
    const sql=kind==='sql'&&sqlTasks.get(c.id)
    if(sql){
      exercise=sqlExercise(sql)
      const ui={e,table,fold,code}
      $('stage').innerHTML=title(names[kind]+' · '+(pos+1)+' из '+labs.length,sql.title)+
        sqlHTML(c.id,ws.notes[draft],ui)+
        '<button class="primary" id="labDone" data-sql-next hidden>Завершить задание →</button>'+
        '<button class="tip" id="labKeep">Сохранить и продолжить в другой раз</button>'
      bindSQL($('stage'),c.id,{...ui,ws,draft:ws.notes,key:draft,save})
      $('labDone').onclick=()=>{if(ws.notes['checked:'+draft]){ws.lab.sql=pos+1;finish()}}
      $('labKeep').onclick=()=>finish(true)
      return
    }
    $('stage').innerHTML=title(names[kind]+' · '+(pos+1)+' из '+labs.length,c.title)+
      p(c.context)+(c.practice?p(q.setup):table(q.visual))+
      (c.practice?fold('Открыть пример и исходные данные',code(q.example)):code(q.example))+
      '<h3>'+e(q.question)+'</h3><textarea rows="5" id="tryCode" spellcheck="false" maxlength="4500" placeholder="Твоё решение" aria-label="Твоё решение">'+e(ws.notes[draft]||'')+'</textarea>'+
      '<p class="footline">Черновик сохраняется. Сравни логику с образцом, код здесь не запускается.</p>'+
      fold('Подсказка',p(q.hint))+fold('Сверить с решением',code(q.answer)+p(q.explanation)+diagram(q)+snapshot(q.after))+
      (kind==='python'?fold('На собеседовании',p(c.interview.question)+p(c.interview.answer)):'')+
      buttons(e,'labDone','Сверил решение · дальше')+'<button class="tip" id="labKeep">Повторить в следующий раз</button>'
    watch('tryCode',ws.notes,draft)
    $('labDone').onclick=()=>{ws.lab[kind]=pos+1;finish()}
    $('labKeep').onclick=()=>finish()
  }
  function mock(){
    const subject=block.subject||'Базы данных'
    const rounds=new Map(['Базы данных','SQL','Python'].flatMap(k=>[...interviewRounds(catalog(),k,data.labs)]))
    const group='mock:'+block.key
    $('stage').innerHTML=title('Мок · '+subject,'Ответь на вопросы')+
      p('Пройди один раунд в боте по теме «'+(subject==='Базы данных'?'Теория БД':subject)+'».')+
      link(source().mock,'Перейти к боту в Telegram')+
      fold('Потренироваться здесь без бота','<label for="round">Выбери подборку</label><select id="round">'+
        [...rounds].map(([name,items])=>option(e,name,name+' · '+items.length)).join('')+'</select><div id="oral"></div>')+
      mockForm(d.inputs[group]??'',d.inputs[group+':hard']??'',e)
    const select=$('round')
    select.value=rounds.has(ws.lab['set:'+subject])?ws.lab['set:'+subject]:subject
    if(!select.value)select.selectedIndex=0
    function showQuestion(){
      const name=select.value, questions=rounds.get(name)
      if(!questions){$('oral').textContent='Обнови темы справочника.';return}
      const key='mock:'+name, index=(ws.lab[key]||0)%questions.length, q=questions[index]
      const examples=(q.examples||[]).filter(x=>x.code).map(x=>
        (x.title?p(x.title):'')+(x.setup?p(x.setup):'')+code(x.code)+(x.result?p(x.result):'')).join('')
      $('oral').innerHTML='<p class="footline">Вопрос '+(index+1)+' из '+questions.length+' · ответь вслух</p>'+
        p(q.question)+fold('Сверить ответ',p(q.answer)+diagram(q)+(q.note?p(q.note):'')+examples)+
        '<button id="nextOral">'+(index+1===questions.length?'Ещё раз с начала':'Следующий вопрос')+' →</button>'
      $('nextOral').onclick=()=>{ws.lab[key]=(index+1)%questions.length;save();showQuestion()}
    }
    select.onchange=()=>{ws.lab['set:'+subject]=select.value;save();showQuestion()}
    showQuestion()
    bindMockForm($('stage'),ws,d,group,date,save,finish,e)
  }
  function errors(){
    const hard=d.inputs[d.lastMock+':hard']
    const mistakes=(state.log[date]?.items||[]).filter(r=>r.mark<2).map(row=>{
      const q=tasks.get(row.id)||catalog().get(row.id.slice(5))
      if(!q)return ''
      const options=q.today?.options||q.options
      const inputs=(q.context&&!q.today?p(q.context):'')+snapshot(q.before)+(Array.isArray(q.visual)?table(q.visual):'')+
        (q.code?code(q.code):'')+(q.rule?p(q.rule):'')
      const choices=options?'<ul>'+options.map(v=>'<li>'+e(v)+'</li>').join('')+'</ul>':
        q.parts?code(orderOf(q,state.sessions).map(i=>q.parts[i]).join('\n')):''
      const solution=p(q.explain||q.answer)+snapshot(q.after)+diagram(q.today?.visual?q.today:q)+
        (q.parts?code(q.parts.join('\n')):'')
      return fold(q.title,inputs+p(q.question)+choices+fold('Показать разбор',solution))
    }).filter(Boolean).slice(0,3)
    $('stage').innerHTML=title('Работа над ошибками','Объясни одно решение')+
      (hard?'<div class="note">'+e(hard)+'</div>':'')+
      '<div id="mockInReview" hidden></div>'+
      (ws.mockReviews?.length?'':p(hard||mistakes.length?'Попробуй ответить ещё раз. Затем сравни с разбором и сформулируй одно правило своими словами.':'Пока ошибок нет. Объясни одно задание без подсказки. Измени одно число и проверь, что изменится в ответе.'))+
      mistakes.join('')+
      '<label for="reflection">Что я упустил и как проверю себя</label><textarea id="reflection" rows="3" maxlength="1100">'+e(d.inputs['fix:'+block.key]||'')+'</textarea>'+
      buttons(e,'doneBlock','Разбор готов')
    watch('reflection',d.inputs,'fix:'+block.key)
  }
  function material(){
    const k=block.kind, text=block.task||instructions[k]||'Открой материал и выполни один шаг.'
    const address=block.url||source()[k]
    const topicKey='mentor:'+block.key
    $('stage').innerHTML=title(pause(k)?'Отдых':names[k],k==='mentor'?'Разбери одну тему':block.title)+p(text)+
      link(address,k==='mentor'?'Открыть курс ментора':'Открыть материал')+
      (k==='mentor'?'<form id="mentorRequest"><label for="mentorTopic">Какую тему открыл у ментора?</label>'+
        '<input id="mentorTopic" placeholder="Например, витрины данных" aria-describedby="chatStatus" value="'+e(d.inputs[topicKey]||'')+'">'+
        '<button type="submit" class="wide">Скопировать запрос на разбор этой темы</button>'+
        '<p role="status" id="chatStatus"></p></form>':'')+
      (pause(k)?'':noteField(k==='custom'?block.key:k))+
      buttons(e,'doneBlock',pause(k)?'Я отдохнул · дальше':'Готово · дальше')
    if($('stopNote'))watch('stopNote',ws.notes,k==='custom'?block.key:k)
    if(k==='mentor')watch('mentorTopic',d.inputs,topicKey)
  }
  let audioLibrary
  async function audio(){
    const key='de-listen-v1'
    const current=block
    $('stage').innerHTML=title(names.audio,'Выбери одну идею')+
      p('Прослушай предложенный отрывок. Сформулируй одну идею, которую можно проверить на практике.')+
      '<div id="episode" role="status">Подбираю выпуск…</div>'+link('https://avaricej.github.io/DE-learn/listen/','Вся аудиотека')+
      noteField('audio','Одна полезная идея')+buttons(e,'doneBlock','Закончить занятие')
    watch('stopNote',ws.notes,'audio')
    const el=$('episode')
    try{
      audioLibrary??=await readLibrary()
      if(current!==block||!el.isConnected)return
      function played(){
        try{
          const items=JSON.parse(localStorage.getItem(key)||'[]')
          return new Set([...(localStorage.getItem(key+'-initialized')?[]:[1,2,3,4,5]),...items])
        }catch{return new Set()}
      }
      const seen=played()
      const row=audioLibrary.find(r=>!seen.has(r[0]))
      if(!row){el.textContent='В этой подборке всё прослушано. Для повторения открой аудиотеку.';return}
      const [n,id,,,,,name,who,benefit,,range]=row
      const at=range?range.split('–')[0].split(':').reduce((v,s)=>v*60+Number(s),0):0
      el.innerHTML='<div class="note"><b>'+e(name)+'</b>'+e(who)+' · '+e(range||'Целиком')+p(benefit)+'</div>'+
        link('https://www.youtube.com/watch?v='+encodeURIComponent(id)+(at?'&t='+at+'s':''),'Слушать на YouTube')+
        '<button id="heard" class="quiet">Отметить выпуск прослушанным</button>'
      $('heard').onclick=()=>{
        const now=played();now.add(n)
        try{localStorage.setItem(key,JSON.stringify([...now]));localStorage.setItem(key+'-initialized','1');dispatchEvent(new CustomEvent('de-saved',{detail:'listen'}));$('heard').textContent='✓ Отмечено в аудиотеке';$('heard').disabled=true}
        catch{$('heard').textContent='Нет доступа к хранилищу'}
      }
    }catch{if(el.isConnected)el.textContent='Подборку не удалось загрузить. Открой аудиотеку по ссылке.'}
  }
  function report(){
    const done=plan.filter(x=>!pause(x.kind)&&d.done.includes(x.key))
    const s=tally(state.log,date)
    const skip=plan.filter(x=>!pause(x.kind)&&d.skip.includes(x.key))
    $('stage').innerHTML=title('Итоги дня',!plan.length?'Свободный день':skip.length?'На сегодня всё':'План выполнен')+
      '<div class="result"><b>Занятий завершено · '+done.length+'</b>'+
      (s.total?'Ответов — '+s.total+' · самостоятельно — '+s.solo+' · с подсказкой — '+s.help+' · ошибок — '+s.miss:'Сегодня пока нет ответов с оценкой.')+'</div>'+
      (skip.length?p('Можно вернуться к пропущенным шагам через план или продолжить завтра.'):'')+
      p('Можно закончить на сегодня или выбрать свободную практику ниже.')
  }
  function draw(){
    exercise=null
    if(!block)return report()
    const k=block.kind
    if(k==='pc')drawPC()
    else if(['sql','python'].includes(k))lab(k)
    else if(k==='mock')mock()
    else if(k==='errors')errors()
    else if(k==='english')drawEnglish({pack:data.english,ws,date,day:d,block,personal:source().english,
      save,finish,refresh:render,escape:e,link})
    else if(k==='mandarin')drawMandarin({stage:$('stage'),ws,day:d,date,minutes:block.min,
      otherMinutes:block.start-plan[0].start,save,finish,practice,change:changeChinese,escape:e})
    else if(k==='audio')audio()
    else if(k==='topic'||k==='drill'){
      $('stage').innerHTML=title(names[k],catalog().size?'На сегодня всё повторили':'Справочник пока недоступен')+
        p(catalog().size?'Следующие карточки появятся по мере повторения. Любую можно открыть вручную.':'Повтори загрузку в разделе «КУРС» или перейди к следующему шагу.')+buttons(e,'doneBlock','Дальше')
    }else material()
    if($('doneBlock'))$('doneBlock').onclick=()=>finish()
  }
  function summary(){
    const inline=$('mockInReview'),queue=$('mockQueue')
    if(inline){queue.hidden=true;queue.replaceChildren()}
    drawReviews(inline||queue,ws,date,save,e,!!inline)
    const body=$('historyBody')
    const days=Object.keys(ws.days).sort().reverse().slice(0,7)
    const notes=days.map(key=>{
      const row=ws.days[key]
      const inputs=Object.entries(row.inputs).filter(([,v])=>v&&v!=='started')
      const list=inputs.map(([k,v])=>p((k.startsWith('mentor:')?'Тема ментора':k.startsWith('fix:')?'Разбор':k.endsWith(':hard')?'Сложный вопрос':'Мок')+' · '+v)).join('')
      const recordings=[row.previousEnglish,row.english].filter(Boolean)
      const practice=recordings.map(en=>p('Английский · '+savedTitle(data.english,en)+
        (en.finished?' · готово':' · не закончено'))+(en.rating!=null?p('На слух · '+ratingText[en.rating]):'')+
        (en.written?p('Ответ · '+en.written):'')+
        (en.phrase?p(en.phrase):'')+(en.bookmark?p(en.bookmark):'')+
        (en.sceneWork?.written?p('Пересказ · '+en.sceneWork.written):'')).join('')
      const cn=row.mandarin
      const chinese=cn&&(cn.note||cn.minutes||cn.lesson)?p('Китайский'+
        (cn.lesson?' · урок '+cn.lesson+' · выполнено шагов '+cn.step+'/5':'')+(cn.minutes?' · план '+cn.minutes+' мин':'')+
        (row.done.includes('mandarin1')?' · готово':row.skip.includes('mandarin1')?' · пропуск':' · в процессе')+
        (cn.note?' · '+cn.note:'')):''
      return fold(key+' · шагов с перерывами — '+row.done.length,list+practice+chinese)
    }).join('')
    const current=d.inputs[d.lastMock]
    body.insertAdjacentHTML('beforeend',p('Проекты · '+projectPosition(state,route).done+' из '+route.steps.length+' шагов. '+(current?'Последний мок · '+current+' / 10.':''))+notes)
  }
  return {startDay,bar,closePanels,finish,lessonDone,draw,projects,summary,jumpKind,
    dispose(){clearInterval(interval);window.removeEventListener('storage',durationChanged)},
    get exercise(){return exercise},
    get block(){return block},
    get studying(){return block?.kind==='topic'||block?.kind==='drill'},
    get completedTime(){
      let ms=0,estimate=false
      for(const x of plan)if(!pause(x.kind)&&d.done.includes(x.key)){
        if(d.spent?.[x.key]!=null)ms+=d.spent[x.key]
        else {ms+=x.min*60000;estimate=true}
      }
      return {ms,estimate}
    },
    holdTimer(){
      const t=d.timer
      if(!t?.until||t.key!==block?.key||t.until<=Date.now())return
      t.left=t.until-Date.now()
      delete t.until
      timer();save()
      return ()=>{
        if(d.timer!==t||block?.key!==t.key||t.until)return
        t.until=Date.now()+t.left
        delete t.left
        timer();save()
      }
    },
    get progress(){return progress(d,plan)}}
}
