import './cluster-orders.mjs?v=1'
import {walkHTML} from './walk.mjs?v=1'
const search = document.querySelector('#search');
const section = document.querySelector('#section');
const topic = document.querySelector('#topic');
const status = document.querySelector('#status');
const results = document.querySelector('#cards');
const modes = document.querySelectorAll('input[name="mode"]');

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function disclosure(label, text, tag = 'p') {
  const details = document.createElement('details');
  details.append(element('summary', label), element(tag, text));
  return details;
}

function renderDetails(card) {
  if (!card.details?.length) return null;

  const list = document.createElement('dl');
  for (const { title, text } of card.details) {
    list.append(element('dt', title), element('dd', text));
  }
  const details = document.createElement('details');
  details.append(element('summary', 'Разобрать подробнее'), list);
  return details;
}

function renderExampleTable({ caption, columns, rows }) {
  const table = document.createElement('table');
  table.append(element('caption', caption));
  const header = table.createTHead().insertRow();
  for (const column of columns) {
    const cell = element('th', column);
    cell.scope = 'col';
    header.append(cell);
  }
  const body = table.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    row.append(...values.map((value,i) => {
      const td=element('td', value);
      td.dataset.column=columns[i];
      return td;
    }));
  }
  const wrapper = document.createElement('div');
  wrapper.className = 'example-table' + (columns.length>=4?' compact-records':'');
  wrapper.append(table);
  return wrapper;
}

function renderIndexDemo() {
  const root = document.querySelector('#index-demo').content.firstElementChild.cloneNode(true);
  const buttons = root.querySelectorAll('[data-mode]');
  const explanation = element('p');
  explanation.className = 'ix-explanation';
  root.append(explanation);
  function choose(mode) {
    const covered = mode === 'sum';
    root.classList.toggle('ix-covered', covered);
    root.querySelector('.ix-right .ix-root').textContent = covered ? 'Без обращения' : 'order_id = 314';
    root.querySelector('.ix-path').textContent = covered ? 'Ответ из некластерного индекса' : 'Key Lookup по № 314';
    explanation.textContent = covered
      ? 'В листе по клиенту уже есть сумма. Запрос покрыт, и искать полную строку не нужно.'
      : 'Адреса в листе по клиенту нет. SQL Server может взять из него номер 314 и по этому ключу найти адрес в полной строке заказа. Такой поиск называют Key Lookup.';
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  }
  for (const button of buttons) button.addEventListener('click', () => choose(button.dataset.mode));
  choose('address');
  return root;
}

function renderVisual(visual) {
  const { caption, lanes, kind } = visual;
  if (visual.walk || kind === 'pg-order-positions') {
    const holder = document.createElement('div');
    if (kind === 'pg-order-positions') holder.append(document.createElement('cluster-orders'));
    if (visual.walk) holder.insertAdjacentHTML('beforeend', walkHTML(visual));
    return holder;
  }
  if (kind === 'order-indexes' && document.querySelector('#index-demo')) return renderIndexDemo();
  const figure = document.createElement('figure');
  figure.className = 'study-visual';
  figure.append(element('figcaption', caption));

  for (const { label, steps, parallel } of lanes) {
    const lane = document.createElement('div');
    lane.className = 'visual-lane';
    if (label) {
      const heading = element('p', label);
      heading.className = 'visual-lane-label';
      lane.append(heading);
    }

    const flow = document.createElement('ol');
    flow.className = parallel ? 'visual-flow visual-flow-parallel' : 'visual-flow';
    for (const { title, value, kind = 'action' } of steps) {
      const step = document.createElement('li');
      step.className = 'visual-step';
      step.dataset.kind = kind;
      const icon = element('span', { data: '▤', file: '▱', action: '↳', result: '✓', issue: '!' }[kind]);
      icon.className = 'visual-icon';
      icon.setAttribute('aria-hidden', 'true');
      step.append(icon, element('strong', title), element('span', value));
      flow.append(step);
    }
    lane.append(flow);
    figure.append(lane);
  }
  return figure;
}

