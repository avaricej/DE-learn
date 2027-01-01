import {openDevice,loginDevice,reconcile,wrapCode,unwrapCode} from './cloud-store.mjs?v=auto1'

import {readCalendar,parseCalendar,applyCalendar} from './calendar/preferences.mjs?v=1'

const pausedKey='de-cloud/paused-v1'
const deviceKey='de-cloud/device-v1'
const keys={today:'de-today-v1',listen:'de-listen-v1',calendar:'scheduleMode',
  business:'de-learn.business.v1',prompts:'de-prompt-limits-v1'}
const labels={today:'Сегодня',listen:'Аудиотека',calendar:'Календарь',business:'Бизнес-практикум',prompts:'Промпты'}
const messages={
  setup:'На сервере ещё не включён вход по паролю. Когда настройка завершится, нажми «Подключить автоматически».',
  later:'Слишком много попыток. Повтори через минуту.',
  login:'Сервер не подтвердил вход. Проверь настройку единого пароля.',
  denied:'Сервер отклонил доступ. Войди заново.',
  code:'Нужен полный код устройства из двух частей через точку.',
  size:'Прогресс больше лимита сервера. Сохрани файл на устройстве.',
  key:'Ключ не подходит к сохранению. Обе копии оставлены без изменений.',
  missing:'На сервере пропала ранее сохранённая версия. Проверь резервные копии.',
  changed:'Данные изменились. Повтори сверку.',
  data:'Не удалось проверить сохранение. Обнови страницу и сверь версии.',
  locked:'Код этого устройства не открылся. Подключи его заново.',
  storage:'Не удалось записать в браузер. Проверь свободное место.'
}
const failure=err=>messages[err.message]||'Нет связи с сервером. Изменения остались здесь. Повторим при подключении или входе.'
const ids=arr=>Array.isArray(arr)&&arr.every(i=>Number.isSafeInteger(i)&&i>0)
const promptFields=['seconds','size','cases','extra']
function describe(scope,raw){
  if(scope==='calendar')return parseCalendar(raw).description
  const data=JSON.parse(raw)
  if(scope==='listen'&&ids(data))return 'прослушано '+data.length
  if(scope==='business'&&ids(data.done)&&(data.current==null||Number.isInteger(data.current)))return 'готово '+data.done.length
  if(scope==='prompts'&&promptFields.every(k=>typeof data[k]==='string'))return 'настройки нагрузки'
  throw Error('data')
}
const displayTime=at=>new Date(at).toLocaleString('ru',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
const styles=':host{display:block;margin:10px 0;color:#184442;font:15px/1.5 system-ui,sans-serif}details{background:#f0f7f6;border-radius:12px;padding:10px 14px}summary{cursor:pointer;font-weight:600;overflow-wrap:anywhere}p{margin:9px 0}button,input{font:inherit;box-sizing:border-box;padding:9px 11px;border:1px solid #91b6af;border-radius:10px;background:white;color:inherit;min-height:42px}input{display:block;width:100%;margin:5px 0}button{margin:4px 6px 0 0;cursor:pointer}button:disabled{opacity:.6;cursor:default}.primary{color:#fff;background:#075749;border-color:#075749}.attention{background:#fff2d9;color:#60401b}section{border-top:1px solid #b6ceca;margin-top:10px;padding-top:8px}small{font-size:13px}'
function panel(host,primary){
  const root=host.attachShadow({mode:'open'})
  root.innerHTML='<style>'+styles+'</style><details><summary><span>Синхронизация</span> · <span id="status" role="status">на этом устройстве</span></summary>'+
    '<p id="message"></p><div id="diff"></div><div id="pair"><button id="resume" class="primary">Подключить автоматически</button>'+
    '<details id="manual"><summary>Резервный вход по коду</summary><p>Используй только при необходимости. Для обычного входа достаточно пароля.</p>'+
    '<label>Код устройства<input id="code" type="password" autocomplete="off" spellcheck="false" maxlength="150"></label>'+
    '<button class="primary" id="join">Подключить по коду</button></details></div><div id="controls"><button id="now">Синхронизировать</button>'+
    '<button id="leave">Отключить устройство</button></div><small>Сервер sync.sqlka.ru · автоматическая сверка после изменений и при возврате на страницу.</small></details>'
  const el=id=>root.getElementById(id)
  const outer=root.querySelector('details')
  el('controls').hidden=el('pair').hidden=true
  function connected(ok){
    el('controls').hidden=!ok
    el('pair').hidden=ok
    el('manual').hidden=!primary
  }
  function report(title,details,alert=false){
    outer.classList.toggle('attention',alert)
    el('status').textContent=title
    el('message').textContent=details
    if(alert)outer.open=true
  }
  function conflicts(rows,onResolve){
    el('diff').replaceChildren()
    for(const [scope,info] of rows){
      const line=document.createElement('section')
      const caption=document.createElement('b')
      caption.textContent=labels[scope]+' · версии отличаются'
      const text=document.createElement('p')
      text.textContent='На сервере · '+info.description+' · '+displayTime(info.at)+'. Выбери основную копию. Перед заменой можно сохранить свою.'
      line.append(caption,text)
      for(const [side,title] of [['remote','Взять с сервера'],['local','Оставить эту'],['download','Скачать свою копию']]){
        const button=document.createElement('button')
        button.textContent=title
        button.onclick=()=>onResolve(scope,{...info,side})
        line.append(button)
      }
      el('diff').append(line)
    }
  }
  return {el,connected,report,conflicts}
}

export async function mountSync({master,section,host,today,redraw,seed}){
  const primary=section==='today'
  let storage
  try{storage=window.localStorage;storage.getItem(deviceKey)}catch{return}
  const ui=panel(host,primary)
  let record,device,busy=false,timer,repeat=false,entering=false,stale=false,paused=false
  const issues=new Map(),problems=new Map()
  const scopes=primary?['calendar','listen','today','business','prompts']:[section]
  const changed=new Set()
  const current=()=>!stale&&!paused&&record===storage.getItem(deviceKey)&&!storage.getItem(pausedKey)
  const connected=()=>!!device&&current()
  const adapters=new Map(scopes.map(scope=>{
    const key=keys[scope]
    const read=()=>{
      const known=!!device&&storage.getItem(device.prefix+scope)!==null
      if(scope==='calendar')return readCalendar(storage,known)
      const raw=storage.getItem(key)
      // Listen and Business write default rows while rendering the very first page.
      // A seed must not block importing real progress on a new browser.
      return !known&&scope===section&&raw===seed?null:raw
    }
    const ready=()=>connected()&&(scope!=='today'||today.ready())
    const prepare=async raw=>{
      if(scope==='today')return today.prepare(raw)
      const description=describe(scope,raw)
      return {description,apply(){
        if(scope==='listen')storage.setItem(key+'-initialized','1')
        const value=scope==='calendar'?applyCalendar(storage,raw):raw
        if(scope!=='calendar')storage.setItem(key,raw)
        if(section===scope)redraw(value)
        else if(primary)today.refresh(scope)
      }}
    }
    return [scope,{scope,read,ready,prepare,connected}]
  }))
  function idle(){
    ui.connected(false)
    ui.report('выключено','В этом браузере прогресс сохраняется локально. Для подключения достаточно нажать кнопку ниже.')
  }
  function finish(){
    ui.conflicts(issues,resolve)
    if(issues.size)ui.report('выбери копию','Два устройства сохранили разные изменения. Автоматическая замена приостановлена для этих разделов.',true)
    else if(problems.size)ui.report('нужна проверка',[...problems].map(([k,v])=>labels[k]+' · '+v).join(' '),true)
    else if(changed.size)ui.report('сохраняю…','Подожди, пока появится «Готово».')
    else ui.report('готово · '+displayTime(Date.now()),'На другом устройстве введи тот же пароль или вернись в открытую вкладку. Если обе копии менялись, выбери нужную.')
  }
  function resolve(scope,choice){
    if(busy||!connected())return
    if(choice.side==='download'){
      const raw=adapters.get(scope).read()
      const file=scope==='today'?{deToday:raw}:JSON.parse(raw)
      const a=document.createElement('a')
      a.href=URL.createObjectURL(new Blob([JSON.stringify(file)],{type:'application/json'}))
      a.download='DE-learn-'+scope+'-local.json'
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
      return
    }
    const q=choice.side==='local'?'Заменить серверную копию данными этого устройства?':'Заменить данные этого устройства копией с сервера?'
    if(window.confirm(labels[scope]+'. '+q))run([scope],choice)
  }
  async function run(todo=scopes,choice=null){
    if(!connected())return
    if(busy){repeat=true;return}
    busy=true
    clearTimeout(timer)
    ui.el('now').disabled=ui.el('leave').disabled=true
    ui.report('сверяю…','Локальная копия остаётся на устройстве.')
    const list=new Set([...todo,...changed])
    for(const scope of list){
      if(!connected())break
      changed.delete(scope)
      const adapter=adapters.get(scope)
      try{
        if(!adapter.ready())throw Error('changed')
        const conflict=await reconcile(device,storage,adapter,todo[0]===scope?choice:null)
        if(conflict)issues.set(scope,conflict)
        else issues.delete(scope)
        problems.delete(scope)
      }catch(err){
        if(err.message==='denied'&&!record){
          device=null
          for(const s of scopes)changed.add(s)
          ui.connected(false)
          ui.report('нужен вход','Сеанс завершён. Нажми «Подключить автоматически». Прогресс сохранён здесь.',true)
          break
        }
        problems.set(scope,failure(err))
        if(['denied','response','key'].includes(err.message)||err.name==='TypeError'||err.name==='TimeoutError')break
      }
    }
    busy=false
    ui.el('now').disabled=ui.el('leave').disabled=false
    if(!connected())return
    finish()
    if(repeat){repeat=false;queue(null)}
  }
  function queue(scope,delay=850){
    if(!connected()||scope&&!adapters.has(scope))return
    if(scope)changed.add(scope)
    else for(const s of scopes)changed.add(s)
    if(scope&&!issues.size&&!problems.size)ui.report('сохраняю…','Подожди, пока появится «Готово».')
    clearTimeout(timer)
    timer=setTimeout(()=>run([...changed]),delay)
  }
  async function enter(){
    if(stale||entering||busy||paused||device)return
    entering=true
    ui.el('resume').disabled=ui.el('join').disabled=true
    ui.report('подключаю…','Открываю общий прогресс.')
    try{
      const candidate=record?await openDevice(await unwrapCode(master,record)):await loginDevice(master)
      if(!current())return
      device=candidate
      ui.connected(true)
      await run()
    }catch(err){
      if(stale)return
      device=null
      ui.connected(false)
      if(record){
        // Keep a broken legacy record until the owner explicitly disconnects.
        ui.connected(true)
        ui.el('now').disabled=true
        ui.report('нужна проверка',failure(Error('locked')),true)
      }else{
        ui.report('только здесь',failure(err),['login','key'].includes(err.message))
      }
    }finally{
      entering=false
      ui.el('resume').disabled=ui.el('join').disabled=false
    }
  }
  function resume(){
    paused=false
    storage.removeItem(pausedKey)
    ui.el('now').disabled=false
    return enter()
  }
  function wake(delay){
    if(stale||paused||document.hidden)return
    if(device)queue(null,delay)
    else if(!record&&!entering){clearTimeout(timer);timer=setTimeout(enter,delay)}
  }
  ui.el('resume').onclick=resume
  ui.el('now').onclick=()=>run()
  ui.el('leave').onclick=()=>{
    if(busy||!confirm('Отключить синхронизацию в этом браузере? Прогресс останется здесь и на сервере.'))return
    clearTimeout(timer)
    paused=true
    storage.setItem(pausedKey,'1')
    device=null
    if(record===storage.getItem(deviceKey))storage.removeItem(deviceKey)
    record=null
    issues.clear();problems.clear();ui.conflicts(issues,resolve);idle()
  }
  ui.el('join').onclick=async()=>{
    if(busy||entering||stale)return
    entering=true
    ui.el('resume').disabled=true
    const field=ui.el('code'),join=ui.el('join')
    join.disabled=true
    ui.report('проверяю код…','До проверки данные не отправляются.')
    try{
      const code=field.value.trim()
      const candidate=await openDevice(code)
      for(const section of ['today','calendar','listen','business','prompts']){
        if(await candidate.get(section))break
      }
      const sealed=await wrapCode(master,code)
      if(stale)return
      storage.setItem(deviceKey,sealed)
      record=sealed
      paused=false
      storage.removeItem(pausedKey)
      field.value=''
      device=candidate
      ui.connected(true)
      await run()
    }catch(err){ui.report('подключение не завершено',failure(err),true)}
    finally{entering=false;ui.el('resume').disabled=join.disabled=false}
  }
  addEventListener('storage',event=>{
    if(event.key===deviceKey||event.key===pausedKey||event.key===null){
      stale=true
      ui.el('resume').disabled=ui.el('join').disabled=ui.el('leave').disabled=ui.el('now').disabled=true
      device=null;clearTimeout(timer)
      ui.report('настройки изменились','Открой страницу заново.',true)
    }
  })
  addEventListener('online',()=>wake(100))
  addEventListener('focus',()=>wake(350))
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden)wake(200)
    else if(changed.size)run([...changed])
  })
  // Both the weekly selector and the lesson use one calendar version.
  if(primary||section==='calendar')document.addEventListener('change',event=>{
    if(['cnLength','cnMinutes'].includes(event.target.id))queue('calendar')
  },true)
  addEventListener('de-saved',event=>queue(event.detail))
  record=storage.getItem(deviceKey)
  paused=!!storage.getItem(pausedKey)
  if(paused){idle();return}
  await enter()
}

