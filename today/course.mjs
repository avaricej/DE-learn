import {logMark,nextReview} from './engine.mjs?v=2'

// This is the archive at launch. Never append new topics here. A new id can be
// inserted anywhere in the handbook, including before the SQL section.
const archive=new Set((
  'oltp-olap indexes index-overhead clustered-vs-nonclustered partitions partitioned-index shards shards-last-hour '+
  'shard-skew replication replication-sync-async single-vs-multi-primary replication-lag index-types btree-index '+
  'acid transaction-isolation cap postgresql-cap greenplum-cap mvcc wal table-storage backups database-cluster '+
  'cluster-pipeline base dwh dwh-architecture normalization normalization-1nf normalization-2nf normalization-3nf '+
  'sql-relations sql-select sql-aggregation sql-null sql-set-operations sql-joins sql-subqueries-cte sql-window-basics '+
  'sql-window-frames sql-query-plans sql-dates-strings sql-json sql-recursive-cte sql-transactions-locking '+
  'sql-functions-triggers sql-partition-pruning sql-time-series sql-cohorts sql-analyst-case sql-interview-top '+
  'sql-click-sessions sql-monthly-running sql-revenue-top'
).split(' '))
const recent=['scd-type-4','denormalization','star-schema','snowflake-schema','scd-type-0','scd-type-1','scd-type-2','scd-type-3']
const key=card=>'card:'+card.id
const text=s=>typeof s==='string'&&!!s.trim()
export const isCard=c=>c&&[c.id,c.title,c.context,c.question,c.answer].every(text)&&Array.isArray(c.summary)&&c.summary.every(text)
export const hasQuiz=c=>{
  const {options,correct}=c.today||{}
  return Array.isArray(options)&&options.length===3&&options.every(text)&&
    new Set(options.map(s=>s.trim())).size===3&&Number.isInteger(correct)&&correct>=0&&correct<3
}
export function catalog(list) {
  const cards=new Map()
  for(const c of list) if(isCard(c)&&!cards.has(c.id))cards.set(c.id,c)
  if(!cards.size)throw Error('empty catalog')
  return cards
}
export const historyFor=(state,c)=>state.course?.history[key(c)]
export const fresh=(cards,state)=>Array.from(cards.values()).filter(c=>
  !archive.has(c.id)&&!recent.includes(c.id)&&!historyFor(state,c))
export function recommend(cards,state,date){
  const added=fresh(cards,state)
  if(added.length)return added[0]
  const due=[...cards.values()].filter(c=>historyFor(state,c)?.date<=date)
    .sort((a,b)=>historyFor(state,a).date.localeCompare(historyFor(state,b).date))
  const missed=due.find(c=>!historyFor(state,c).level)
  const pending=recent.map(id=>cards.get(id)).find(c=>c&&!historyFor(state,c))
  return missed||pending||due[0]
}

// Keep a snapshot only while working. Edits and temporary network outages
// cannot change the answer key mid-question or invalidate a saved session.
export function begin(state,card,date){
  const course=state.course??={history:{}}
  if(course.active?.card.id!==card.id){
    course.active={card,step:'read',hint:false,draft:'',review:!!historyFor(state,card)}
  }
  course.paused=false
  course.offered=date
}
export function autoBegin(cards,state,date) {
  const run=state.current
  if(state.course?.active||state.course?.offered===date||run.finished||run.answers.length||
    run.hint||run.draft!=null||state.log[date]?.items.length)return false
  const next=recommend(cards,state,date)
  if(!next)return false
  begin(state,next,date)
  return true
}
export function assess(state,date,value){
  const course=state.course, task=course.active
  if(task?.step!=='question')return false
  const c=task.card, quiz=hasQuiz(c), id=key(c)
  if(quiz?(!Number.isInteger(value)||value<0||value>2):typeof value!=='boolean')return false
  const correct=quiz?value===c.today.correct:value
  const mark=correct?(task.hint?1:2):0
  const first=course.history[id]?.attempt!==date
  if(first){
    course.history[id]={...nextReview(date,mark,course.history[id]),attempt:date}
    if(quiz)logMark(state,date,{id,title:c.title,mark})
  }
  course.offered=date
  Object.assign(task,{step:'result',value,mark,first})
  return true
}
export function validCourse(c) {
  if(c==null)return true
  const a=c.active
  return !!c.history && typeof c.history==='object'&&!Array.isArray(c.history)&&
    Object.entries(c.history).every(([k,h])=>k.startsWith('card:')&&text(h?.date)&&text(h.attempt)&&Number.isInteger(h.level))&&
    (!a||(isCard(a.card)&&['read','question','result'].includes(a.step)&&typeof a.draft==='string'&&
      (a.step!=='result'||[0,1,2].includes(a.mark))))
}