function formatCode(text, lang) {
  const code = document.createElement('code');
  if (!/sql|postgres/i.test(lang)) {
    code.textContent = text;
    return code;
  }
  const tokens = /--[^\n]*|'(?:''|[^'])*'|"(?:""|[^"])*"|\b(?:select|from|where|and|or|not|exists|in|between|is|null|as|on|with|recursive|group|order|by|limit|having|join|left|right|full|inner|outer|cross|using|over|partition|rows|preceding|following|unbounded|current|row|asc|desc|distinct|union|all|except|intersect|case|when|then|else|end|values|create|table|temp|index|insert|into|delete|update|set|returning|begin|commit|rollback|explain|analyze|filter|window|interval|date|timestamp|true|false)\b|\b\d+(?:\.\d+)?\b/gi;
  let offset = 0;
  for (const match of text.matchAll(tokens)) {
    const token = match[0];
    const span = element('span', token);
    span.className = token.startsWith('--') ? 'sql-comment'
      : /^['"0-9]/.test(token) ? 'sql-value' : 'sql-keyword';
    code.append(text.slice(offset, match.index), span);
    offset = match.index + token.length;
  }
  code.append(text.slice(offset));
  return code;
}

function codePanel(text, lang, result) {
  const panel = element('div');
  panel.className = 'code-panel';
  const bar = element('div');
  bar.className = 'code-bar';
  const pre = element('pre');
  pre.append(formatCode(text, lang));
  const copy = element('button', 'Копировать');
  copy.type = 'button';
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(text);
      copy.textContent = 'Скопировано';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(pre);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      copy.textContent = 'Код выделен';
    }
    setTimeout(() => { copy.textContent = 'Копировать'; }, 2000);
  });
  bar.append(element('span', lang), copy);
  panel.append(bar, pre);
  if (result) panel.append(element('p', result));
  return panel;
}

function appendExamples(parent, examples, practice, expanded = true) {
  for (const item of examples ?? []) {
    const text = item.practiceExample ? practice.example : item.code;
    const demo = element('details');
    demo.className = 'code-example';
    demo.open = expanded;
    demo.append(element('summary', item.title));
    if (item.practiceExample && practice.setup) {
      demo.append(element('p', practice.setup));
    }
    demo.append(codePanel(text, item.lang, item.result));
    parent.append(demo);
  }
}

function renderInterview(card, quiz) {
  const { question, answer, examples } = card.interview;
  const section = document.createElement('section');
  section.className = 'interview';
  const prompt = element('p', question);
  prompt.className = 'interview-question';
  const response = quiz ? disclosure('Показать ответ для собеседования', answer) : element('p', answer);
  response.className = 'interview-answer';
  section.append(element('h3', 'На собеседовании'), prompt, response);
  if (card.interview.visual) (quiz ? response : section).append(renderVisual(card.interview.visual));
  appendExamples(quiz ? response : section, examples, card.practice);
  if (card.interview.note) {
    (quiz ? response : section).append(disclosure('Что уточнить на собеседовании', card.interview.note));
  }
  if (!quiz) {
    const cue = element('p', 'В тетрадь · вопрос зелёной, ответ синей.');
    cue.className = 'interview-notebook';
    section.append(cue);
  }
  return section;
}

function renderCard(card, quiz, mockOnly = false) {
  const article = document.createElement('article');
  article.append(element('h2', mockOnly && card.mockTitle ? card.mockTitle : card.title));
  if (mockOnly && card.followups?.length && card.mockTitle) {
    renderFollowups(article, card, quiz);
    renderSources(article, card);
    return article;
  }

  if (quiz) {
    const solution = disclosure('Показать ответ', card.answer);
    const diagram = card.today?.visual ?? card.visual;
    if (diagram) solution.append(renderVisual(diagram));
    if (card.examples) appendExamples(solution, card.examples, card.practice);
    else if (card.interview?.examples) {
      const related=element('details');
      related.append(element('summary','Дополнительные примеры по теме'));
      appendExamples(related,card.interview.examples,card.practice);
      solution.append(related);
    }
    article.append(
      element('h3', 'Вопрос'),
      element('p', card.question),
      disclosure('Показать подсказку', card.hint),
      solution,
    );
  } else {
    if (card.context) {
      article.append(element('h3', 'Зачем это нужно'), element('p', card.context));
    }
    if (card.visual) article.append(renderVisual(card.visual));

    const summary = document.createElement('ul');
    for (const line of card.summary) {
      summary.append(element('li', line));
    }
    article.append(element('h3', 'Суть'), summary);

    if (card.takeaway) {
      const takeaway = element('p', card.takeaway);
      takeaway.className = 'takeaway';
      article.append(element('h3', 'Главное, что запомнить'), takeaway);
    }

    const example = element('p', card.example);
    example.className = 'example';
    article.append(element('h3', 'Пример'), example);
    for (const table of card.tables ?? []) {
      article.append(renderExampleTable(table));
    }

    if (card.diagram && !card.visual) {
      article.append(element('h3', 'Схема'), element('p', card.diagram));
    }

    const details = renderDetails(card);
    if (details) article.append(details);
  }

  if (card.interview) article.append(renderInterview(card, quiz));
  if (card.dbMock?.length) {
    const additional = card.dbMock.filter(item => !item.useInterview);
    if (additional.length) renderFollowups(article, { followups: additional }, quiz, 'Мок БД');
    const main = card.dbMock.find(item => item.useInterview);
    if (main) article.append(disclosure('Дополнение из «Мок БД»', main.note));
  }
  if (card.followups?.length) renderFollowups(article, card, quiz);

  if (card.practice) {
    const { dialect, setup, example, question, hint, answer, explanation } = card.practice;
    if (quiz) {
      const solution = element('details');
      solution.append(element('summary', 'Ответ на практику'), codePanel(answer, dialect, explanation));
      if(card.practice.visual) solution.append(renderVisual(card.practice.visual));
      article.append(
        element('h3', 'Практика · ' + dialect),
        ...(card.practice.scenario ? [element('p',card.practice.scenario)] : []),
        element('p', question),
        disclosure('Подсказка к практике', hint),
        solution,
      );
    } else {
      const practice = element('details');
      practice.append(element('summary', 'Практика · ' + dialect));
      if (card.interview?.examples?.some(item => item.practiceExample)) {
        practice.append(element('p', question), codePanel(answer, dialect, explanation));
      } else {
        if (setup) practice.append(element('p', setup));
        practice.append(codePanel(example, dialect));
      }
      article.append(practice);
    }
  }

  renderSources(article, card);
  return article;
}

