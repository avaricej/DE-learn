// A browser-local preference for one calendar date, shared by both pages.
// Only the number of minutes is stored here. Notes stay in encrypted Today data.
export const mandarinDefault = 30
export const mandarinChoices = [0, 10, 15, 20, 30, 45]
export const mandarinKey = date => 'de-cn-min-v1:' + date
const temporary = new Map()
export function mandarinMinutes(date) {
  if (temporary.has(date)) return temporary.get(date)
  try {
    const value = localStorage.getItem(mandarinKey(date))
    return mandarinChoices.find(n => String(n) === value) ?? mandarinDefault
  } catch { return mandarinDefault }
}
export function setMandarinMinutes(date, value) {
  if (!mandarinChoices.includes(value)) return false
  try {
    if (value === mandarinDefault) localStorage.removeItem(mandarinKey(date))
    else localStorage.setItem(mandarinKey(date), String(value))
    temporary.delete(date)
    return true
  } catch {
    temporary.set(date, value)
    return false
  }
}
export function mandarinOptions(minutes) {
  return mandarinChoices.map(n => '<option value="' + n + '"' + (n === minutes ? ' selected' : '') + '>' +
    (n ? n + ' мин' : 'Без занятия') + '</option>').join('')
}
export function mandarinTask(minutes) {
  if (minutes === 0) return 'Сегодня без китайского. Следующее занятие останется на том же месте.'
  if (minutes <= 10) return 'Повтори одну фразу и ответь без образца. Если начинаешь с нуля, научись здороваться.'
  if (minutes < 30) return 'Послушай одну реплику, повтори её и подставь своё слово. Найди его в тексте.'
  if (minutes === 45) return '30 мин на урок, 5 мин на перерыв и 10 мин на диалог с новым условием и короткий ответ.'
  return 'Послушай реплику, ответь вслух и набери одну фразу. В конце попробуй ещё раз без подсказки.'
}
