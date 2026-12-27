// Run with node sync-server/client.test.mjs. No production requests or browser data.
import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {once} from 'node:events'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createAPI,maintain} from './api.mjs'
import {openDevice,reconcile,wrapCode,unwrapCode} from '../cloud-store.mjs'

const hex=()=>randomBytes(32).toString('hex')
const origin='https://avaricej.github.io'
const localPassword=()=>crypto.subtle.importKey('raw',randomBytes(32),'PBKDF2',false,['deriveKey'])

async function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'de-cloud-'))
  const first=hex(),second=hex(),shared=hex()
  const tokenFile=join(dir,'devices')
  let api
  t.after(async()=>{
    if(api?.listening)await new Promise(done=>api.close(done))
    rmSync(dir,{recursive:true,force:true})
  })
  writeFileSync(tokenFile,[first,second].join('\n'))
  api=createAPI({dir,tokenFile})
  api.listen(0,'127.0.0.1')
  await once(api,'listening')
  const loopback='http://127.0.0.1:'+api.address().port
  const requests=[]
  async function transport(address,options){
    const url=new URL(address)
    assert.equal(url.origin,'https://sync.sqlka.ru')
    assert.match(url.pathname,/^\/v1\/(today|listen|calendar|prompts|business)$/)
    assert.equal(url.search,'')
    assert.equal(options.credentials,'omit')
    assert.equal(options.redirect,'error')
    assert.equal(options.referrerPolicy,'no-referrer')
    const headers=new Headers(options.headers)
    headers.set('origin',origin)
    assert.ok(!JSON.stringify([address,...headers,options.body]).includes(shared))
    if(options.method==='PUT'){
      const body=JSON.parse(options.body)
      assert.deepEqual(Object.keys(body),['sealed'])
      assert.match(body.sealed,/^[A-Za-z0-9+/]+=*$/)
    }
    // Always fetch from the test server. The browser URL is only inspected above.
    const response=await fetch(loopback+url.pathname,{...options,headers})
    assert.equal(response.headers.get('access-control-allow-origin'),origin)
    assert.equal(response.headers.get('access-control-expose-headers'),'ETag')
    requests.push({method:options.method,status:response.status,
      match:headers.get('If-Match'),none:headers.get('If-None-Match')})
    return response
  }
  return {
    requests,transport,first,second,shared,
    history:scope=>maintain(dir,['history',scope]),
    writes:()=>requests.filter(x=>x.method==='PUT').length
  }
}

// A separate in-memory browser storage per device, with an adapter for each scope.
function browser(device){
  const data=new Map()
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}
  const entry=scope=>{
    const read=()=>storage.getItem(scope)
    const edit=raw=>storage.setItem(scope,raw)
    const adapter={scope,read,connected:()=>true,ready:()=>true,
      prepare:async raw=>({description:'ready',apply:()=>edit(raw)})}
    return {read,edit,adapter,sync:choice=>reconcile(device,storage,adapter,choice)}
  }
  return {device,storage,entry}
}

