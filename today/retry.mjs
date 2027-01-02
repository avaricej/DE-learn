import {sqlTasks,sqlHTML,bindSQL} from './sql-ui.mjs?v=1'
import {mountWritten} from './write-ui.mjs?v=1'
import {describe,recallTask,dockerTask} from './written.mjs?v=1'
import {starter} from './starter.mjs?v=1'
import {cnQuiz} from './mandarin.mjs?v=2'
import {rateReview} from './mock.mjs?v=write1'

function findQuestion(id,tasks,cards,free){
  if(id.startsWith('card:'))return cards.get(id.slice(5))
  if(id.startsWith('set:')){
    const [,key,n]=id.split(':')
    const item=[...free?.sets||[],...starter].find(s=>s.id===key)?.items[n]
    return item?{...item,id}:null
  }
  return tasks.get(id)||cnQuiz(id)||dockerTask({id})
}

// The graded log is immutable here. Each entry has a stable name, so a repaired
// answer never consumes a different item when another exercise is added.
export function retryList(state,date,tasks,cards){
  const ws=state.workspace, map=new Map()
  const include=(id,mark)=>{
    if(mark===2)return
    const q=findQuestion(id,tasks,cards,state.free)
    if(!q||q.today&&!q.today.options)return
    const task=describe(q)
    map.set('task:'+id,{id:'task:'+id,q,title:task.title,reason:mark?'Была подсказка':'Была ошибка'})
  }
  for(const row of state.log[date]?.items||[])include(row.id,row.mark)
  for(const [id,row] of Object.entries(state.free?.reviews||{}))if(row.date===date)include(id,row.mark)
  const previous=ws.repairs||{}
  for(const [key,entry] of Object.entries(previous)){
    if(key.startsWith('task:')&&!map.has(key)&&!entry.done&&entry.date!==date){
      const id=key.slice(5)
      const recent=state.free?.reviews?.[id]
      if(recent?.date>=entry.date&&recent.mark===2)continue
      if(!state.log[date]?.items.some(r=>r.id===id&&r.mark===2))include(id,0)
    }
  }
  for(const [id,s] of Object.entries(ws.sqlChecks||{})){
    const t=sqlTasks.get(id)
    if(t&&s.retry)map.set('sql:'+id,{id:'sql:'+id,sql:id,title:t.title,reason:'SQL · '+s.retry})
  }
  for(const [i,c] of (ws.mockReviews||[]).entries()){
    if(c.due<=date)map.set('mock:'+i,{id:'mock:'+i,mock:c,title:c.question,q:recallTask(c),reason:'Мок · '+c.subject})
  }
  return [...map.values()]
}
export function drawRepairs(root,{state,date,tasks,cards,day,block,finish,save,...ui}){
  const {e,fold}=ui, ws=state.workspace
  const byId=ws.repairs??={}
  const notes='fix:'+block.key, hard=day.inputs[day.lastMock+':hard']
  const queue=retryList(state,date,tasks,cards)
  // Closed items only suppress repeats for this date. Do not store old answer text.
  for(const [id,entry] of Object.entries(byId)){
    if(entry.done&&entry.date!==date)delete byId[id]
    else if(entry.done)delete entry.writing
  }
  for(const item of queue){
    let entry=byId[item.id]
    if(!entry||entry.done&&(item.sql||item.mock))
      entry=byId[item.id]={date}
    if(item.sql&&entry['checked:draft'])delete entry['checked:draft']
    if(item.mock){
      if(item.mock.writing?.result?.ok)delete item.mock.writing
      entry.writing=item.mock.writing??={}
    }
    item.entry=entry
  }
  const pending=()=>queue.filter(x=>!x.entry.done)
  const counts=()=>queue.length-pending().length+' из '+queue.length+' разобрано'
  function draw(){
    const waiting=pending()
    const item=waiting.find(x=>x.id===ws.repairFocus)||waiting[0]
    const nav=waiting.length>1?fold('Выбрать другое задание · '+waiting.length,
      waiting.map(x=>'<button type="button" class="wide" data-open-retry="'+e(x.id)+'">'+e(x.title)+'</button>').join('')):''
    const end=item?'Сохранить место и продолжить позже':'Завершить разбор'
    const current=item?'<p class="footline">'+e(item.reason)+' · повтор без баллов</p><h2 tabindex="-1">'+e(item.title)+'</h2><div data-repair></div>':
      '<h2 tabindex="-1">'+(queue.length?'Все задания разобраны':'Сейчас нет заданий для повтора')+'</h2>'+
      '<p>Можно вернуться к плану дня. Первая оценка за каждое задание сохранена.</p>'
    root.innerHTML='<p class="kicker">Работа над ошибками'+(queue.length?' · <span data-count>'+counts()+'</span>':'')+'</p>'+
      current+nav+(hard?fold('Заметка с мока','<p>'+e(hard)+'</p>'):'')+
      fold('Моя заметка · по желанию','<label>Что запомнить<textarea rows="2" id="reflection" maxlength="1100">'+e(day.inputs[notes]||'')+'</textarea></label>')+
      '<button type="button" data-exit-retry class="'+(item?'tip':'primary')+'">'+end+'</button>'
    root.querySelector('#reflection').oninput=ev=>{day.inputs[notes]=ev.target.value;save()}
    root.querySelector('[data-exit-retry]').onclick=()=>finish(!!pending().length)
    for(const b of root.querySelectorAll('[data-open-retry]'))b.onclick=()=>move(b.dataset.openRetry)
    if(!item){delete ws.repairFocus;save();return}
    ws.repairFocus=item.id
    const box=root.querySelector('[data-repair]'),entry=item.entry
    const nextLabel=waiting.length===1?'К итогу разбора':'Следующее задание'
    function mark(){
      entry.done=true
      entry.date=date
      root.querySelector('[data-count]').textContent=counts()
      root.querySelector('[data-exit-retry]').hidden=true
      root.querySelector('[data-open-retry="'+CSS.escape(item.id)+'"]')?.closest('details')?.remove()
    }
    function next(){
      if(!item.sql&&!entry.done)return
      if(item.sql&&!entry['checked:draft'])return
      entry.done=true
      if(item.sql||item.mock)delete byId[item.id]
      else delete entry.writing
      move()
    }
    if(item.sql){
      box.innerHTML=sqlHTML(item.sql,entry.draft,ui)+'<button type="button" data-sql-next class="primary" hidden>'+nextLabel+' →</button>'
      bindSQL(box,item.sql,{...ui,ws,draft:entry,key:'draft',save})
      box.querySelector('[data-sql-next]').onclick=next
    }else{
      const w=entry.writing??={}
      mountWritten(box,item.q,w,{...ui,save,round:state.sessions,next,nextLabel,
        grade(result){
          if(!result.ok)return
          mark()
          if(item.mock)rateReview(item.mock,date,w.tries===1&&!w.hint)
        },
        after:()=>item.mock?'<p class="footline">Следующий повтор · '+e(item.mock.due)+'</p>'+
          (item.mock.scheme?'<p>'+e(item.mock.scheme)+'</p>':'')+
          (item.mock.source?'<a href="'+e(item.mock.source)+'" target="_blank" rel="noopener noreferrer">Источник ↗</a>':''):''})
    }
    save()
  }
  function move(id){
    ws.repairFocus=id
    draw()
    root.querySelector('h2').focus({preventScroll:true})
    root.scrollIntoView({block:'start'})
  }
  draw()
}
