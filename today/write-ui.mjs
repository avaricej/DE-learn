import {describe,evaluate,ordered} from './written.mjs?v=1'

const button=(name,text,cls='tip')=>'<button type="button" class="'+cls+'" data-write-'+name+'>'+text+'</button>'
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const p=s=>s?'<p>'+esc(s)+'</p>':''
const pre=s=>'<pre>'+esc(s)+'</pre>'
const more=(label,body)=>'<details class="help"><summary>'+label+'</summary>'+body+'</details>'

function dockerView(kind){
  if(kind==='roles')return '<div class="dockerMap" aria-label="До и после загрузки">'+
    '<b>Во время загрузки</b><div><span>app · Python</span><i>120 заказов →</i><span>db · PostgreSQL</span></div>'+
    '<b>После загрузки</b><div><span>app · завершён</span><i> </i><span>db · работает</span></div></div>'
  if(kind==='ready')return '<div class="dockerMap"><b>Сейчас</b><div><span>Docker запущен</span><i>·</i><span>db ещё нет</span></div>'+
    '<b>Пример сразу после запуска</b>'+pre('SERVICE   STATUS\ndb        Up (starting)')+'<p>Контейнер уже работает. Проверка базы ещё идёт.</p></div>'
  return ''
}
function intro(t,{snapshot,diagram,table}){
  if(t.kind==='roles'||t.kind==='ready')return p(t.context)+dockerView(t.kind)+'<h3>'+esc(t.question)+'</h3>'
  if(t.kind==='recall')return p(t.context)+'<h3>Восстанови пропуск</h3><p class="writeGap">'+esc(t.question)+'</p>'+
    '<p class="footline">Проверяется пропуск в сохранённом ответе. Пересказ вслух не оценивается.</p>'
  const visual=t.today?diagram(t,'question')||'':(snapshot(t.before)+(Array.isArray(t.visual)?table(t.visual):'')+
    (t.code?pre(t.code):'')+(t.rule?'<div class="note">'+esc(t.rule)+'</div>':'')+diagram(t,'question'))
  return (t.today?'':p(t.context))+visual+'<h3>'+esc(t.question)+'</h3>'
}
function answerView(t,ui){
  if(['roles','ready','recall'].includes(t.kind))return ''
  return (t.after?ui.snapshot(t.after):'')+ui.diagram(t,'answer')
}
function model(t,ui){
  const visual=answerView(t,ui)
  return (t.kind==='ready'||t.kind==='parts'?pre(t.answer):t.kind==='recall'?'':p('Ответ — '+t.answer))+
    (['options','number','parts'].includes(t.kind)?'':p(t.explain))+visual
}
function fields(t,w){
  const line=t.kind==='parts'
  const inputs=t.labels.map((label,i)=>{
    const attrs=' data-write-input="'+i+'" autocomplete="off" autocapitalize="off" spellcheck="false"'
    const v=esc(w.values?.[i])
    return '<label>'+esc(label)+(line?'<textarea'+attrs+' rows="'+Math.min(9,t.parts.length+1)+'" maxlength="6000">'+v+'</textarea>':
      '<input'+attrs+(t.kind==='number'?' inputmode="decimal"':'')+' maxlength="1200" value="'+v+'">')+'</label>'
  }).join('')
  const note=t.kind==='ready'?'Учебная проверка. Команды на компьютере не запускаются.':line?
    'Сравниваем порядок и запись фрагментов с образцом. Код не запускается.':''
  return '<form data-write-form>'+inputs+(note?'<p class="footline">'+note+'</p>':'')+
    '<div data-write-notice role="status"></div><button class="primary" type="submit">Проверить</button></form>'
}
function helpers(t,w,round,graded){
  const hint=w.hint?'<div class="note" role="status"><b>Подсказка</b>'+p(t.hint)+'</div>':
    button('hint','Подсказка'+(graded&&!w.tries?' · до 5 баллов':''))
  if(!['options','parts'].includes(t.kind))return hint
  const parts=t.kind==='parts'
  if(!w.list)return hint+button('list',parts?'Показать фрагменты': 'Показать варианты','wide')
  const ids=ordered(t,round)
  return hint+'<div class="writeList"><p class="footline">'+(parts?'Нажимай по порядку или редактируй строки в поле.':'Выбери готовый ответ или напиши свой выше.')+'</p>'+
    ids.map(i=>'<button type="button" class="wide" data-write-pick="'+i+'">'+esc(parts?t.parts[i]:t.options[i])+'</button>').join('')+
    (parts?button('clear','Очистить поле'):'')+'</div>'
}

