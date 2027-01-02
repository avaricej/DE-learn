import {addPack,packPrompt,packTask,parsePack} from './packs.mjs?v=1-cn1'
import {starter} from './starter.mjs?v=1'
import {areas} from './practice.mjs?v=3-cn1'
const $=id=>document.getElementById(id)

// Explicit handoff. No account credentials, background agents or API requests.
export function workshop({f,e,p,heading,button,fold,show,begin,persist,leave,picker}){
  const sets=()=>[...(f.sets||[]),...starter]
  const find=id=>sets().find(x=>x.id===id)
  const question=id=>{
    const [,key,n]=id.split(':')
    const q=find(key)?.items[+n]
    if(q)return {...q,id}
  }
  const imported=()=> (f.sets||[]).flatMap(pack=>pack.items.map((_,i)=>packTask(pack,i)))
  const options=(values,selected)=>values.map(([value,title])=>'<option value="'+e(value)+'" '+(value===selected?'selected':'')+'>'+e(title)+'</option>').join('')
  function library(area='topic',topic='',expanded=false){
    leave()
    const types=['topic','sql','python','english','mandarin']
    const rows=sets().map(pack=>{
      const done=pack.items.filter((_,n)=>f.reviews[packTask(pack,n).id]).length
      return '<button data-do="pack" data-value="'+e(pack.id)+'"><small>'+e(areas[pack.area])+' · '+done+' из '+pack.items.length+'</small>'+e(pack.title)+'</button>'
    }).join('')
    show(heading('Задания от Codex')+p('Выбери готовую подборку или подготовь новую в чате. Оценка за день не изменится.')+
      '<details id="makePack" class="help" '+(expanded?'open':'')+'><summary>＋ Создать подборку через Codex</summary>'+
      p('Выбери тему → отправь запрос в чат Codex → верни сюда ответ целиком. В конце нажми «Добавить в мою практику».')+
      '<label for="aiArea">Направление</label><select id="aiArea">'+options(types.map(x=>[x,areas[x]]),area)+'</select>'+
      '<label for="aiSubject">Что хочешь потренировать?</label><input id="aiSubject" maxlength="220" value="'+e(topic)+'" placeholder="Например, LEFT JOIN и NULL">'+
      '<div class="packOptions"><label>Сложность<select id="aiLevel"><option>Один шаг</option><option>Сравнить два случая</option><option>Как на собеседовании</option></select></label>'+
      '<label>Вопросов<select id="aiNumber"><option>3</option><option>5</option><option>10</option></select></label></div>'+
      button('prompt','1. Скопировать запрос','primary')+
      '<p class="footline" role="status" id="aiStatus">Отправь его обычным сообщением в чат Codex. Сайт сам ничего не отправляет.</p>'+
      '<textarea rows="6" id="aiPrompt" aria-label="Запрос для Codex" hidden readonly></textarea>'+
      '<label for="aiReply">2. Скопируй ответ Codex целиком и вставь сюда</label>'+
      (navigator.clipboard?.readText?button('pastePack','Вставить из буфера и проверить','wide'):'')+
      '<textarea rows="3" id="aiReply" spellcheck="false" maxlength="72000" placeholder="Блок JSON со всеми вопросами"></textarea>'+
      '<label for="aiFile">Или открой файл .json</label><input type="file" accept=".json,application/json" id="aiFile">'+
      button('validate','3. Проверить подборку','wide')+'<div id="aiPreview" role="status"></div>'+
      '</details><h3>Готовые подборки</h3><div class="freeGrid">'+rows+'</div>'+picker())
    const hints=()=>{
      const isEnglish=$('aiArea').value==='english',isChinese=$('aiArea').value==='mandarin'
      $('aiSubject').placeholder=isChinese?'Например, знакомство и вопрос об имени':isEnglish?'Например, look after, take care of, look at':'Например, LEFT JOIN и NULL'
      $('aiLevel').innerHTML=(isChinese?['Первые слова','Короткий диалог','Новое условие']:isEnglish?['Понять фразу B2','Сравнить два смысла B2','Уловить оттенок C1']:['Один шаг','Сравнить два случая','Как на собеседовании']).map(x=>'<option>'+x+'</option>').join('')
    }
    $('aiArea').onchange=hints
    hints()
    $('aiReply').oninput=()=>{$('aiPreview').replaceChildren()}
    $('aiFile').onchange=async ev=>{
      const file=ev.target.files?.[0],target=$('aiReply'),preview=$('aiPreview')
      if(!file)return
      if(file.size>72000){target.value='';preview.textContent='Файл больше 72 КБ. Запроси меньше вопросов.';return}
      try{target.value=await file.text();if(target.isConnected)validate()}
      catch{preview.textContent='Файл не удалось открыть. Вставь ответ текстом.'}
    }
  }
  async function prompt(){
    const field=$('aiPrompt'),message=$('aiStatus')
    field.value=packPrompt($('aiArea').value,$('aiSubject').value,$('aiLevel').value,$('aiNumber').value)
    try{
      await navigator.clipboard.writeText(field.value)
      message.textContent='Готово. Вставь запрос в Codex и скопируй весь блок ответа.'
      field.hidden=true
    }catch{
      field.hidden=false
      field.select()
      message.textContent='Скопируй выделенный текст и отправь в Codex.'
    }
  }
  async function pastePack(){
    const input=$('aiReply'),preview=$('aiPreview')
    try{
      const text=await navigator.clipboard.readText()
      if(!input.isConnected)return
      if(!text.trim().match(/^(?:```(?:json)?\s*)?\{/i)||text.length>72000){
        preview.textContent='В буфере нет подходящего блока. Вставь ответ вручную.'
        input.focus()
        return
      }
      input.value=text
      validate()
    }catch{preview.textContent='Вставь скопированный ответ в поле выше.';input.focus()}
  }
  function validate(commit=false){
    const preview=$('aiPreview')
    try{
      const pack=parsePack($('aiReply').value)
      if(commit){
        const id=crypto.randomUUID()
        addPack(f,pack,id)
        persist()
        list(id)
        return
      }
      preview.innerHTML='<div class="note"><b>'+e(pack.title)+'</b>'+e(areas[pack.area])+' · вопросов '+pack.items.length+
        '<p>Формат верный. В ответах ИИ возможны ошибки.</p></div>'+button('importPack','Добавить в мою практику','primary')
    }catch(error){preview.textContent=error.message}
    preview.scrollIntoView({block:'nearest'})
  }
  function list(key){
    leave()
    const pack=find(key)
    if(!pack)return library()
    const rows=pack.items.map((q,n)=>{
      const id=packTask(pack,n).id
      const mark=f.reviews[id]?.mark
      const label=mark==null?'':(['Ещё раз','С подсказкой','Верно'][mark]+' · ')
      return button('exercise',label+(n+1)+'. '+q.title,'wide',id)
    })
    const own=f.sets?.includes(pack)
    const removing=pack.items.some((q,n)=>f.drafts[pack.area+':'+packTask(pack,n).id])
      ?p('Сначала заверши или убери черновики этой подборки.')
      :fold('Убрать подборку',p('Вопросы и отметки этой подборки исчезнут со всех подключённых устройств. Общее время останется.')+
        button('removePack','Удалить эту подборку','wide',key))
    show(heading(pack.title)+p(areas[pack.area]+' · '+(own?'Из твоего чата. Проверь разбор, если ответ вызывает сомнения.':'Готовая практика. Открой один вопрос.'))+
      rows.join('')+button('workshop','Все подборки','wide')+(own?removing:'')+picker())
  }
  function start(id){
    const [,key,n]=id.split(':')
    const target=packTask(find(key),+n)
    if(target)begin(target)
    else library()
  }
  function remove(key){
    const pack=f.sets?.find(x=>x.id===key)
    if(!pack||pack.items.some((_,n)=>f.drafts[pack.area+':'+packTask(pack,n).id]))return
    pack.items.forEach((_,n)=>delete f.reviews[packTask(pack,n).id])
    f.sets=f.sets.filter(x=>x!==pack)
    persist()
    library()
  }
  function next(id){
    const [,key,n]=id.split(':'),pack=find(key)
    if(!pack)return ''
    const following=packTask(pack,+n+1)
    return following?button('exercise','Следующий вопрос подборки','primary',following.id):button('pack','Мои ответы в подборке','primary',key)
  }
  return {library,imported,question,next,actions:{workshop:()=>library(),prompt,pastePack,validate:()=>validate(),importPack:()=>validate(true),
    pack:list,exercise:start,removePack:remove}}
}
