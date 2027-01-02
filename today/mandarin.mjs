import {mandarinOptions,mandarinChoices} from '../calendar/mandarin.mjs?v=1'
import {lessons,sections,quizzes} from './mandarin-course.mjs?v=1'

const stages=['На слух','Разбери фразу','Ответь вслух','Прочитай и набери','Без подсказки']
const total=stages.length
const lesson=n=>lessons[n-1]
const known=n=>Number.isSafeInteger(n)&&n>0&&n<=lessons.length
const object=x=>x&&typeof x==='object'&&!Array.isArray(x)
const stepOK=n=>Number.isInteger(n)&&n>=0&&n<=total
export const validRoute=r=>r==null||!!(object(r)&&known(r.current)&&object(r.steps)&&
  Object.entries(r.steps).every(([k,n])=>known(+k)&&String(+k)===k&&stepOK(n)))
export function validMandarin(entry){
  return entry==null||!!(object(entry)&&(entry.note==null||typeof entry.note==='string')&&
    (entry.minutes==null||(Number.isSafeInteger(entry.minutes)&&entry.minutes>0&&entry.minutes<=240))&&
    (entry.lesson==null||known(entry.lesson))&&(entry.step==null||stepOK(entry.step)))
}
export function position(ws,n=ws.mandarinRoute?.current||1){
  const steps=ws.mandarinRoute?.steps||{}
  const done=lessons.filter(x=>steps[x.number]===total).length
  const next=[...lessons.slice(n),...lessons.slice(0,n-1)].find(x=>steps[x.number]!==total)
  return {unit:lesson(n),step:steps[n]||0,done,next:next?.number}
}
// A selected lesson and the number of confirmed actions in each lesson survive date changes.
// Viewing the map, finishing a calendar block and free practice never call this function.
export function setPosition(ws,n,step){
  if(!known(n)||(step!==undefined&&!stepOK(step)))return false
  const r=ws.mandarinRoute??={current:1,steps:{}}
  r.current=n
  if(step!==undefined){
    r.steps[n]=step
    if(step===total)r.current=position(ws,n).next||n
  }
  return true
}
const task=(u,step)=>[
  'Выбери Slow и нажми ▶. '+u.listen,
  'Прочитай фразу вслух. Закрой образец и вспомни её смысл. '+u.model.join(' · '),
  u.say, 'Набери «'+u.han+'» ('+u.pinyin+', '+u.meaning+').',u.check
][step]
const pace=m=>m<=10?'Одно действие. Остальное оставь на следующий раз.':
  m<30?'Одна реплика и одно слово для чтения.':
  m===45?'30 минут на урок, 5 на перерыв, ещё 10 на диалог и сообщение.':
  '5 минут на разогрев, 7 на слух, 10 на диалог, 5 на набор и 3 на проверку.'
