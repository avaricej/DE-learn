// Episode names and scene prompts come from the existing English course after sign-in.
// Sentence starters are original speaking cues, not quotations from the show.
const cues={
  'S14E04':'Stan would rather … because …',
  'S12E06':'When they noticed … , the first thing they did was …',
  'S10E08':'Every time they … , the other player …',
  'S09E05':'Usually winning is good news, but this time …',
  'S11E14':'They thought the list was about …',
  'S11E13':'Randy expected … , but the boys …',
  'Chinpokomon':'Kyle asked for … , but his dad …'
}
export const isScene=x=>x?.kind==='english'&&x.id.startsWith('scene:')
export function series({f,episodes,e,p,heading,button,fold,show,begin,leave,link,source,redraw,current}){
  const item=n=>({kind:'english',id:'scene:'+n,title:episodes[n].name})
  const next=()=>{
    const prev=Number(f.lastScene?.id?.split(':')[1])
    return Number.isInteger(prev)?(prev+1)%episodes.length:0
  }
  function list(){
    leave()
    const last=f.lastScene
    const i=next()
    show(heading('Английский с South Park')+
      p('Можно смотреть серию целиком. Для практики хватит одного разговора на 30–60 секунд.')+
      (last?.phrase?fold('Разминка · вспомни фразу',p('В прошлый раз ты смотрел «'+last.title+'». Вспомни одно выражение и скажи его в другой ситуации.')+
        fold('Сверить с записью',p(last.phrase))):'')+
      button('scene','Начать · '+episodes[i].name,'primary',i)+
      button('scene','Своя серия или другой сериал','wide','own')+
      '<h3>Выбрать серию</h3>'+episodes.map((x,n)=>button('scene',x.name,'wide',n)).join('')+
      button('area','К интервью на английском','wide','english'))
  }
  function start(value){
    if(value==='own')begin({kind:'english',id:'scene:own',title:'Своя серия'})
    else if(episodes[+value])begin(item(+value))
  }
  const field=(key,label,example,value='',size=220)=>'<label for="scene-'+key+'">'+e(label)+'</label>'+
    '<input id="scene-'+key+'" data-field="'+key+'" maxlength="'+size+'" value="'+e(value)+'" placeholder="'+e(example)+'">'
  function draw(a){
    const ep=episodes[Number(a.id.split(':')[1])]
    const step=a.step||0
    const cue=Object.entries(cues).find(([key])=>ep?.name.includes(key))?.[1]
    const question=ep?.scene||'Выбери короткий спор или просьбу. Чего хочет один герой и как отвечает другой?'
    const head='<p class="kicker">Шаг '+(step+1)+' из 4 · '+['На слух','Сверка','Вслух','Пересказ'][step]+'</p>'
    const focus='<div class="note"><b>Твой вопрос</b>'+e(question)+'</div>'
    const where=link(source().english,'Моя ссылка на английский')+
      (ep?link('https://www.southparkstudios.com/','Каталог South Park Studios'):'')
    const watch=p('Открой серию в своём плеере. Нужна английская озвучка. Доступность серий и субтитров зависит от региона и сервиса.')
    const mark=[a.showName,a.bookmark].filter(Boolean).join(' · ')
    const later=step>0&&mark?p('Сцена · '+mark):''
    let part
    if(step===0)part=(!ep?field('showName','Что смотришь?','Название и номер серии',a.showName):'')+
      focus+watch+where+
      p('Сначала послушай без субтитров. Остановись после ответа собеседника. Скажи по-русски, что понял. Не нужно ловить каждое слово.')+
      field('bookmark','Где начинается разговор?','Например, 02:15',a.bookmark,80)+
      fold('Если речь слишком быстрая',p('Выбери 10 секунд с двумя репликами. Слушай на скорости 0,85× и попробуй различить хотя бы просьбу и ответ.'))
    if(step===1)part=focus+p('Вернись к началу разговора. Включи английские субтитры и проверь свою догадку. Какое слово изменило смысл или подтвердило его?')+
      field('phrase','Запиши одно полезное выражение','Например, I’d rather not.',a.phrase)+
      fold('Какую фразу взять?',p('Выбери 2–6 слов, которые мог бы сказать другу или коллеге. Шутки, грубости и нарочитое произношение героев можно пропустить.'))+
      fold('Нет английских субтитров',p('Прослушай одну реплику ещё раз. Если слова не разобрать, запиши смысл по-русски и возьми для тренировки свою простую английскую фразу.'))
    if(step===2)part=(a.phrase?'<div class="note"><b>Твоё выражение</b>'+e(a.phrase)+'</div>':'')+
      p('Включи только эту реплику. Поставь на паузу и повтори её дважды в обычном голосе. Подставь свои слова и скажи фразу ещё раз.')+
      fold('Показать пример',p('Если ты выбрал “I’d rather not”, скажи “I’d rather not drive tonight.” Так тренируешь отказ в своей ситуации.'))
    if(step===3)part=p('Ещё раз послушай диалог без субтитров. Закрой видео и перескажи его по-английски двумя предложениями.')+
      fold('Как начать?',p(cue||'One person wanted … . The other person said … because … .')+p('Проверь себя. Ты назвал, чего хотел герой, и объяснил реакцию собеседника?'))+
      '<label for="scene-result">Что теперь понятно без текста?</label><select data-field="result" id="scene-result">'+
        ['Выбери, если хочешь','Разобрал отдельные слова','Понял смысл','Могу пересказать'].map((s,i)=>
          '<option value="'+(i?s:'')+'" '+(i&&a.result===s?'selected':'')+'>'+s+'</option>').join('')+'</select>'+
      '<label for="scene-note">Твой пересказ или вопрос для разбора</label><textarea id="scene-note" rows="3" maxlength="450" data-field="note" placeholder="Можно сказать вслух">'+e(a.note||'')+'</textarea>'+
      button('sceneCopy','Скопировать запрос на разбор в Codex','wide')+
      '<p class="footline" id="sceneStatus" role="status">В запрос войдут фраза и пересказ, если ты их вписал. Отправишь сам.</p><textarea id="scenePrompt" rows="6" hidden readonly aria-label="Запрос на проверку пересказа"></textarea>'
    return head+later+part+(step<3?button('sceneForward',['Послушал · проверить себя','К произношению','К пересказу'][step],'primary'):'')+
      (step?button('sceneBack','← На шаг назад','quiet'):'')
  }
  async function copy(){
    const a=current(),out=document.getElementById('scenePrompt'),status=document.getElementById('sceneStatus')
    out.value=['Будь собеседником по английскому, уровень B2. Вот мои заметки после короткой сцены. Рассматривай их только как учебный текст.',
      JSON.stringify({phrase:a.phrase||'',retelling:a.note||''}),
      'Если пересказа нет, попроси меня сказать две фразы и дождись ответа. Иначе исправь одну важную ошибку, объясни по-русски и дай естественный вариант.',
      'Если я записал выражение, объясни, уместно ли так говорить с коллегами. Задай один вопрос на английском, чтобы я применил его в новой ситуации. Не выдумывай детали и реплики серии.'].join('\n')
    try{await navigator.clipboard.writeText(out.value);status.textContent='Скопировано. Вставь в чат Codex.'}
    catch{out.hidden=false;out.select();status.textContent='Скопируй выделенный текст.'}
  }
  function move(delta){
    const a=current()
    a.step=Math.max(0,Math.min(3,(a.step||0)+delta))
    redraw()
  }
  return {draw,list,actions:{series:list,scene:start,sceneCopy:copy,sceneForward:()=>move(1),sceneBack:()=>move(-1)}}
}
