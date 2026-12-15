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
    row.append(...values.map(value => element('td', value)));
  }
  const wrapper = document.createElement('div');
  wrapper.className = 'example-table';
  wrapper.append(table);
  return wrapper;
}

function renderVisual({ caption, lanes }) {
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

function renderInterview({ question, answer }, quiz) {
  const section = document.createElement('section');
  section.className = 'interview';
  const prompt = element('p', question);
  prompt.className = 'interview-question';
  const response = quiz ? disclosure('Показать ответ для собеседования', answer) : element('p', answer);
  response.className = 'interview-answer';
  section.append(element('h3', 'На собеседовании'), prompt, response);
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
  if (mockOnly && card.followups?.length) {
    renderFollowups(article, card, quiz);
    renderSources(article, card);
    return article;
  }

  if (quiz) {
    article.append(
      element('h3', 'Вопрос'),
      element('p', card.question),
      disclosure('Показать подсказку', card.hint),
      disclosure('Показать ответ', card.answer),
    );
  } else {
    if (card.visual) article.append(renderVisual(card.visual));

    if (card.context) {
      article.append(element('h3', 'Зачем это нужно'), element('p', card.context));
    }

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

  if (card.interview) article.append(renderInterview(card.interview, quiz));
  if (card.dbMock?.length) {
    const additional = card.dbMock.filter(item => !item.useInterview);
    if (additional.length) renderFollowups(article, { followups: additional }, quiz, 'Мок БД');
    const main = card.dbMock.find(item => item.useInterview);
    if (main) article.append(disclosure('Что уточнить на собеседовании', main.note));
  }
  if (card.followups?.length) renderFollowups(article, card, quiz);

  if (card.practice) {
    const { dialect, setup, example, question, hint, answer } = card.practice;
    if (quiz) {
      article.append(
        element('h3', 'Практика · ' + dialect),
        element('p', question),
        disclosure('Подсказка к практике', hint),
        disclosure('Ответ на практику', answer, 'pre'),
      );
    } else {
      const practice = disclosure('Практика · ' + dialect, example, 'pre');
      if (setup) practice.insertBefore(element('p', setup), practice.lastChild);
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
  for (const { question, answer, sql, note } of card.followups) {
    const prompt = element('p', question);
    prompt.className = 'interview-question';
    const solution = element('div');
    solution.className = 'interview-answer';
    solution.append(element('p', answer));
    if (note) solution.append(disclosure('Что уточнить на собеседовании', note));
    if (sql) solution.append(disclosure('SQL и результат', sql, 'pre'));
    if (quiz) {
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

async function start() {
  const response = await fetch('./cards.json');
  if (!response.ok) throw new Error('Не удалось загрузить карточки');
  const cards = await response.json();
  const dbQuestions = cards.flatMap(card => (card.dbMock ?? []).map(item => ({
    card, ...item, ...(item.useInterview ? card.interview : {})
  }))).sort((a, b) => a.n - b.n);

  function render() {
    const selected = cards.find(card => card.id === topic.value);
    const quiz = document.querySelector('input[name="mode"]:checked').value === 'quiz';
    if (section.value === 'Мок БД') {
      const item = dbQuestions.find(q => String(q.n) === topic.value);
      results.replaceChildren();
      if (!item) return;
      const article = document.createElement('article');
      renderFollowups(article, { followups: [item] }, quiz, 'Мок БД · ' + item.n + ' из ' + dbQuestions.length);
      renderSources(article, item.card);
      results.append(article);
      return;
    }
    results.replaceChildren(...(selected ? [renderCard(selected, quiz, section.value === 'Мок SQL')] : []));
  }

  function filterTopics() {
    const query = search.value.trim().toLocaleLowerCase('ru');
    const previous = topic.value;
    const dbMode = section.value === 'Мок БД';
    const matches = dbMode ? dbQuestions.filter(item =>
      [item.question, ...item.card.terms].join(' ').toLocaleLowerCase('ru').includes(query)
    ) : cards.filter(card => {
      const questions = [...(card.followups ?? []), ...(card.dbMock ?? [])].map(item => item.question);
      const terms = [card.title, card.mockTitle, card.interview?.question, ...card.terms, ...questions].join(' ').toLocaleLowerCase('ru');
      return terms.includes(query) &&
        (!section.value || card.sources.some(source => source.section === section.value));
    });
    topic.replaceChildren(...matches.map(card => {
      if (dbMode) {
        const option = element('option', card.n + '. ' + card.question);
        option.value = String(card.n);
        return option;
      }
      const option = element('option', section.value === 'Мок SQL' && card.mockTitle ? card.mockTitle : card.title);
      option.value = card.id;
      return option;
    }));
    if (matches.some(card => (dbMode ? String(card.n) : card.id) === previous)) topic.value = previous;
    topic.disabled = matches.length === 0;
    status.textContent = matches.length ? '' : 'По этому запросу в выбранном разделе карточек нет.';
    render();
  }

  search.addEventListener('input', filterTopics);
  section.addEventListener('change', filterTopics);
  topic.addEventListener('change', render);
  for (const mode of modes) mode.addEventListener('change', render);
  filterTopics();
}

start().catch(() => {
  status.textContent = 'Не удалось загрузить карточки. Обнови страницу или проверь, запущен ли сервер.';
});