test('paired devices, per-scope encryption, stale edits and explicit conflict choices',async t=>{
  const f=await fixture(t)
  const master=await localPassword()
  async function pair(token){
    const code=token+'.'+f.shared
    const wrapped=await wrapCode(master,code)
    assert.ok(!wrapped.includes(token)&&!wrapped.includes(f.shared))
    const restored=await unwrapCode(master,wrapped)
    assert.ok(restored===code)
    return browser(await openDevice(restored,f.transport))
  }
  const pc=await pair(f.first),phone=await pair(f.second)
  assert.equal(pc.device.prefix,phone.device.prefix)
  await assert.rejects(unwrapCode(await localPassword(),await wrapCode(master,f.first+'.'+f.shared)))
  const a=pc.entry('today'),b=phone.entry('today')
  await a.sync()
  assert.equal(f.writes(),0)
  a.edit('Первое занятие')
  await a.sync()
  assert.deepEqual(f.requests.at(-1),{method:'PUT',status:201,match:null,none:'*'})
  await b.sync()
  assert.equal(b.read(),a.read())
  await b.sync()
  assert.deepEqual(f.requests.at(-1),{method:'GET',status:304,none:'"1"',match:null})
  assert.equal(f.writes(),1)
  b.edit('Ответ с телефона')
  await b.sync()
  assert.deepEqual(f.requests.at(-1),{method:'PUT',status:200,match:'"1"',none:null})
  await assert.rejects(pc.device.put('today','Устаревшая запись','"1"'),/changed/)
  assert.equal(f.requests.at(-1).status,412)
  await a.sync()
  assert.equal(a.read(),'Ответ с телефона')

  a.edit('Вариант с ПК')
  b.edit('Вариант с телефона')
  await b.sync()
  const conflict=await a.sync()
  assert.equal(conflict.description,'ready')
  assert.equal(a.read(),'Вариант с ПК')
  assert.equal((await pc.device.get('today')).raw,'Вариант с телефона')
  b.edit('Ещё одно изменение с телефона')
  await b.sync()
  const count=f.writes()
  await assert.rejects(a.sync({...conflict,side:'local'}),/changed/)
  const next=await a.sync()
  a.edit('Изменение после показа диалога')
  await assert.rejects(a.sync({...next,side:'remote'}),/changed/)
  assert.equal(a.read(),'Изменение после показа диалога')
  assert.equal(f.writes(),count)
  await a.sync({...await a.sync(),side:'remote'})
  assert.equal(a.read(),b.read())
  assert.equal(f.writes(),count)
  b.edit('На сервере')
  await b.sync()
  a.edit('Оставить мою версию')
  const decision=await a.sync()
  await a.sync({...decision,side:'local'})
  assert.equal(f.requests.at(-1).match,decision.tag)
  await b.sync()
  assert.equal(b.read(),'Оставить мою версию')

  for(const [scope,raw] of Object.entries({listen:'[2,5]',business:'{"done":[1]}',prompts:'{"extra":"тест"}',calendar:'0'})){
    const sender=phone.entry(scope),receiver=pc.entry(scope)
    sender.edit(raw)
    await sender.sync()
    await receiver.sync()
    await receiver.sync()
    assert.equal(receiver.read(),raw)
    assert.equal(f.history(scope).length,1)
  }
  const faulty=await openDevice(f.first+'.'+hex(),f.transport)
  const revoked=await openDevice(hex()+'.'+f.shared,f.transport)
  const before=f.writes()
  for(const [device,reason] of [[faulty,/key/],[revoked,/denied/]]){
    const bad=browser(device).entry('today')
    bad.edit('Нельзя перезаписывать')
    await assert.rejects(bad.sync(),reason)
    assert.equal(bad.read(),'Нельзя перезаписывать')
    assert.equal(f.writes(),before)
  }
  assert.equal(f.requests.at(-1).status,401)
  assert.equal((await pc.device.get('today')).raw,b.read())
})

test('an edit during GET or PUT is retained and syncs on retry',async t=>{
  const f=await fixture(t)
  let onGet,onPut
  const transport=async(url,options)=>{
    const res=await f.transport(url,options)
    if(options.method==='GET'&&onGet){const change=onGet;onGet=null;change()}
    if(options.method==='PUT'&&onPut){const change=onPut;onPut=null;change()}
    return res
  }
  const pc=browser(await openDevice(f.first+'.'+f.shared,transport))
  const phone=browser(await openDevice(f.second+'.'+f.shared,f.transport))
  const a=pc.entry('today'),b=phone.entry('today')
  b.edit('Вчера')
  await b.sync()
  onGet=()=>a.edit('Новый черновик')
  await assert.rejects(a.sync(),/changed/)
  assert.equal(a.read(),'Новый черновик')
  assert.equal(f.writes(),1)
  const conflict=await a.sync()
  assert.equal(conflict.tag,'"1"')
  onPut=()=>a.edit('Дополненный черновик')
  await assert.rejects(a.sync({...conflict,side:'local'}),/changed/)
  assert.equal(a.read(),'Дополненный черновик')
  assert.equal((await phone.device.get('today')).raw,'Новый черновик')
  await a.sync()
  assert.equal(f.requests.at(-1).match,'"2"')
  await b.sync()
  assert.equal(a.read(),b.read())
  assert.equal(b.read(),'Дополненный черновик')
  assert.equal(f.history('today').length,3)
  // If another tab changed the marker while reading, this tab must not take it over.
  const marker=pc.device.prefix+'today'
  onGet=()=>pc.storage.setItem(marker,'{}')
  await assert.rejects(a.sync(),/changed/)
  assert.equal(pc.storage.getItem(marker),'{}')
  assert.equal(f.history('today').length,3)
})
