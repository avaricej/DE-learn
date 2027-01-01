import {mandarinOptions, mandarinTask} from '../calendar/mandarin.mjs?v=1'

export function mandarinPrompt(minutes, otherMinutes) {
  const goal = minutes <= 10 ? 'Одна знакомая реплика. Если я начинаю с нуля, научи здороваться.' :
    minutes < 30 ? 'Дай один короткий диалог и одно слово для чтения.' :
    'Включи слушание, разговор и немного чтения и письма.' + (minutes === 45 ? ' Оставь 5 минут на перерыв.' : '')
  return ['Сегодня на китайский у меня ' + minutes + ' мин.' + (otherMinutes ? ' Остальной план с перерывами занимает ' + otherMinutes + ' мин.' : ''),
    'Продолжи с места остановки по журналу CN. ' + goal,
    'Давай по одному действию. Если нужен звук, дай ссылку и скажи, где остановить запись. Дождись моего ответа.'].join(' ')
}

export function validMandarin(entry) {
  return entry == null || (typeof entry === 'object' && !Array.isArray(entry) &&
    (entry.note == null || typeof entry.note === 'string') &&
    (entry.minutes == null || (Number.isSafeInteger(entry.minutes) && entry.minutes > 0 && entry.minutes <= 240)))
}

export function drawMandarin({stage, ws, day, date, minutes, otherMinutes, save, change, escape:e}) {
  const previous = Object.keys(ws.days).filter(k => k < date && ws.days[k].mandarin?.note?.trim()).sort().at(-1)
  const last = previous && ws.days[previous].mandarin.note
  const q = mandarinPrompt(minutes, otherMinutes)
  const short = minutes <= 10
  stage.innerHTML = '<p class="kicker">Китайский · мандарин</p><h2>' +
    (short ? 'Одна фраза по памяти' : 'Занятие в CN') + '</h2>' +
    '<label for="cnMinutes">Сколько времени есть сегодня?</label><select id="cnMinutes">' + mandarinOptions(minutes) + '</select>' +
    (last ? '<div class="note"><b>В прошлый раз</b><p>' + e(last) + '</p></div>' : '') +
    '<p>' + mandarinTask(minutes) + '</p>' +
    '<p>Вставь запрос в чат <b>CN → Уроки</b> или просто напиши «Сегодня, ' + minutes + ' мин».</p>' +
    '<button type="button" class="primary" id="cnCopy">Скопировать запрос · ' + minutes + ' мин</button>' +
    '<p class="footline" id="cnStatus" role="status"></p>' +
    '<details class="help" id="cnRequest"><summary>Текст запроса</summary><textarea readonly aria-label="Запрос для урока" rows="5">' + e(q) + '</textarea></details>' +
    '<details class="help"><summary>Первое занятие · знакомство</summary>' +
    '<p>Выбери Slow и нажми ▶. Остановись после первого имени. Что ты услышал сразу после <b lang="zh-Hans" style="white-space:nowrap">我叫</b> (wǒ jiào, «меня зовут»)?</p>' +
    '<a class="out" target="_blank" rel="noreferrer noopener" href="https://taotaomandarin.com/lessons/hello">Открыть диалог со звуком ↗</a>' +
    '<p>Скажи вслух <b lang="zh-Hans">你好！我叫……</b> (Nǐ hǎo! Wǒ jiào …) и добавь своё имя. Попробуй ещё раз без текста.</p></details>' +
    '<label for="cnNote">С чего продолжить в следующий раз?</label>' +
    '<textarea id="cnNote" rows="2" maxlength="600" placeholder="Например, представился. Дальше — спросить имя.">' + e(day.mandarin?.note || '') + '</textarea>' +
    '<p class="footline">Заметка необязательна. В чат она не отправляется.</p>' +
    '<button type="button" class="primary" id="doneBlock">Готово · дальше →</button>'
  stage.querySelector('#cnMinutes').onchange = event => change(Number(event.target.value))
  stage.querySelector('#cnNote').oninput = event => {
    const row = day.mandarin ??= {}
    row.note = event.target.value
    save()
  }
  stage.querySelector('#cnCopy').onclick = async () => {
    const status = stage.querySelector('#cnStatus'), details = stage.querySelector('#cnRequest')
    try {
      await navigator.clipboard.writeText(q)
      status.textContent = 'Скопировано. Вставь в «Уроки» проекта CN.'
    } catch {
      details.open = true
      details.querySelector('textarea').select()
      status.textContent = 'Скопируй выделенный текст вручную.'
    }
  }
}