export function markText(row){
  if(!row)return ''
  if(row.repeat||row.first===false)return 'Повтор без баллов'
  return 'Первая попытка · '+[0,5,10][row.mark]+' из 10'
}
export function mountWritten(root,q,w,ui){
  const t=describe(q)
  const {save,grade,round=0,next,score=()=>'',after=()=>'',graded=false}=ui
  const el=name=>root.querySelector('[data-write-'+name+']')
  function show(focus=false){
    const r=w.result
    const canNext=r&&(r.ok||ui.allowSkip)
    const feedback=r?
      '<div data-write-feedback role="status" tabindex="-1" class="feedback '+(r.ok?'good':'warm')+'"><b>'+
      (r.ok?(w.tries>1?'Исправлено':'Верно'):'Пока не получилось')+'</b>'+
      (score()?'<small>'+esc(score())+'</small>':'')+
      '<div class="writeSubmitted">'+(w.values||[]).map((v,i)=>'<p class="'+(!r.ok&&r.field===i?'writeMiss':'')+'">'+(t.labels.length>1?(i+1)+'. ':'Твой ответ · ')+esc(v)+'</p>').join('')+'</div>'+
      (r.ok?(t.kind==='parts'?'':p(t.explain)):p(r.message)+(['options','number','parts'].includes(t.kind)&&t.explain&&t.explain!==t.hint?'<p><strong>Почему</strong> · '+esc(t.explain)+'</p>':''))+'</div>'+
      (r.ok?(t.kind==='parts'?p(t.explain):'')+answerView(t,ui):
        button('retry','Попробовать ещё раз','primary')+more('Показать правильный ответ',model(t,ui)))+
      (r.ok&&t.kind==='ready'?'<p class="footline">Пример вывода после успешной проверки</p>'+pre('SERVICE   STATUS\ndb        Up (healthy)'):'')+
      (canNext&&next?button('next',esc((!r.ok&&ui.skipLabel)||ui.nextLabel||'Дальше')+' →',r.ok?'primary':'tip'):'')+
      (r.ok?after():''):''
    root.innerHTML='<div class="writeBox">'+intro(t,ui)+(r?feedback:fields(t,w)+helpers(t,w,round,graded))+'</div>'
    if(r){
      if(el('retry'))el('retry').onclick=()=>{
        const pos=r.field||0
        delete w.result
        save();show()
        const input=root.querySelectorAll('[data-write-input]')[pos]
        input.focus();input.select()
      }
      if(el('next'))el('next').onclick=()=>{if(w.result===r)next()}
      if(focus){el('feedback').focus({preventScroll:true});el('feedback').scrollIntoView({block:'nearest'})}
      return
    }
    const inputs=[...root.querySelectorAll('[data-write-input]')]
    const read=()=>{w.values=inputs.map(x=>x.value)}
    for(const input of inputs)input.oninput=()=>{read();el('notice').replaceChildren();save()}
    function check(pick){
      if(w.result)return
      if(pick!=null)inputs[0].value=t.options[pick]
      read()
      const result=evaluate(t,w.values,pick)
      if(result.pending){
        if(result.options&&!w.list){w.list=true;save();show()}
        el('notice').textContent=result.message
        if(!result.options)inputs[result.field||0]?.focus()
        else root.querySelector('.writeList')?.scrollIntoView({block:'nearest'})
        return
      }
      w.tries=(w.tries||0)+1
      w.result={ok:result.ok,...(result.ok?{}:{message:result.message,field:result.field})}
      grade?.(result,w)
      save()
      show(true)
    }
    el('form').onsubmit=ev=>{ev.preventDefault();check()}
    el('form').onkeydown=ev=>{if(ev.key==='Enter'&&(ev.ctrlKey||ev.metaKey)){ev.preventDefault();check()}}
    if(el('hint'))el('hint').onclick=()=>{read();w.hint=true;ui.hinted?.();save();show();root.querySelector('.note[role=status]')?.scrollIntoView({block:'nearest'})}
    if(el('list'))el('list').onclick=()=>{read();w.list=true;save();show();root.querySelector('.writeList').scrollIntoView({block:'nearest'})}
    if(el('clear'))el('clear').onclick=()=>{inputs[0].value='';read();save();inputs[0].focus()}
    for(const b of root.querySelectorAll('[data-write-pick]'))b.onclick=()=>{
      const i=+b.dataset.writePick
      if(t.kind==='parts'){
        inputs[0].value+=(inputs[0].value?'\n':'')+t.parts[i]
        read();save();inputs[0].scrollTop=inputs[0].scrollHeight
      }else check(i)
    }
  }
  show()
}
