'use strict';

const $ = id => document.getElementById(id);
function make(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function button(text, handler, className) {
  const node = make('button', text, className);
  node.type = 'button';
  node.onclick = handler;
  return node;
}
async function unlock(password) {
  const bytes = Uint8Array.from(atob($('payload').textContent.trim()), c => c.charCodeAt(0));
  const subtle = crypto.subtle;
  const base = await subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey','deriveBits']);
  const key = await subtle.deriveKey({
    name:'PBKDF2', salt:bytes.slice(0,16), iterations:600000, hash:'SHA-256'
  }, base, {name:'AES-GCM', length:256}, false, ['decrypt']);
  const clear = await subtle.decrypt({name:'AES-GCM', iv:bytes.slice(16,28)}, key, bytes.slice(28));
  return {content:JSON.parse(new TextDecoder().decode(clear)),base};
}

$('gate').onsubmit = async event => {
  event.preventDefault();
  const gate = event.currentTarget;
  const output = gate.querySelector('output');
  const submit = gate.querySelector('button');
  if (submit.disabled) return;
  submit.disabled = true;
  submit.textContent = 'Открываю…';
  output.textContent = '';
  let course;
  try {
    course = await unlock($('password').value);
  } catch {
    output.textContent = window.crypto?.subtle ? 'Не удалось открыть. Проверь пароль.' : 'Открой страницу по HTTPS в современном браузере.';
    $('password').focus();
    $('password').select();
    return;
  } finally {
    submit.disabled = false;
    submit.textContent = 'Открыть';
  }
  gate.reset();
  gate.hidden = true;
  $('actions').hidden = $('course').hidden = false;
  let fresh=false,seed;
  try{fresh=localStorage.getItem('de-learn.business.v1')===null;}catch{}
  const redraw=start(course.content);
  try{if(fresh)seed=localStorage.getItem('de-learn.business.v1');}catch{}
  import('../cloud.mjs?v=auto1').then(m=>m.otherPage(course.base,'business',redraw,seed)).catch(()=>{});
};

function exercise(item) {
  const form = make('form');
  const name = make('p',item.question,'question');
  name.id = 'question';
  form.append(name);
  const group = make('div',null,item.choices ? '' : 'line');
  group.setAttribute('role','group');
  group.setAttribute('aria-labelledby',name.id);
  if (item.choices) {
    item.choices.forEach((choice,index) => {
      const label = make('label',null,'choice');
      const option = make('input');
      option.type = 'radio';
      option.name = 'answer';
      option.value = String(index);
      option.required = true;
      label.append(option,make('span',choice));
      group.append(label);
    });
  } else {
    const input = make('input');
    input.name = 'answer';
    input.required = true;
    input.maxLength = 18;
    input.inputMode = 'numeric';
    input.autocomplete = 'off';
    input.setAttribute('aria-labelledby','question unit');
    const unit = make('span',item.unit);
    unit.id = 'unit';
    group.append(input,unit);
  }
  const submit = make('button','Проверить','primary');
  group.append(submit);
  const result = make('output');
  result.setAttribute('aria-live','polite');
  const solution = make('details');
  solution.append(make('summary','Разбор и задание для себя'),make('p',item.solution),make('p',item.task,'task'));
  form.append(group,result,solution);
  form.oninput = () => { result.textContent = ''; solution.open = false; };
  form.onsubmit = e => {
    e.preventDefault();
    const value = new FormData(form).get('answer').replace(/\s+/g,'').replace(',','.');
    const ok = /^\d+(\.\d+)?$/.test(value) && Number(value) === item.correct;
    result.className = ok ? 'good' : '';
    result.textContent = ok ? 'Верно! Сверь ход решения.' : 'Пока не сходится. Попробуй ещё раз или открой разбор.';
    solution.open = ok;
  };
  return form;
}

function start({cards, weeks, date}) {
  const key = 'de-learn.business.v1';
  const index = new Map(cards.map(c => [c.id,c]));
  const week = card => Math.floor((card.id-1)/2);
  const pad = n => String(n).padStart(2,'0');
  const done = new Set();
  let current, showAll = false;
  const list = $('lessons');
  const detail = $('detail');
  const format = $('format');
  const toggle = $('toggle');
  format.value = 'any';
  try {
    const state = JSON.parse(localStorage.getItem(key) || '{}');
    if (Array.isArray(state.done)) state.done.filter(id => index.has(id)).forEach(id => done.add(id));
    current = state.current;
  } catch { $('storage').hidden = false; }
  function save() {
    try {
      const raw=JSON.stringify({done:[...done],current});
      if(localStorage.getItem(key)!==raw){
        localStorage.setItem(key,raw);
        dispatchEvent(new CustomEvent('de-saved',{detail:'business'}));
      }
      $('storage').hidden = true;
    } catch { $('storage').hidden = false; }
  }
  function visible() {
    return cards.filter(c => (showAll || !done.has(c.id)) &&
      ({any:true,phone:!c.pc,pc:c.pc,audio:c.audio,ru:!c.en})[format.value]);
  }
  function viewAll() {
    format.value = 'any';
    showAll = true;
    current = cards[0].id;
    render(true);
  }
  function render(move=false) {
    const selected = visible();
    if (!selected.some(c=>c.id===current)) current = selected[0]?.id;
    $('count').textContent = 'Готово ' + done.size + ' из ' + cards.length;
    $('progress').value = done.size;
    $('left').setAttribute('aria-pressed',String(!showAll));
    $('all').setAttribute('aria-pressed',String(showAll));
    toggle.textContent = 'План занятий · ' + (format.value === 'any' ? (showAll ? 'все' : 'осталось') : format.selectedOptions[0].textContent) + ' (' + selected.length + ')';
    list.replaceChildren();
    let prev;
    selected.forEach(c => {
      const w = week(c);
      if (prev !== w) list.append(make('h3',(w+1)+' · '+weeks[w]));
      prev = w;
      const b = button('',()=>{ current=c.id; render(true); }, done.has(c.id)?'done':'');
      if (c.id===current) b.setAttribute('aria-current','step');
      const num = make('span',done.has(c.id)?'✓':pad(c.id),'num');
      if (done.has(c.id)) num.setAttribute('aria-label','Выполнено');
      const caption = make('span',c.title);
      const authors = c.sources.map(s=>s.title.split(' · ')[0]).filter(s=>s!=='Продолжение');
      caption.append(make('small',[...new Set(authors)].join(' · '),'authors'));
      b.append(num,caption);
      list.append(b);
    });
    detail.replaceChildren();
    if (current) {
      const c = index.get(current);
      const meta = make('div',null,'meta');
      const level = ['Базовый','Базовый','Базовый','Средний','Средний','Продвинутый'][week(c)];
      meta.append(make('b','Шаг '+pad(c.id)+' · Неделя '+(week(c)+1)),make('span',c.minutes+' мин'),make('span',level),make('span',c.en?'EN':'RU'));
      if (c.audio) meta.append(make('span','+ аудио EN'));
      if (c.pc) meta.append(make('span','Таблица на ПК'));
      const visual = make('div',null,'visual');
      c.visual.lanes[0].steps.forEach(step=>{
        const part = make('div');
        part.append(make('small',step.title),make('strong',step.value));
        visual.append(part);
      });
      const oral = make('details');
      oral.append(make('summary','Как объяснить на собеседовании'),make('h3',c.interview.question),make('p',c.interview.answer));
      const sources = make('section',null,'sources');
      sources.append(make('h3','Открытые материалы','label'));
      for (const s of c.sources) {
        const a = make('a',s.title+' ↗');
        a.href = s.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        sources.append(a,make('p',s.guide));
      }
      meta.append(button('К материалам ↓',()=>{
        sources.scrollIntoView({block:'start'});
        sources.querySelector('a').focus({preventScroll:true});
      },'jump'));
      const tail = make('div',null,'tail');
      const at = selected.indexOf(c);
      if (at>0) tail.append(button('← Назад',()=>{ current=selected[at-1].id; render(true); }));
      if (done.has(c.id)) {
        tail.append(button('Вернуть в план',()=>{ done.delete(c.id); render(); }));
        if (at+1 < selected.length) tail.append(button('Дальше →',()=>{ current=selected[at+1].id;render(true); },'primary'));
      } else {
        tail.append(button('Отметить выполненным ✓',()=>{
          done.add(c.id);
          current = selected[at+1]?.id || selected.find(x=>!done.has(x.id))?.id || c.id;
          render(true);
        },'primary'));
      }
      detail.append(meta,make('h2',c.title),make('p',c.context,'context'),visual,exercise(c),oral,sources,tail);
    } else {
      const complete = done.size===cards.length;
      detail.append(make('h2',complete?'Практикум пройден':'Подходящих занятий не осталось'),
        make('p',complete?'Все шаги отмечены. Можно вернуться к любому разбору.':'Поменяй формат или открой весь план.','empty'),
        button('Показать все занятия',viewAll,'primary'));
    }
    if (move) {
      toggle.setAttribute('aria-expanded','false');
      const heading = detail.querySelector('h2');
      heading.tabIndex = -1;
      heading.focus({preventScroll:true});
      window.scrollTo(0,0);
    }
    save();
  }
  $('scope').textContent = weeks.length+' недель · '+cards.length+' заданий с разбором · Бесплатно';
  $('method').textContent = 'Материалы проверены '+date+'. Время указано для одного упражнения. Здесь собраны выбранные фрагменты, примеры и задачи для самопроверки. Суммы и ставки приведены для учебных расчётов.';
  $('progress').max = cards.length;
  $('lock').onclick = () => location.reload();
  toggle.onclick = () => toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded')!=='true'));
  $('left').onclick = () => {showAll=false;render();};
  $('all').onclick = () => {showAll=true;render();};
  format.onchange = ()=>render();

  // One bit per stable exercise ID. The extra character catches mistyped codes.
  function encode(n) {
    return 'B1-' + n.toString(36).padStart(3,'0').toUpperCase() + '-' + (n%31).toString(36).toUpperCase();
  }
  function updateCode() {
    $('code').value=encode([...done].reduce((n,id)=>n|(1<<(id-1)),0));
  }
  $('sync').onclick = () => {
    updateCode();
    $('other').value = $('notice').textContent = '';
    $('transfer').showModal();
  };
  $('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText($('code').value);
      $('notice').textContent='Код скопирован.';
    } catch {
      $('code').select();
      $('notice').textContent='Скопируй выделенный код вручную.';
    }
  };
  $('import').onsubmit = e => {
    e.preventDefault();
    const code = $('other').value.trim().toUpperCase();
    const n = parseInt(code.slice(3,6),36);
    if(!Number.isInteger(n)||n<0||n>=2**cards.length||code!==encode(n)){
      $('notice').textContent='Проверь код. Используй код из бизнес-практикума.';
      return;
    }
    const previous=done.size;
    cards.forEach(c=>{if(n&(1<<(c.id-1)))done.add(c.id);});
    updateCode();
    $('notice').textContent='Добавлено отметок — '+(done.size-previous)+'. Новый код можно перенести обратно.';
    $('other').value='';
    render();
  };
  render();
  return raw=>{
    const state=JSON.parse(raw);
    done.clear();
    state.done.filter(id=>index.has(id)).forEach(id=>done.add(id));
    current=state.current;
    showAll=done.has(current);
    format.value='any';
    render();
  };
}
