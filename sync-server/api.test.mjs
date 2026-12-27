// node --test sync-server/api.test.mjs
// Only a temporary SQLite file, synthetic payloads and an ephemeral loopback listener.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {randomBytes} from 'node:crypto'
import {once} from 'node:events'
import {mkdtempSync,writeFileSync,rmSync,statSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {request} from 'node:http'
import {createAPI, maintain} from './api.mjs'

test('device access, optimistic concurrency and bounded recovery',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'de-sync-test-'))
  const tokenFile=join(dir,'devices')
  let server
  t.after(async()=>{
    if(server?.listening)await new Promise(resolve=>server.close(resolve))
    rmSync(dir,{recursive:true,force:true})
  })
  writeFileSync(tokenFile,'\n')
  assert.throws(()=>createAPI({dir,tokenFile}))
  const first=randomBytes(32).toString('hex')
  const second=randomBytes(32).toString('hex')
  writeFileSync(tokenFile,first+'\r\n'+second+'\r\n\r\n')
  async function start(){
    server=createAPI({dir,tokenFile})
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    return 'http://127.0.0.1:'+server.address().port
  }
  let url=await start()
  const path='/v1/today', origin='https://avaricej.github.io'
  const headers={authorization:'Bearer '+first,origin}
  const other={authorization:'Bearer '+second,origin}
  const fresh={'if-none-match':'*'}
  const match=tag=>({'if-match':tag})
  const sample=()=>({sealed:randomBytes(40).toString('base64')})
  const put=(body,precondition=fresh,scope=path,auth=headers)=>
    fetch(url+scope,{method:'PUT',headers:{'content-type':'application/json',...auth,...precondition},body:JSON.stringify(body)})
  const get=(h=headers,s=path)=>fetch(url+s,{headers:h})
  const health=await fetch(url+'/health')
  assert.equal(health.status,200)
  assert.deepEqual(await health.json(),{ok:true})
  assert.equal((await get({})).status,401)
  assert.equal((await get({...headers,authorization:'Bearer '+randomBytes(32).toString('hex')})).status,401)
  const denied=await get({...headers,origin:origin+'.example.org'})
  assert.equal(denied.status,403)
  assert.equal(denied.headers.get('access-control-allow-origin'),null)
  const preflight=await fetch(url+path,{method:'OPTIONS',headers:{origin,
    'access-control-request-method':'PUT','access-control-request-headers':'authorization,content-type,if-match'}})
  assert.equal(preflight.status,204)
  assert.equal(preflight.headers.get('access-control-allow-origin'),origin)
  assert.match(preflight.headers.get('access-control-allow-headers'),/If-None-Match/)
  const missing=await get()
  assert.equal(missing.status,404)
  assert.deepEqual(await missing.json(),{code:'missing'})
  assert.equal((await get(headers,'/v1/unknown')).status,404)
  assert.equal((await get(headers,path+'?x=1')).status,404)
  assert.equal((await put(sample(),{})).status,428)
  assert.equal((await put(sample(),match('*'))).status,400)
  assert.equal((await put(sample(),match('"1"'))).status,412)
  assert.equal((await put(sample(),{...fresh,...match('"1"')})).status,400)
  assert.equal((await put({sealed:'not-base64'})).status,400)
  assert.equal((await put({...sample(),note:'text'})).status,400)
  assert.equal((await put(sample(),{'content-type':'text/plain',...fresh})).status,415)
  assert.equal((await fetch(url+path,{method:'DELETE',headers})).status,405)
  const oversized=await new Promise((resolve,reject)=>{
    const req=request(url+path,{method:'PUT',headers:{...headers,...fresh,
      'content-type':'application/json','content-length':'5000000'}},res=>{res.resume();resolve(res.statusCode)})
    req.on('error',reject)
    req.end()
  })
  assert.equal(oversized,413)

  const original=sample()
  const created=await put(original)
  assert.equal(created.status,201)
  const firstTag=created.headers.get('etag')
  assert.equal(firstTag,'"1"')
  assert.equal((await put(sample())).status,412)
  const read=await get(other)
  assert.equal(read.headers.get('access-control-expose-headers'),'ETag')
  assert.equal(read.headers.get('cache-control'),'no-store')
  assert.equal(read.headers.get('etag'),firstTag)
  assert.deepEqual(await read.json(),original)
  assert.equal((await get({...headers,'if-none-match':firstTag})).status,304)
  for(const scope of ['listen','business','calendar','prompts']){
    const value=sample()
    assert.equal((await put(value,fresh,'/v1/'+scope)).status,201)
    assert.deepEqual(await (await get(other,'/v1/'+scope)).json(),value)
  }

  const left=sample(),right=sample()
  const pair=await Promise.all([put(left,match(firstTag)),put(right,match(firstTag),path,other)])
  assert.deepEqual(pair.map(x=>x.status).sort(),[200,412])
  assert.deepEqual(await (await get()).json(),pair[0].status===200?left:right)
  assert.equal(maintain(dir,['restore','today','1']).revision,3)
  assert.deepEqual(await (await get()).json(),original)
  assert.equal((await put(sample(),match('"2"'))).status,412)
  assert.throws(()=>maintain(dir,['restore','today','23']))
  assert.throws(()=>maintain(dir,['backup','../outside.sqlite']))
  const {backup}=maintain(dir,['backup','saved.sqlite'])
  assert.ok(statSync(backup).size>0)
  assert.throws(()=>maintain(dir,['backup','saved.sqlite']))
  let last
  for(let i=3;i<12;i++){
    last=sample()
    assert.equal((await put(last,match('"'+i+'"'))).status,200)
  }
  const history=maintain(dir,['history','today'])
  assert.equal(history.length,10)
  assert.equal(history.at(-1).revision,3)
  assert.equal(history[0].revision,12)
  assert.ok(history.every(x=>!('sealed' in x)))
  assert.throws(()=>maintain(dir,['restore','today','1']))
  await new Promise(resolve=>server.close(resolve))
  writeFileSync(tokenFile,second)
  url=await start()
  assert.equal((await get()).status,401)
  assert.deepEqual(await (await get(other)).json(),last)
})