export function mandarinPrompt(minutes,otherMinutes,{unit=lesson(1),step=0,extra=false}={}){
  const detail=extra?'Дополнительная практика. Не передвигай основной урок в журнале CN.':
    'Учитывай место остановки в журнале CN. Если оно отличается от карты, начни с незавершённого действия в журнале.'
  return ['Сегодня на китайский у меня '+minutes+' мин.'+(otherMinutes?' Остальной план с перерывами занимает '+otherMinutes+' мин.':''),
    detail,'Урок '+unit.number+' из '+lessons.length+' «'+unit.title+'».',
    extra?extraSteps(unit)[step].text:'Шаг '+(step+1)+' · '+stages[step]+'. '+task(unit,step),
    !extra&&step===0?'Не называй ответ до моей попытки. Запись '+unit.url:'',
    pace(minutes),'Давай по одному действию и дождись ответа. В конце назови следующий шаг.'].filter(Boolean).join(' ')
}
const button=(action,text,value='',cls='')=>'<button type="button" data-cn="'+action+'" data-n="'+value+'" class="'+cls+'">'+text+'</button>'
function routeMap(ws,n,extra=false){
  const {done}=position(ws),r=ws.mandarinRoute
  return '<details class="cnMap"><summary>Весь маршрут · '+done+' из '+lessons.length+' пройдено</summary>'+
    '<progress value="'+done+'" max="'+lessons.length+'" aria-label="Пройдено уроков"></progress>'+
    '<p>'+(extra?'Выбери тему упражнения. Позиция курса сохранится.':'Выбери урок, чтобы продолжать с него. У каждого сохраняется свой шаг.')+'</p>'+
    sections.map(([title,goal],i)=>{
      const group=lessons.filter(u=>u.section===i)
      const completed=group.filter(u=>r?.steps[u.number]===total).length
      return '<details class="cnGroup" '+(i===lesson(n).section?'open':'')+'><summary><span>'+title+'</span><small>'+completed+' / '+group.length+'</small></summary>'+
        '<p>'+goal+'</p>'+group.map(u=>{
          const at=r?.steps[u.number]||0
          const status=at===total?'✓ Пройден':u.number===(r?.current||1)?'Сейчас · '+(at+1)+'/5':at?'Шаг '+(at+1):''
          const label='<span>'+u.number+'. '+u.title+'</span><small>'+status+'</small>'
          return '<button type="button" '+(extra?'data-do="cnPick" data-value="':'data-cn="pick" data-n="')+
            u.number+'" '+(u.number===n?'aria-current="step"':'')+'>'+label+'</button>'
        }).join('')+'</details>'
    }).join('')+'</details>'
}
function model(u){
  const [han,pinyin,translation]=u.model
  return '<div class="cnModel"><strong lang="zh-Hans">'+han+'</strong><span>'+pinyin+'</span><p>'+translation+'</p></div>'
}
const hint=u=>'<details class="help"><summary>Нужна подсказка</summary>'+model(u)+'</details>'
const pinyinKeys=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\s]/g,'')
function typing(u){
  return '<p>Найди слово «'+u.meaning+'». На китайской клавиатуре Pinyin введи <b>'+pinyinKeys(u.pinyin)+'</b> и выбери знаки. Можно ввести чтение латиницей.</p>'+
    '<input class="cnEntry" aria-label="Иероглифы или пиньинь" autocomplete="off" autocapitalize="none" maxlength="50" placeholder="Твой ответ">'+
    button('check','Проверить ввод',u.number,'wide')+'<p class="cnResult" role="status"></p>'+
    '<details class="help"><summary>Посмотреть образец</summary><p lang="zh-Hans">'+u.han+' · '+u.pinyin+' · '+u.meaning+'</p></details>'
}
export function typingResult(u,value){
  const s=value.trim()
  if(!s)return 'Сначала введи слово.'
  if(s===u.han)return 'Знаки совпали · '+u.han+' ('+u.pinyin+') — '+u.meaning+'.'
  if(pinyinKeys(s.replace(/[0-5]/g,''))===pinyinKeys(u.pinyin))
    return 'Буквы совпали · '+u.pinyin+'. Тоны и иероглифы не проверены. Попробуй выбрать '+u.han+'.'
  return 'Пока не совпало. Проверь ввод или открой образец и попробуй ещё раз.'
}
export function bindTyping(root){
  const field=root.querySelector('.cnEntry')
  if(!field)return
  const result=root.querySelector('.cnResult'),btn=root.querySelector('[data-cn="check"]')
  btn.onclick=()=>{result.textContent=typingResult(lesson(+btn.dataset.n),field.value)}
  field.oninput=()=>{result.textContent=''}
  field.onkeydown=event=>{if(event.key==='Enter'&&!event.isComposing)btn.click()}
}
function dots(step,count=total){
  return '<div class="cnDots" aria-hidden="true">'+Array.from({length:count},(_,i)=>
    '<i class="'+(i<step?'past':i===step?'here':'')+'"></i>').join('')+'</div>'
}
function activity(u,i){
  if(i===0)return '<p>'+u.listen.replace(/\p{Script=Han}+/gu,'<b lang="zh-Hans">$&</b>')+'</p>'+
    '<a class="out" target="_blank" rel="noreferrer noopener" href="'+u.url+'">Открыть диалог · выбери Slow и нажми ▶ ↗</a>'+
    '<p class="footline">Не видно плеера или нет звука? Попроси в CN вариант для чтения.</p>'
  if(i===1)return model(u)+'<p>Произнеси фразу и объясни её смысл своими словами.</p>'+
    (u.number===2?'<a class="out" target="_blank" rel="noreferrer noopener" href="https://taotaomandarin.com/chinese-tones">Сравнить второй и третий тоны ↗</a>':'')
  if(i===3)return typing(u)
  return '<p>'+task(u,i)+'</p>'+hint(u)
}

