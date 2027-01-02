import {sqlTasks} from './sql-tasks.mjs?v=1'
import {localDate} from './engine.mjs?v=3'
export {sqlTasks}
const display=v=>v===null?'NULL':typeof v==='object'?JSON.stringify(v):String(v)
const context='Учебные таблицы уже готовы. Напиши запрос к ним. При каждой проверке данные восстанавливаются.'
function inputs(t,index){
  return t.tables.map(({name,columns},i)=>({
    caption:name,columns:columns.map(([column])=>column),rows:t.tests[index].data[i].map(row=>row.map(display))
  }))
}
export function sqlExercise(t){
  return {title:t.title,context,before:{label:'Таблицы в PostgreSQL',tables:inputs(t,0)},question:t.question+' Столбцы по порядку — '+t.output.join(', ')+'.'}
}
function sources(t,index,{table,fold}){
  return inputs(t,index).map(({columns,rows,caption})=>{
    const short=rows.length>6
    const shown=short?[...rows.slice(0,2),...rows.slice(-2)]:rows
    return table([columns,...shown],caption+(short?' · первые и последние 2 строки из '+rows.length:''))+
      (short?fold('Все строки ('+rows.length+')',table([columns,...rows])):'')+
      (!rows.length?'<p class="footline">Пока нет строк.</p>':'')
  }).join('')
}
export function sqlHTML(id,draft,ui){
  const {e,fold,code}=ui,t=sqlTasks.get(id)
  return '<div class="sqlLab"><p>'+e(t.question)+'</p>'+sources(t,0,ui)+
    '<p class="sqlOutput">Столбцы результата по порядку · <strong>'+e(t.output.join(' · '))+'</strong></p>'+
    '<p class="footline">'+context+'</p>'+
    '<label>Твой запрос · PostgreSQL<textarea data-sql-input rows="'+(t.mode==='stock'?6:5)+'" spellcheck="false" autocapitalize="off" autocorrect="off" maxlength="4500" placeholder="Напиши SQL здесь">'+e(draft||'')+'</textarea></label>'+
    '<button type="button" data-sql-run class="primary">Запустить и проверить</button>'+
    '<div class="sqlReport" role="status" aria-live="polite"></div>'+
    '<p class="footline">Черновик сохраняется. Ctrl + Enter запускает проверку в браузере.</p>'+
    fold('Подсказка','<p>'+e(t.hint)+'</p>')+
    fold('Показать один из верных запросов',code(t.solution))+'</div>'
}
function report(t,r,ui){
  const {e,fold,table,code}=ui
  const total=t.tests.length,count=r.checks.filter(item=>item.ok).length
  const headline=r.ok?'Верно · '+total+' из '+total:'Пока не зачтено · '+count+' из '+total
  const last=r.checks.at(-1)||r,index=r.checks.length-1
  const notes=t.tests.map((test,i)=>'<li>'+(!r.checks[i]?'— ':r.checks[i].ok?'✓ ':'× ')+e(test.label)+'</li>').join('')
  const output=(label,cols,rows)=>'<h3>'+label+'</h3>'+(rows.length?table([cols,...rows]):'<p>Нет строк</p>')
  let html='<div class="feedback '+(r.ok?'good':'warm')+'"><b>'+headline+'</b>'
  if(!r.ok){
    if(index>=0)html+='<p>'+e(t.tests[index].label)+'</p>'
    if(last.message)html+='<p>'+e(last.message)+'</p>'
    if(last.detail)html+=code(last.detail)
  }
  html+='</div>'
  if(last.at!=null)html+='<button type="button" class="quiet" data-sql-position>Перейти к месту ошибки</button>'
  if(!r.ok&&index>0)html+=fold('Что изменилось в данных',sources(t,index,ui))
  const show=r.ok?r.checks[0]:last
  if(show.rows){
    if(show.plan)html+=code(show.plan.map(row=>row.join(' ')).join('\n'))
    if(!r.ok||!show.plan)html+=output(r.ok?'Результат на исходных данных':'Твой результат',show.columns,show.rows)
    if(!r.ok)html+=output('Ожидалось',t.output,t.tests[index].want)
  }
  if(!r.ok&&index>0)html+=fold('Результат на исходных данных',output('Твой результат',r.checks[0].columns,r.checks[0].rows))
  return html+fold('Проверки · '+count+' из '+total,'<ul>'+notes+'</ul>')
}

