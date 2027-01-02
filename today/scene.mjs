import {drillBox,writingBox} from './speech.mjs?v=1'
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
    const rows=episodes.map((x,n)=>button('scene',x.name,'wide',n))
    const modern=rows.filter((_,n)=>episodes[n].source)
    const classic=rows.filter((_,n)=>!episodes[n].source)
    show(heading('Английский с South Park')+
      p('Можно смотреть серию целиком. Для практики хватит одного разговора на 30–60 секунд.')+
      (last?.phrase?fold('Разминка · вспомни фразу',p('В прошлый раз ты смотрел «'+last.title+'». Вспомни одно выражение и скажи его в другой ситуации.')+
        fold('Сверить с записью',p(last.phrase))):'')+
      button('scene','Начать · '+episodes[i].name,'primary',i)+
      button('scene','Своя серия или другой сериал','wide','own')+
      '<h3>Сезоны 25–29 · '+modern.length+' серий</h3>'+modern.join('')+
      fold('Ранние сезоны · '+classic.length+' серий',classic.join(''))+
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
    const question=ep?.scene||'Выбери короткий спор или просьбу. Чего хочет один герой и как отвечает другой?'
    const head='<p class="kicker">Шаг '+(step+1)+' из 4 · '+['На слух','Сверка','Вслух','Пересказ'][step]+'</p>'
    const focus='<div class="note"><b>Твой вопрос</b>'+e(question)+'</div>'
    const where=link(source().english,'Моя ссылка на английский')+
      (ep?link(ep.source||'https://www.southparkstudios.com/',ep.source?'Описание сезона':'Каталог South Park Studios'):'')
    const watch=p('Открой серию в своём плеере. Нужна английская озвучка. Доступность серий и субтитров зависит от региона и сервиса.')
    const mark=[a.showName,a.bookmark].filter(Boolean).join(' · ')
    const later=step>0&&mark?p('Сцена · '+mark):''
    let part
    if(step===0)part=(!ep?field('showName','Что смотришь?','Название и номер серии',a.showName):'')+
      focus+watch+where+
      p('Сначала послушай без субтитров. Остановись после ответа собеседника. Скажи по-русски, что понял. Не нужно ловить каждое слово.')+
      field('bookmark','Где начинается разговор?','Например, 02:15',a.bookmark,80)+
      fold('Если речь слишком быстрая',p('Выбери 10 секунд с двумя репликами. Слушай на скорости 0,85× и попробуй различить хотя бы просьбу и ответ.'))
    if(step===1)part=focus+(ep?.answer?'<div class="feedback good">'+e(ep.answer)+'</div>':'')+p('Вернись к началу разговора. Включи английские субтитры и проверь свою догадку. Какое слово изменило смысл или подтвердило его?')+
      '<label for="scene-phrase">Запиши 1–3 выражения</label><textarea rows="3" id="scene-phrase" maxlength="650" data-field="phrase">'+e(a.phrase||'')+'</textarea>'+
      fold('Какую фразу взять?',p('Выбери 2–6 слов, которые мог бы сказать другу или коллеге. Шутки, грубости и нарочитое произношение героев можно пропустить.'))+
      fold('Нет английских субтитров',p('Прослушай одну реплику ещё раз. Если слова не разобрать, запиши смысл по-русски и возьми для тренировки свою простую английскую фразу.'))
    if(step===2)part=(a.phrase?'<div class="note"><b>Твоё выражение</b>'+e(a.phrase)+'</div>':'')+
      p('Включи только эту реплику. Поставь на паузу и повтори её дважды в обычном голосе. Подставь свои слова и скажи фразу ещё раз.')+
      drillBox
    if(step===3)part=focus+p('Послушай диалог без субтитров. Закрой видео и ответь по-английски двумя предложениями.')+writingBox+
      '<label for="scene-result">Что теперь понятно без текста?</label><select data-field="result" id="scene-result">'+
        ['Выбери, если хочешь','Разобрал отдельные слова','Понял смысл','Могу пересказать'].map((s,i)=>
          '<option value="'+(i?s:'')+'" '+(i&&a.result===s?'selected':'')+'>'+s+'</option>').join('')+'</select>'
    return head+later+part+(step<3?button('sceneForward',['Послушал · проверить себя','К произношению','К пересказу'][step],'primary'):'')+
      (step?button('sceneBack','← На шаг назад','quiet'):'')
  }
  function move(delta){
    const a=current()
    a.step=Math.max(0,Math.min(3,(a.step||0)+delta))
    redraw()
  }
  return {draw,list,actions:{series:list,scene:start,sceneForward:()=>move(1),sceneBack:()=>move(-1)}}
}