export function drawMandarin({stage,ws,day,date,minutes,otherMinutes,save,change,finish,practice,escape:e}){
  const previous=Object.keys(ws.days).filter(k=>k<date&&ws.days[k].mandarin?.note?.trim()).sort().at(-1)
  const last=previous&&ws.days[previous].mandarin.note
  function draw(n,focus=false){
    const {unit:u,step,done,next}=position(ws,n)
    const complete=step===total
    const q=complete?'':mandarinPrompt(minutes,otherMinutes,{unit:u,step})
    const title=complete?'Урок завершён':'Шаг '+(step+1)+' из '+total+' · '+stages[step]
    stage.innerHTML='<div class="cnCourse"><div class="cnTop"><p class="kicker">Китайский · '+sections[u.section][0]+'</p>'+
      '<select id="cnMinutes" aria-label="Китайский сегодня">'+mandarinOptions(minutes)+'</select></div>'+
      '<h2 tabindex="-1">Урок '+u.number+' из '+lessons.length+' · '+u.title+'</h2>'+
      routeMap(ws,u.number)+dots(step)+
      '<h3>'+title+'</h3>'+
      (complete?
        '<p>'+(next?'Дальше · '+next+'. '+lesson(next).title:
          'Пройдены все '+done+' урока. В «Уроках» попроси новую сцену и проверку слуха, речи, чтения и письма для следующего цикла.')+'</p>'+
        (next?button('pick','Открыть следующий урок →',next,'wide'):'')+
        button('previous','Отменить отметку и вернуться к проверке',u.number,'quiet'):
        activity(u,step)+
        '<div class="cnControls">'+(step?button('previous','← Назад',u.number):'')+
        button('advance',step===total-1?'Получилось · завершить урок':'Сделано · дальше →',u.number,'primary')+'</div>'+
        '<p class="cnMeta">'+pace(minutes)+'</p>'+
        '<button type="button" class="wide" id="cnCopy">Скопировать шаг в «Уроки» · '+minutes+' мин</button>'+
        '<p class="footline" id="cnStatus" role="status"></p>'+
        '<details class="help" id="cnRequest"><summary>Текст запроса для CN</summary><textarea readonly aria-label="Запрос для урока" rows="5">'+e(q)+'</textarea>'+
        '<p>Вставь запрос в «Уроки». Карта хранится в «Сегодня», журнал CN ведётся отдельно.</p></details>')+
      button('practice','＋ Дополнительное задание по уроку '+u.number,u.number,'wide cnMore')+
      (last?'<div class="note"><b>В прошлый раз</b><p>'+e(last)+'</p></div>':'')+
      '<label for="cnNote">С чего продолжить? <small>Необязательно</small></label>'+
      '<textarea id="cnNote" rows="2" maxlength="600" placeholder="Что получилось, что ещё повторить">'+e(day.mandarin?.note||'')+'</textarea>'+
      '<p class="cnMeta">Шаг сохраняется после отметки. Заметка не попадает в запрос. Можно закончить сейчас и продолжить с этого места.</p>'+
      '<button type="button" class="'+(complete?'primary':'wide')+'" id="cnEnd">Завершить на сегодня · к плану</button></div>'
    const find=s=>stage.querySelector(s)
    find('#cnMinutes').onchange=ev=>change(+ev.target.value)
    find('#cnNote').oninput=ev=>{
      const row=day.mandarin??={}
      row.note=ev.target.value
      save()
    }
    find('#cnEnd').onclick=()=>finish()
    bindTyping(stage)
    if(q)find('#cnCopy').onclick=async()=>{
      const status=find('#cnStatus'),details=find('#cnRequest')
      try{
        await navigator.clipboard.writeText(q)
        status.textContent='Вставь запрос в «Уроки» проекта CN.'
      }catch{
        details.open=true
        details.querySelector('textarea').select()
        status.textContent='Скопируй выделенный текст вручную.'
      }
    }
    for(const b of stage.querySelectorAll('[data-cn]:not([data-cn="check"])'))b.onclick=()=>{
      const action=b.dataset.cn,id=+b.dataset.n
      if(action==='practice')return practice(id)
      if(action==='pick'){
        setPosition(ws,id)
      }else{
        const target=step+(action==='advance'?1:-1)
        if(!setPosition(ws,id,target))return
        Object.assign(day.mandarin??={},{lesson:id,step:target})
      }
      save()
      draw(id,true)
    }
    if(focus){
      find('h2').focus({preventScroll:true})
      stage.scrollIntoView({block:'start'})
    }
  }
  draw()
}

// Free sessions own their drafts. Only the initial lesson suggestion reads the course cursor.
const extraSteps=u=>[
  {name:'Новая ситуация',text:u.extra},
  {name:'Поменяйтесь ролями',text:'Ответь за второго участника. Разыграй этот разговор без образца. Ситуация та же. '+u.extra},
  {name:'Чтение и набор',text:task(u,3)}
]
const extraUnit=(a,ws)=>lesson(+a.id.split('-').at(-1))||position(ws).unit
export const cnQuiz=id=>typeof id==='string'&&id.startsWith('cn-quiz-')?quizzes.find(q=>q.id===id):undefined
export const validCnDraft=a=>a.kind!=='mandarin'||a.id.startsWith('set:')||
  ((!/^cn-(quiz|extra)-/.test(a.id)||/^cn-(quiz|extra)-[1-9]\d*$/.test(a.id)&&known(+a.id.split('-').at(-1)))&&
   (a.cnStep==null||Number.isInteger(a.cnStep)&&a.cnStep>=0&&a.cnStep<3)&&
   (a.minutes==null||mandarinChoices.includes(a.minutes)&&a.minutes>0))
