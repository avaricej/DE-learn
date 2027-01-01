import {openDevice,reconcile,wrapCode,unwrapCode} from './cloud-store.mjs?v=1'

import {readCalendar,parseCalendar,applyCalendar} from './calendar/preferences.mjs?v=1'

const deviceKey='de-cloud/device-v1'
const keys={today:'de-today-v1',listen:'de-listen-v1',calendar:'scheduleMode',
  business:'de-learn.business.v1',prompts:'de-prompt-limits-v1'}
const labels={today:'Сегодня',listen:'Аудиотека',calendar:'Календарь',business:'Бизнес-практикум',prompts:'Промпты'}
const messages={
  denied:'Сервер отклонил код. Проверь подключение устройства.',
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
const hint='Включи синхронизацию в «Сегодня» на каждом устройстве.'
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
    '<p id="message"></p><div id="diff"></div><div id="pair"><p>Вставь код для этого устройства из терминала сервера. Сохрани его в секрете. В браузере он хранится в зашифрованном виде.</p>'+
    '<label>Код устройства<input id="code" type="password" autocomplete="off" spellcheck="false" maxlength="150"></label>'+
    '<button class="primary" id="join">Подключить</button></div><div id="controls"><button id="now">Синхронизировать</button>'+
    '<button id="leave">Отключить устройство</button></div><small>Сервер sync.sqlka.ru · автоматическая сверка после изменений и при возврате на страницу.</small></details>'
  const el=id=>root.getElementById(id)
  const outer=root.querySelector('details')
  el('controls').hidden=el('pair').hidden=true
  function connected(ok){
    el('controls').hidden=!ok
    el('pair').hidden=ok||!primary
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

export async function mountSync({master,section,host,today,redraw}){
  const primary=section==='today'
  let storage
  try{storage=window.localStorage;if(!primary&&!storage.getItem(deviceKey))return}catch{return}
  const ui=panel(host,primary)
  let record,device,busy=false,timer,repeat=false
  const issues=new Map(),problems=new Map()
  const scopes=primary?['calendar','listen','today','business','prompts']:[section]
  const changed=new Set()
  const connected=()=>!!device&&record===storage.getItem(deviceKey)
  const adapters=new Map(scopes.map(scope=>{
    const key=keys[scope]
    const read=()=>scope==='calendar'
      ?readCalendar(storage,!!device&&storage.getItem(device.prefix+scope)!==null)
      :storage.getItem(key)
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
    ui.report('только здесь',primary?'Сначала подключи устройство с основным прогрессом, затем второе. Для каждого нужен свой код. В календарь входят длительность китайского и выходные, в «Сегодня» — отметки и заметки.':hint)
  }
  function finish(){
    ui.conflicts(issues,resolve)
    if(issues.size)ui.report('выбери копию','Два устройства сохранили разные изменения. Автоматическая замена приостановлена для этих разделов.',true)
    else if(problems.size)ui.report('нужна проверка',[...problems].map(([k,v])=>labels[k]+' · '+v).join(' '),true)
    else if(changed.size)ui.report('сохраняю…','Подожди, пока появится «Готово».')
    else ui.report('готово · '+displayTime(Date.now()),'Открой страницу на втором устройстве или вернись в её вкладку. Если обе копии менялись, выбери нужную.')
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
  ui.el('now').onclick=()=>run()
  ui.el('leave').onclick=()=>{
    if(busy||!confirm('Отключить синхронизацию в этом браузере? Прогресс останется здесь и на сервере.'))return
    clearTimeout(timer)
    device=null
    if(record===storage.getItem(deviceKey))storage.removeItem(deviceKey)
    issues.clear();problems.clear();ui.conflicts(issues,resolve);idle()
  }
  ui.el('join').onclick=async()=>{
    if(busy)return
    const field=ui.el('code'),join=ui.el('join')
    join.disabled=true
    ui.report('проверяю код…','До проверки данные не отправляются.')
    try{
      const code=field.value.trim()
      const candidate=await openDevice(code)
      for(const section of ['today','calendar','listen','business','prompts']){
        if(await candidate.get(section))break
      }
      record=await wrapCode(master,code)
      storage.setItem(deviceKey,record)
      field.value=''
      device=candidate
      ui.connected(true)
      await run()
    }catch(err){ui.report('подключение не завершено',failure(err),true)}
    finally{join.disabled=false}
  }
  addEventListener('storage',event=>{
    if(event.key===deviceKey||event.key===null){
      device=null;clearTimeout(timer)
      ui.report('настройки изменились','Открой страницу заново.',true)
    }
  })
  addEventListener('online',()=>queue(null,100))
  addEventListener('focus',()=>queue(null,350))
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden)queue(null,200)
    else if(changed.size)run([...changed])
  })
  // Both the weekly selector and the lesson use one calendar version.
  if(primary||section==='calendar')document.addEventListener('change',event=>{
    if(['cnLength','cnMinutes'].includes(event.target.id))queue('calendar')
  },true)
  addEventListener('de-saved',event=>queue(event.detail))
  record=storage.getItem(deviceKey)
  if(!record){idle();return}
  try{
    device=await openDevice(await unwrapCode(master,record))
    ui.connected(true)
    await run()
  }catch{
    ui.connected(true)
    ui.el('now').disabled=true
    ui.report('нужна проверка',failure(Error('locked')),true)
  }
}

export function otherPage(master,section,redraw){
  try{if(!localStorage.getItem(deviceKey))return}catch{return}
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
  return mountSync({master,section,host,redraw})
}