function renderFollowups(article, card, quiz, title = 'Мок SQL') {
  const review = element('section');
  review.className = 'interview';
  review.append(element('h3', title));
  for (const { question, answer, examples, sql, note, card: source, visual } of card.followups) {
    const prompt = element('p', question);
    prompt.className = 'interview-question';
    const solution = element('div');
    solution.className = 'interview-answer';
    solution.append(element('p', answer));
    if (visual || source?.visual?.kind === 'order-indexes') solution.append(renderVisual(visual ?? source.visual));
    const demos = examples ?? (sql ? [{ title: 'SQL и результат', lang: 'PostgreSQL', code: sql }] : []);
    appendExamples(solution, demos, source?.practice ?? card.practice, !title.startsWith('Мок БД'));
    if (note) solution.append(disclosure('Что уточнить на собеседовании', note));
    if (!quiz && (title === 'Мок БД' || (title === 'Мок SQL' && visual))) {
      const extra = document.createElement('details');
      extra.append(element('summary', question), solution);
      review.append(extra);
    } else if (quiz) {
      const hidden = element('details');
      hidden.append(element('summary', 'Показать ответ'), solution);
      review.append(prompt, hidden);
    } else {
      review.append(prompt, solution);
    }
  }
  article.append(review);
}

function renderSources(article, card) {
  const sources = document.createElement('ul');
  for (const source of card.sources) {
    const item = document.createElement('li');
    const label = source.section + ' — ' + source.title;
    if (source.url) {
      const link = element('a', label);
      link.href = source.url;
      item.append(link);
    } else {
      item.textContent = label;
    }
    sources.append(item);
  }
  const references = document.createElement('details');
  references.append(element('summary', 'Источники'), sources);
  article.append(references);
}

function renderReview(article, item, count, quiz) {
  const { card, n, question, answer, examples, note, visual } = item;
  const heading = element('h2', question);
  heading.tabIndex = -1;
  const nav = document.createElement('nav');
  nav.className = 'db-nav';
  nav.setAttribute('aria-label', 'Переход по вопросам тренировки');
  function step(label, delta) {
    const button = element('button', label);
    button.type = 'button';
    const next = topic.selectedIndex + delta;
    button.disabled = !topic.options[next];
    button.addEventListener('click', () => {
      topic.selectedIndex = next;
      topic.dispatchEvent(new Event('change'));
      results.querySelector('h2').focus({ preventScroll: true });
      results.scrollIntoView({ block: 'start' });
    });
    return button;
  }
  nav.append(step('← Назад', -1), element('span', n + ' из ' + count), step('Далее →', 1));
  article.append(nav, heading);
  const solution = quiz ? disclosure('Показать ответ', answer) : document.createElement('div');
  if (!quiz) solution.append(element('p', answer));
  solution.className = 'db-answer';
  const diagram = visual ?? (card.interview?.question === question ? card.visual : null);
  if (diagram) solution.append(renderVisual(diagram));
  if (note) solution.append(disclosure('Что важно уточнить', note));
  appendExamples(solution, examples, card.practice, false);
  const link = element('a', 'Открыть полную карточку');
  link.href = '?card=' + encodeURIComponent(card.id);
  solution.append(link);
  article.append(solution);
}