export function extraPrompt(a,ws){
  return mandarinPrompt(a.minutes||15,0,{extra:true,unit:extraUnit(a,ws),step:a.cnStep||0})
}
export function extraCard(a,ws){
  const u=extraUnit(a,ws),i=a.cnStep||0,steps=extraSteps(u)
  return '<div class="cnCourse"><div class="cnTop"><p class="kicker">Практика · шаг '+(i+1)+' из 3</p>'+
    '<select id="freeMinutes" aria-label="Минуты дополнительной практики">'+mandarinChoices.filter(Boolean).map(n=>
      '<option value="'+n+'" '+(n===(a.minutes||15)?'selected':'')+'>'+n+' мин</option>').join('')+'</select></div>'+
    dots(i,3)+'<h3>'+steps[i].name+'</h3>'+
    (i===2?typing(u):'<p>'+steps[i].text+'</p>'+hint(u))+
    '<div class="cnControls">'+(i?'<button data-do="cnPrev">← Назад</button>':'')+
    (i<2?'<button class="primary" data-do="cnNext">Следующий шаг →</button>':'')+'</div>'+
    '<p class="cnMeta">Можно закончить после одного шага. Урок в плане останется на месте.</p></div>'
}
export function chinesePractice({f,state,leave,show,heading,button,picker,p,packs,begin,current,redraw}){
  function menu(value){
    leave()
    const ws=state.workspace
    const {unit:u}=position(ws,known(+value)?+value:undefined),n=u.number
    const previous=f.reviews[quizzes[n-1].id]
    const drafts=Object.values(f.drafts).filter(x=>x.kind==='mandarin'&&!x.id.startsWith('set:'))
    const saved=drafts.map(x=>button('resume','Продолжить · '+x.title,'wide freeResume','mandarin:'+x.id)).join('')
    const recent=f.recent.mandarin
    const lastDate=Object.keys(ws.days).filter(k=>ws.days[k].mandarin?.note?.trim()).sort().at(-1)
    const prior=recent?.note&&extraUnit(recent,ws).number===n?recent.note:
      n===(ws.mandarinRoute?.current||1)&&lastDate?ws.days[lastDate].mandarin.note:''
    const practiceCount=f.entries?.filter(x=>x.kind==='mandarin'&&x.lesson===String(n)).length||0
    show(heading('Китайский · дополнительная практика')+
      '<div class="cnCourse">'+p('Можно выбрать любой урок. Шаг курса, план на день и баллы не изменятся.')+saved+
      routeMap(ws,n,true)+'<p class="kicker">'+sections[u.section][0]+'</p><h3>Урок '+n+' · '+u.title+'</h3>'+
      p(sections[u.section][1])+
      (prior?'<div class="note"><b>Заметка для продолжения</b>'+p(prior)+'</div>':'')+
      (practiceCount?'<p class="cnMeta">Занятий по этому уроку в недавней истории · '+practiceCount+'</p>':'')+
      button('cnStart','Новая ситуация · три шага','primary',n)+
      button('cnQuiz',previous?'Повторить вопрос · '+['была ошибка','с подсказкой','верно'][previous.mark]:'Один вопрос с разбором','wide',n)+
      button('cnPack','Ещё задания по уроку через Codex','wide',n)+
      (n<lessons.length?button('cnPick','Следующая тема · '+lesson(n+1).title+' →','quiet',n+1):'')+'</div>'+picker())
  }
  function move(delta){
    const a=current()
    const i=(a.cnStep||0)+delta
    if(i>=0&&i<3){a.cnStep=i;redraw()}
  }
  const actions={
    cnPick:menu,cnPrev:()=>move(-1),cnNext:()=>move(1),
    cnStart:n=>begin({kind:'mandarin',id:'cn-extra-'+n,title:'Урок '+n+' · '+lesson(+n).title,minutes:15}),
    cnQuiz:n=>{
      const {id,title}=quizzes[+n-1]
      begin({kind:'mandarin',id,title})
    },
    cnPack:n=>{
      const u=lesson(+n)
      packs.library('mandarin','Урок '+n+' · '+u.title+'. '+u.extra,true)
    }
  }
  return {actions,menu,packFor:a=>actions.cnPack(extraUnit(a,state.workspace).number),
    after(a){
      const {number}=extraUnit(a,state.workspace)
      return button('cnPick','Ещё задания по уроку '+number,'wide',number)
    }
  }
}
