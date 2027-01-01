// Synthetic data, loopback only. No site password, real keys or external requests.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createCipheriv, randomBytes, pbkdf2Sync} from 'node:crypto'
import {mkdtempSync, writeFileSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {enroll} from './enroll.mjs'
import {createAPI} from './api.mjs'
import {openDevice,loginDevice} from '../cloud-store.mjs'

const hex=()=>randomBytes(32).toString('hex')
const origin='https://avaricej.github.io'
function lesson(password){
  const salt=randomBytes(16),iv=randomBytes(12)
  const cipher=createCipheriv('aes-256-gcm',pbkdf2Sync(password,salt,600000,32,'sha256'),iv)
  return Buffer.concat([salt,iv,cipher.update('{"sample":true}'),cipher.final(),cipher.getAuthTag()]).toString('base64')
}

test('automatic sessions share progress with legacy devices, protect login and survive restarts',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'de-auto-'))
  const tokenFile=join(dir,'devices'),file=join(dir,'login.json')
  const oldToken=hex(),secret=hex(),password=hex(),data=lesson(password)
  let server,base
  const stop=async()=>{if(server?.listening)await new Promise(done=>server.close(done))}
  t.after(async()=>{await stop();rmSync(dir,{recursive:true,force:true})})
  writeFileSync(tokenFile,oldToken+'\n')
  async function start(){
    server=createAPI({dir,tokenFile})
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    base='http://127.0.0.1:'+server.address().port
  }
  await start()
  const key=await crypto.subtle.importKey('raw',Buffer.from(password),'PBKDF2',false,['deriveBits','deriveKey'])
  const transport=async(url,opts)=>{
    const dest=new URL(url)
    assert.equal(dest.origin,'https://sync.sqlka.ru')
    assert.equal(dest.search,'')
    assert.equal(opts.credentials,'omit')
    assert.equal(opts.redirect,'error')
    assert.ok(!JSON.stringify(opts).includes(password)&&!JSON.stringify(opts).includes(secret))
    return fetch(base+dest.pathname,{...opts,headers:{origin,...opts.headers}})
  }
  await assert.rejects(loginDevice(key,transport),/setup/)
  const manual=await openDevice(oldToken+'.'+secret,transport)
  await manual.put('today','from legacy')
  await stop()
  assert.throws(()=>enroll('wrong',secret,data))
  const config=enroll(password,secret,data)
  const stored=JSON.stringify(config)
  for(const v of [password,secret,oldToken])assert.ok(!stored.includes(v))
  writeFileSync(file,stored)
  await start()
  const get=(path,headers={})=>fetch(base+'/v1/'+path,{headers:{origin,...headers}})
  assert.equal((await get('login',{origin:'https://other.example'})).status,403)
  assert.deepEqual(Object.keys(await (await get('login')).json()).sort(),['salt','v'])
  assert.equal((await get('session',{authorization:'Bearer '+config.verifier})).status,401)
  assert.equal((await get('today')).status,401)
  const pc=await loginDevice(key,transport)
  const existing=await pc.get('today')
  assert.equal(existing.raw,'from legacy')
  await pc.put('today','from pc',existing.tag)
  const phone=await loginDevice(key,transport)
  const next=await phone.get('today')
  assert.equal(next.raw,'from pc')
  await stop()
  await start()
  await phone.put('today','from phone',next.tag)
  assert.equal((await pc.get('today')).raw,'from phone')
  assert.equal((await manual.get('today')).raw,'from phone')
  for(let i=0;i<6;i++)assert.equal((await get('session')).status,401)
  assert.equal((await get('session')).status,429)
  assert.equal((await manual.get('today')).raw,'from phone')
  await stop()
  writeFileSync(file,JSON.stringify({...config,sealed:hex()+config.sealed.slice(64)}))
  await start()
  await assert.rejects(loginDevice(key,transport),/key/)
})
