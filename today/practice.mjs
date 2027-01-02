import {validPacks} from './packs.mjs?v=1-cn1'
import {validCnDraft,cnQuiz} from './mandarin.mjs?v=2'
import {validSpeech} from './speech.mjs?v=1'
import {localDate,plus} from './engine.mjs?v=3'

export const areas={
  mentor:'Курс ментора',topic:'Теория DE',sql:'SQL',python:'Python',pc:'Проект SQLka',
  mock:'Мок-собеседование',english:'Английский',mandarin:'Китайский',audio:'Аудиотека',
  business:'Бизнес',custom:'Своё занятие'
}
export const freshPractice=()=>({days:{},drafts:{},recent:{},reviews:{},count:0})
const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v)
const natural=n=>Number.isSafeInteger(n)&&n>=0
const validKind=k=>Object.hasOwn(areas,k)
export function validPractice(f){
  if(f==null)return true
  if(!validPacks(f.sets))return false
  if(f.lastScene!=null&&(!object(f.lastScene)||typeof f.lastScene.id!=='string'||typeof f.lastScene.title!=='string'))return false
  if(f.entries!=null&&(!Array.isArray(f.entries)||!f.entries.every(x=>validKind(x?.kind)&&typeof x.title==='string'&&natural(x.ms)&&validSpeech(x)&&
    (x.lesson==null||typeof x.lesson==='string')&&(x.phrase==null||typeof x.phrase==='string'))))return false
  return object(f)&&natural(f.count)&&[f.days,f.drafts,f.recent,f.reviews].every(object)&&
    Object.entries(f.days).every(([day,items])=>/^\d{4}-\d{2}-\d{2}$/.test(day)&&object(items)&&
      Object.entries(items).every(([k,x])=>validKind(k)&&natural(x?.ms)&&natural(x?.count)))&&
    Object.entries(f.drafts).every(([key,a])=>validKind(a?.kind)&&key===draftKey(a)&&natural(a.ms)&&validSpeech(a)&&
      typeof a.title==='string'&&typeof a.id==='string'&&validCnDraft(a)&&(!a.parts||Array.isArray(a.parts)))&&
    Object.entries(f.recent).every(([key,x])=>validKind(key)&&object(x)&&typeof x.id==='string')&&
    Object.values(f.reviews).every(x=>[0,1,2].includes(x?.mark)&&typeof x.date==='string')
}
export const draftKey=a=>a.kind+':'+a.id
export function totals(items={}){
  return Object.values(items).reduce((sum,x)=>({ms:sum.ms+x.ms,count:sum.count+x.count}),{ms:0,count:0})
}
export function duration(ms){
  const s=Math.floor(ms/1000), m=Math.floor(s/60)
  if(m<1)return s?s+' с':ms?'до 1 с':'0 мин'
  return (m>=60?Math.floor(m/60)+' ч ':'')+(m%60?m%60+' мин':'')+(m<60&&s%60?' '+s%60+' с':'')
}

// The plan never uses these marks. A first graded answer still has its full weight.
export function completePractice(f,a,date){
  if(f.drafts[draftKey(a)]!==a)return false
  const byKind=f.days[date]??={}
  const item=byKind[a.kind]??={ms:0,count:0}
  item.ms+=a.ms
  item.count++
  f.count++
  const last={id:a.id,title:a.title,note:a.note||'',date}
  const scene=a.kind==='english'&&a.id.startsWith('scene:')
  const generated=a.id.startsWith('set:')
  const recall=a.kind==='english'&&a.id.startsWith('recall:')
  if(scene){
    last.title=a.showName?.trim()||a.title
    last.phrase=a.phrase||''
    last.note=[a.bookmark,a.phrase,a.result,a.note].filter(Boolean).join(' · ')
    f.lastScene=last
  }
  // The latest notes remain readable without storing a full copy of every exercise.
  const entries=f.entries??=[]
  const row={date,kind:a.kind,title:a.subject?.trim()||last.title,ms:a.ms,note:last.note}
  const chineseQuiz=a.kind==='mandarin'&&cnQuiz(a.id)
  if(a.kind==='mandarin'&&(chineseQuiz||a.id.startsWith('cn-extra-')))row.lesson=a.id.split('-').at(-1)
  if(a.kind==='english'&&!generated){
    row.lesson=a.id.replace(/^recall:/,'')
    row.recall=recall
    row.written=last.written=scene?a.note||'':a.written||''
    row.phrase=scene?a.phrase||'':a.note||''
    if(a.wordQuiz)row.wordQuiz=a.wordQuiz
    if(a.meaningCheck)row.meaningCheck=a.meaningCheck
    if(!scene&&row.written)row.note=[row.written,row.note].filter(Boolean).join(' · ')
  }
  entries.push(row)
  if(entries.length>100)entries.shift()
  if(a.kind==='mock')last.next=(a.index||0)+1
  if(a.kind==='custom')Object.assign(last,{task:a.task,url:a.url})
  if(!scene&&!generated&&!recall&&!chineseQuiz)f.recent[a.kind]=last
  if((generated||chineseQuiz||a.kind==='topic')&&[0,1,2].includes(a.mark))f.reviews[a.id]={date,mark:a.mark,order:f.count}
  delete f.drafts[draftKey(a)]
  return true
}

// Prefer actual errors, then assisted attempts and old reviews. Rotate before repeating.
export function suggest(state,bank,date=localDate()){
  const f=state.free||freshPractice(), latest=new Map()
  for(const day of Object.keys(state.log).sort()){
    for(const {id,mark} of state.log[day].items)latest.set(id,{date:day,mark})
  }
  for(const [id,x] of Object.entries(state.course?.history||{})){
    if(!latest.has(id)&&x.attempt)latest.set(id,{date:x.attempt,mark:2})
  }
  for(const [id,x] of Object.entries(f.reviews)){
    if(!latest.has(id)||latest.get(id).date<=x.date)latest.set(id,x)
  }
  const active=new Set([...(state.current?.ids?.slice(state.current.pos)||[]),
    ...[state.course?.active,state.course?.other].filter(Boolean).map(a=>'card:'+a.card.id)])
  const choices=bank.map(x=>{
    const item=latest.get(x.id)
    const priority=!item ? 3 : item.mark<2 ? item.mark : item.date<=plus(date,-3)?2:4
    const used=f.reviews[x.id]
    const tier=active.has(x.id)?3:used?.date===date?(used.order===f.count?2:1):0
    return {...x,tier,priority,date:item?.date||'',order:used?.order||0}
  })
  choices.sort((a,b)=>a.tier-b.tier||a.priority-b.priority||a.date.localeCompare(b.date)||a.order-b.order)
  const pick=choices[0]
  if(!pick)return
  const reason=['В прошлый раз здесь была ошибка. Попробуй ещё раз без подсказки.',
    'В прошлый раз помогла подсказка. Попробуй ответить самостоятельно.',
    'Давно не повторяли. Последняя попытка — '+pick.date+'.',
    'Здесь ещё нет ответа. Попробуй новое задание.',
    'Короткое повторение знакомой темы.'][pick.priority]
  return {kind:pick.kind||'topic',id:pick.id,title:pick.title,reason}
}
