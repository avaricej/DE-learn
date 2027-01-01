import {mandarinChoices,mandarinDefault,mandarinKey} from './mandarin.mjs?v=1'

const prefix=mandarinKey('')
const modeKey='scheduleMode'
const names=['Сессия','Обычная учёба','Каникулы','Поиск работы']
const modeOK=m=>typeof m==='string'&&/^[0-3]$/.test(m)
const dateOK=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s+'T12:00Z'))&&
  new Date(s+'T12:00Z').toISOString().slice(0,10)===s
function datesIn(storage){
  const dates=[]
  for(let i=0;i<storage.length;i++){
    const key=storage.key(i)
    if(key?.startsWith(prefix)&&dateOK(key.slice(prefix.length)))dates.push(key.slice(prefix.length))
  }
  return dates.sort()
}

// The legacy four modes remain byte-for-byte identical when there are no overrides.
// After deleting the last override a paired client must still send an explicit reset.
export function readCalendar(storage,paired=false){
  const selected=storage.getItem(modeKey)
  const mode=modeOK(selected)?selected:null
  const dates={}
  for(const date of datesIn(storage)){
    const raw=storage.getItem(mandarinKey(date))
    const minutes=mandarinChoices.find(n=>String(n)===raw)
    if(minutes!==undefined&&minutes!==mandarinDefault)dates[date]=minutes
  }
  if(!Object.keys(dates).length)return mode??(paired?'0':null)
  return JSON.stringify({v:1,mode:mode??'0',dates})
}

export function parseCalendar(raw){
  if(typeof raw!=='string')throw Error('data')
  const packet=modeOK(raw)?{v:1,mode:raw,dates:{}}:JSON.parse(raw)
  if(packet?.v!==1||!modeOK(packet.mode)||!packet.dates||typeof packet.dates!=='object'||
     Array.isArray(packet.dates)||Object.keys(packet).some(k=>!['v','mode','dates'].includes(k)))throw Error('data')
  const dates=Object.entries(packet.dates)
  if(!dates.every(([date,n])=>dateOK(date)&&mandarinChoices.includes(n)&&n!==mandarinDefault))throw Error('data')
  const description=names[packet.mode]+' · китайский, особых дат: '+dates.length
  return {mode:packet.mode,dates:packet.dates,description}
}

// Restore exactly this selection, including days off and returns to the default.
// Never touch user notes, authentication or progress. Roll back a partial write.
export function applyCalendar(storage,raw){
  const packet=parseCalendar(raw)
  const updates=new Map([[modeKey,packet.mode]])
  for(const date of datesIn(storage))updates.set(mandarinKey(date),null)
  for(const [date,n] of Object.entries(packet.dates))updates.set(mandarinKey(date),String(n))
  const undo=[]
  const write=(k,v)=>v===null?storage.removeItem(k):storage.setItem(k,v)
  try{
    for(const [k,v] of updates){
      const old=storage.getItem(k)
      if(v===old)continue
      write(k,v)
      undo.push([k,old])
    }
  }catch{
    for(const [k,old] of undo.reverse())write(k,old)
    throw Error('storage')
  }
  return packet.mode
}