async function start() {
  const response = await fetch('./cards.json?v=walk1', { cache: 'no-cache' });
  if (!response.ok) throw new Error('Не удалось загрузить карточки');
  const cards = await response.json();
  const dbQuestions = cards.flatMap(card => (card.dbMock ?? []).map(item => ({
    card, ...(item.useInterview ? card.interview : {}), ...item
  })));
  const rounds = new Map([['Мок БД', dbQuestions]]);
  for (const card of cards) {
    for (const item of [card.interview, ...(card.followups ?? []), ...(card.dbMock ?? [])]) {
      for (const [name, n] of Object.entries(item?.rounds ?? {})) {
        if (!rounds.has(name)) {
          rounds.set(name, []);
          section.add(new Option(name, name), section.options.namedItem('sql-rounds-end'));
        }
        rounds.get(name).push({ card, ...item, n });
      }
    }
  }
  for (const questions of rounds.values()) questions.sort((a, b) => a.n - b.n);
  const params = new URLSearchParams(location.search);
  const initialRound = params.get('round');
  if (rounds.has(initialRound)) section.value = initialRound;

  function render() {
    const selected = cards.find(card => card.id === topic.value);
    const quiz = document.querySelector('input[name="mode"]:checked').value === 'quiz';
    const round = rounds.get(section.value);
    if (round) {
      const item = round.find(q => String(q.n) === topic.value);
      results.replaceChildren();
      if (!item) return;
      const article = document.createElement('article');
      if (section.value !== 'Мок БД') {
        renderReview(article, item, round.length, quiz);
        const url = new URL(location.href);
        url.searchParams.delete('card');
        url.searchParams.set('round', section.value);
        url.searchParams.set('q', item.n);
        history.replaceState(null, '', url);
      } else {
        renderFollowups(article, { followups: [item] }, quiz, section.value + ' · ' + item.n + ' из ' + round.length);
      }
      renderSources(article, item.card);
      results.append(article);
      return;
    }
    results.replaceChildren(...(selected ? [renderCard(selected, quiz, section.value === 'Мок SQL')] : []));
  }

  function filterTopics() {
    const query = search.value.trim().toLocaleLowerCase('ru');
    const previous = topic.value;
    const round = rounds.get(section.value);
    const direct = round?.filter(item => item.question.toLocaleLowerCase('ru').includes(query));
    const matches = direct?.length ? direct : round ? round.filter(item =>
      [item.question, ...item.card.terms].join(' ').toLocaleLowerCase('ru').includes(query)
    ) : cards.filter(card => {
      const questions = [...(card.followups ?? []), ...(card.dbMock ?? [])].map(item => item.question);
      const terms = [card.title, card.mockTitle, card.interview?.question, ...card.terms, ...questions].join(' ').toLocaleLowerCase('ru');
      return terms.includes(query) &&
        (!section.value || card.sources.some(source => source.section === section.value));
    });
    topic.replaceChildren(...matches.map(card => {
      if (round) {
        const option = element('option', card.n + '. ' + card.question);
        option.value = String(card.n);
        return option;
      }
      const option = element('option', section.value === 'Мок SQL' && card.mockTitle ? card.mockTitle : card.title);
      option.value = card.id;
      return option;
    }));
    if (matches.some(card => (round ? String(card.n) : card.id) === previous)) topic.value = previous;
    topic.disabled = matches.length === 0;
    status.textContent = matches.length ? '' : 'По этому запросу в выбранном разделе карточек нет.';
    render();
  }

  search.addEventListener('input', filterTopics);
  section.addEventListener('change', () => {
    if ((!rounds.has(section.value) || section.value === 'Мок БД') && new URLSearchParams(location.search).has('round')) {
      history.replaceState(null, '', location.pathname);
    }
    filterTopics();
  });
  topic.addEventListener('change', render);
  for (const mode of modes) mode.addEventListener('change', render);
  filterTopics();
  const initialCard = params.get('card');
  if (!section.value && cards.some(card => card.id === initialCard)) {
    topic.value = initialCard;
    render();
  }
  const initialQuestion = params.get('q');
  if (rounds.get(initialRound)?.some(item => String(item.n) === initialQuestion)) {
    topic.value = initialQuestion;
    render();
  }
}

start().catch(() => {
  status.textContent = 'Не удалось загрузить карточки. Обнови страницу или проверь, запущен ли сервер.';
});