// Track drafts separately in free practice and the daily plan. Progress is shared
// only for the retry list, never for grading or advancing either session.
export function bindSQL(root,id,{ws,draft,key,save,...ui}){
  const t=sqlTasks.get(id),box=root.querySelector('.sqlLab'),input=box.querySelector('textarea')
  const run=box.querySelector('[data-sql-run]'),out=box.querySelector('.sqlReport'),next=root.querySelector('[data-sql-next]')
  const badge='checked:'+key
  let worker,timer,watch
  function stop(){
    clearTimeout(timer)
    watch?.disconnect()
    worker?.terminate()
    worker=null
    run.textContent='Запустить и проверить'
  }
  function reset(){
    stop()
    draft[key]=input.value
    delete draft[badge]
    next.hidden=true
    out.replaceChildren()
    save()
  }
  input.oninput=reset
  input.onkeydown=ev=>{
    if(ev.key==='Enter'&&(ev.ctrlKey||ev.metaKey)){ev.preventDefault();run.click()}
  }
  next.hidden=!(draft[badge]===true&&input.value.trim())
  const prev=ws.sqlChecks?.[id]
  if(!next.hidden)out.textContent='Этот запрос уже прошёл все проверки.'
  else if(prev?.retry)out.textContent='В прошлый раз не прошла проверка «'+prev.retry+'». Попробуй ещё раз.'
  function finishResult(result){
    stop()
    if(!box.isConnected)return
    const checks=ws.sqlChecks??={}
    const attempt=checks[id]??={attempts:0,errors:0}
    attempt.attempts++
    attempt.date=localDate()
    if(result.ok){
      draft[badge]=true
      delete attempt.retry
    }else{
      delete draft[badge]
      attempt.errors++
      attempt.retry=attempt.lastError=t.tests[result.checks.length-1]?.label||'Форма запроса'
    }
    next.hidden=!result.ok
    save()
    out.innerHTML=report(t,result,ui)
    const go=box.querySelector('[data-sql-position]')
    if(go)go.onclick=()=>{
      const pos=result.checks.at(-1).at
      input.focus()
      input.setSelectionRange(pos,pos+1)
    }
    out.scrollIntoView({block:'nearest'})
  }
  const unavailable=()=>{stop();out.textContent='PostgreSQL не загрузился. Проверь интернет и повтори запуск. Попытка не засчитана.'}
  run.onclick=()=>{
    if(worker){stop();out.textContent='Проверка остановлена.';return}
    if(!input.value.trim()){out.textContent='Сначала напиши запрос.';input.focus();return}
    if(draft[key]!==input.value)reset()
    try{
      worker=new Worker(new URL('./sql-worker.mjs?v=1',import.meta.url),{type:'module'})
      watch=new MutationObserver(()=>{if(!box.isConnected)stop()})
      watch.observe(root,{childList:true})
      timer=setTimeout(unavailable,60000)
      run.textContent='Остановить проверку'
      out.textContent='Запускаю PostgreSQL. При первом запуске браузер загружает движок базы данных.'
      worker.onerror=unavailable
      worker.onmessage=({data})=>{
        if(data.ready){
          clearTimeout(timer)
          out.textContent='Проверяю запрос на разных данных…'
          timer=setTimeout(()=>{stop();out.textContent='Запрос выполнялся больше 7 секунд. Проверь соединения и условие остановки рекурсии.'},7000)
        }else if(data.result)finishResult(data.result)
        else unavailable()
      }
      worker.postMessage({id,sql:input.value})
    }catch{unavailable()}
  }
}