export function otherPage(master,section,redraw,seed){
  const host=document.createElement('div')
  const main=document.querySelector('main')
  if(!main)return
  main.prepend(host)
  if(section==='prompts'){
    const form=document.querySelector('form#limits')
    if(!form)return
    redraw=raw=>{
      const data=JSON.parse(raw)
      for(const k of promptFields)form.elements[k].value=data[k]
      form.dispatchEvent(new Event('input'))
    }
    const write=()=>{
      try{
        const values=Object.fromEntries(promptFields.map(k=>[k,form.elements[k].value]))
        localStorage.setItem(keys.prompts,JSON.stringify(values))
        dispatchEvent(new CustomEvent('de-saved',{detail:section}))
      }catch{}
    }
    try{
      const raw=localStorage.getItem(keys.prompts)
      if(raw)redraw(raw)
    }catch{}
    form.addEventListener('input',e=>{if(e.target!==form)write()})
    form.addEventListener('reset',()=>queueMicrotask(write))
  }
  if(section==='listen'||section==='calendar'){
    let previous
    try{previous=localStorage.getItem(keys[section])}catch{return}
    const detect=()=>setTimeout(()=>{
      const raw=localStorage.getItem(keys[section])
      if(raw===previous)return
      previous=raw
      dispatchEvent(new CustomEvent('de-saved',{detail:section}))
    },0)
    for(const name of ['change','submit','click'])document.addEventListener(name,detect,true)
    redraw=raw=>{
      previous=raw
      if(section==='listen')dispatchEvent(new StorageEvent('storage',{key:keys.listen,newValue:raw,storageArea:localStorage}))
      else{
        const select=document.getElementById('mode')
        select.selectedIndex=+raw
        select.dispatchEvent(new Event('change'))
      }
    }
  }
  return mountSync({master,section,host,redraw,seed})
}
