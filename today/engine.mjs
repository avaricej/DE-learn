// Pure learning logic. Dates are local calendar dates, never UTC timestamps.
export const pad = n => String(n).padStart(2, '0')
export function localDate(d = new Date()) {
  return [d.getFullYear(), pad(d.getMonth()+1), pad(d.getDate())].join('-')
}
export function plus(day, n) {
  const d = new Date(day+'T12:00:00')
  d.setDate(d.getDate()+n)
  return localDate(d)
}
export const blank = () => ({version:1, sessions:0, log:{}, due:{}, pc:0, current:null})
export function bank(data) {
  const all = [...data.reviews, ...data.lessons, ...data.builders, ...data.practice]
  return new Map(all.map(task=>[task.id, task]))
}

// Keep the daily queue short. A missed item gets priority on its next due day.
// Reserve a slot for unseen questions so hard items cannot lock the learner out.
function reviewIds(data, state, date, todayIds) {
  const today=new Set(state.log[date]?.items.map(r=>r.id))
  const available = data.reviews.map(q=>q.id).filter(id=>!today.has(id))
  const newIds = available.filter(id=>!state.due[id])
  const ready = Object.keys(state.due).filter(id => !todayIds.includes(id) && state.due[id].date <= date)
  const order = (a,b) => state.due[a].date.localeCompare(state.due[b].date)
  const errors = ready.filter(id=>!state.due[id].level).sort(order)
  const others = ready.filter(id=>state.due[id].level).sort(order)
  const fallback = available.filter(id=>state.due[id]).sort(order)
  const list = errors.length ? [errors[0], ...newIds.slice(0,1), ...errors.slice(1), ...others, ...newIds]
    : [...others.slice(0,1), ...newIds, ...others.slice(1)]
  return [...new Set([...list,...fallback,...data.reviews.map(q=>q.id)])].slice(0,2)
}

export function prepare(data, state, date) {
  const old = state.current
  // The last check counts even if the learner closed the feedback before the summary.
  if(old && !old.finished && old.answers.length===old.ids.length && old.answers.at(-1).date!==date) {
    proceed(state,old.answers.at(-1).date)
  }
  if (old && (!old.finished || old.finished===date)) return false
  const index = state.sessions % data.lessons.length
  const core = [data.lessons[index],data.builders[index],data.practice[index]].map(q=>q.id)
  const review = reviewIds(data, state, date, core)
  state.current = {index, ids:[...review,...core], pos:0, answers:[], hint:false, draft:null, opened:date}
  return true
}
export const currentTask=(state, tasks)=> tasks.get(state.current.ids[state.current.pos])
export const graded = state => state.current.answers[state.current.pos]
export function isRight(q, value) {
  if(q.parts) return Array.isArray(value) && value.length===q.parts.length && value.every((v,i)=>v===i)
  if(q.options) return value===q.correct
  const raw = String(value).trim().replace(/\s+/g,'').replace(',','.')
  return /^-?\d+(\.\d+)?$/.test(raw) && Number(raw)===Number(q.answer)
}
export function record(state,tasks,date,value) {
  const run=state.current
  if (run.finished || graded(state)) return false
  const q=currentTask(state,tasks)
  if (q.parts && (!Array.isArray(value)||value.length!==q.parts.length)) return false
  if (q.options && !q.options[value]) return false
  if (q.answer!=null && !String(value).trim()) return false
  return recordChecked(state,q,date,value,isRight(q,value))
}
export function recordChecked(state,q,date,value,correct){
  const run=state.current
  if(run.finished||graded(state)||run.ids[run.pos]!==q.id||typeof correct!=='boolean')return false
  const mark = correct ? (run.hint?1:2) : 0
  const repeat=state.log[date]?.items.some(r=>r.id===q.id)||false
  run.answers.push({value, mark, date, hint:run.hint,repeat})
  if(!repeat){
    logMark(state,date,{id:q.id,mark})
    state.due[q.id]=nextReview(date,mark,state.due[q.id])
  }
  run.draft=null
  return true
}
export function logMark(state,date,item) {
  const stats=state.log[date] ??= {solo:0,help:0,miss:0,items:[]}
  stats[['miss','help','solo'][item.mark]]++
  stats.items.push(item)
}
export function nextReview(date,mark,previous) {
  const level=mark===2 ? Math.min(5,(previous?.level||0)+1) : 0
  const delay=[1,1,3,7,14,30][level]
  return {level,date:plus(date,delay)}
}
export function proceed(state,date) {
  const run=state.current
  if (!graded(state)||run.finished) return false
  delete run.writing
  run.pos++
  run.hint=false
  run.draft=null
  if(run.pos===run.ids.length) {
    state.sessions++
    run.finished=date
  }
  return true
}
export function tally(log,day) {
  const {solo,help,miss}=log[day] || {solo:0,help:0,miss:0}
  const total=solo+help+miss
  return {total,solo,help,miss,score:total?Math.round((solo*10+help*5)/total*10)/10:null}
}
export function orderOf(q, round) {
  const positions = (q.parts||q.options).map((_,i)=>i)
  let seed=Array.from(q.id).reduce((v,c)=>((v*31+c.charCodeAt(0))>>>0),round+3)
  for(let i=positions.length-1;i>0;i--){
    seed = (Math.imul(1664525,seed)+1013904223)>>>0
    const j=Math.floor(seed/4294967296*(i+1))
    ;[positions[i],positions[j]]=[positions[j],positions[i]]
  }
  if(q.parts && isRight(q,positions))positions.push(positions.shift())
  return positions
}
