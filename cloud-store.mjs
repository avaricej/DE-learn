const encoder=new TextEncoder(), decoder=new TextDecoder()
const service='https://sync.sqlka.ru/v1/'
const encode=bytes=>{
  let s=''
  for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192))
  return btoa(s)
}
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
const random=n=>crypto.getRandomValues(new Uint8Array(n))
const fingerprint=async s=>encode(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(s))))
const algorithm=(iv,scope)=>({name:'AES-GCM',iv,additionalData:encoder.encode('de-learn-v1/'+scope)})
async function seal(key,scope,text){
  const iv=random(12)
  const data=await crypto.subtle.encrypt(algorithm(iv,scope),key,encoder.encode(text))
  const buffer=new Uint8Array(iv.length+data.byteLength)
  buffer.set(iv);buffer.set(new Uint8Array(data),12)
  return encode(buffer)
}
async function unseal(key,scope,body){
  const buffer=decode(body)
  return decoder.decode(await crypto.subtle.decrypt(algorithm(buffer.slice(0,12),scope),key,buffer.slice(12)))
}
const localKey=(master,salt)=>crypto.subtle.deriveKey(
  {name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},master,
  {name:'AES-GCM',length:256},false,['encrypt','decrypt'])
export async function wrapCode(master,code){
  const salt=random(16)
  return encode(salt)+'.'+await seal(await localKey(master,salt),'device',code)
}
export async function unwrapCode(master,record){
  const [salt,body]=record.split('.')
  return unseal(await localKey(master,decode(salt)),'device',body)
}
function revision(response){
  const tag=response.headers.get('ETag')
  if(!/^"[1-9]\d{0,14}"$/.test(tag))throw Error('response')
  return tag
}
export async function openDevice(code,transport=fetch){
  if(!/^[a-f0-9]{64}\.[a-f0-9]{64}$/.test(code))throw Error('code')
  const [token,secret]=code.split('.')
  const key=await crypto.subtle.importKey('raw',Uint8Array.from(secret.match(/../g),part=>parseInt(part,16)),
    'AES-GCM',false,['encrypt','decrypt'])
  const prefix='de-cloud/base/'+(await fingerprint(secret)).slice(0,16)+'/'
  async function request(scope,headers,body){
    const response=await transport(service+scope,{
      method:body?'PUT':'GET',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
      signal:AbortSignal.timeout(10000),cache:'no-store',
      headers:{Authorization:'Bearer '+token,...headers},body
    })
    if([401,403].includes(response.status))throw Error('denied')
    if(response.status===413)throw Error('size')
    if(response.status===412)throw Error('changed')
    return response
  }
  async function get(scope,tag){
    const res=await request(scope,tag?{'If-None-Match':tag}:{})
    if(res.status===304&&tag&&revision(res)===tag)return {tag,same:true}
    if(res.status===404&&(await res.json()).code==='missing')return null
    if(res.status!==200)throw Error('response')
    const {sealed}=await res.json()
    if(typeof sealed!=='string'||sealed.length>4194304)throw Error('response')
    let value
    try{value=JSON.parse(await unseal(key,scope,sealed))}catch{throw Error('key')}
    if(typeof value?.raw!=='string'||!Number.isSafeInteger(value.at))throw Error('data')
    return {raw:value.raw,at:value.at,tag:revision(res)}
  }
  async function put(scope,raw,tag){
    const sealed=await seal(key,scope,JSON.stringify({raw,at:Date.now()}))
    if(sealed.length>4194304)throw Error('size')
    const cond=tag?{'If-Match':tag}:{'If-None-Match':'*'}
    const res=await request(scope,{'Content-Type':'application/json',...cond},JSON.stringify({sealed}))
    if(![200,201].includes(res.status)||(await res.json()).ok!==true)throw Error('response')
    return revision(res)
  }
  return {get,put,prefix}
}

// The marker refers to the last local value actually acknowledged by both sides.
// A dirty or unpaired browser never silently replaces a different server copy.
export async function reconcile(device,storage,adapter,choice){
  const {scope,read,prepare}=adapter
  const key=device.prefix+scope
  const meta=storage.getItem(key), base=meta&&JSON.parse(meta)
  const raw=read(), hash=raw===null?null:await fingerprint(raw)
  const remote=await device.get(scope,raw===null||choice?null:base?.tag)
  const check=()=>{
    if(read()!==raw||storage.getItem(key)!==meta||!adapter.ready())throw Error('changed')
  }
  check()
  if(!remote&&base)throw Error('missing')
  if(!remote&&!raw)return
  if(choice&&(choice.tag!==remote?.tag||choice.hash!==hash))throw Error('changed')
  const mark=(tag,hash)=>storage.setItem(key,JSON.stringify({tag,hash}))
  if(remote?.same&&hash===base.hash)return
  if(remote&&!remote.same){
    if(remote.raw===raw){mark(remote.tag,hash);return}
    const {apply,description}=await prepare(remote.raw)
    const incoming=await fingerprint(remote.raw)
    check()
    if(!choice&&raw!==null&&hash!==base?.hash){
      return {tag:remote.tag,hash,description,at:remote.at}
    }
    if(choice?.side!=='local'){
      apply()
      mark(remote.tag,incoming)
      return
    }
  }
  if(!raw)throw Error('changed')
  const tag=await device.put(scope,raw,remote?.tag)
  // While PUT was in flight the user could have edited again or another tab synced.
  if(storage.getItem(key)!==meta||!adapter.connected())throw Error('changed')
  mark(tag,hash)
  if(read()!==raw)throw Error('changed')
}

// Login is attempted only after this page has been decrypted successfully.
// Do not persist the login proof, session token or decrypted sync key.
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
const fromHex=value=>Uint8Array.from(value.match(/../g),s=>parseInt(s,16))
async function loginRequest(path,transport,proof){
  const response=await transport(service+path,{
    method:'GET',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
    signal:AbortSignal.timeout(4800),headers:proof?{Authorization:'Bearer '+proof}:{}
  })
  if(response.status===404)throw Error('setup')
  if(response.status===429)throw Error('later')
  if([401,403].includes(response.status))throw Error('login')
  if(response.status!==200)throw Error('response')
  return response.json()
}
async function startSession(master,transport){
  const info=await loginRequest('login',transport)
  if(info?.v!==1||!/^[0-9a-f]{64}$/.test(info.salt))throw Error('response')
  const material=new Uint8Array(await crypto.subtle.deriveBits({
    name:'PBKDF2',hash:'SHA-256',salt:fromHex(info.salt),iterations:600000
  },master,512))
  const key=await crypto.subtle.importKey('raw',material.subarray(32),'AES-GCM',false,['decrypt'])
  const session=await loginRequest('session',transport,hex(material.subarray(0,32)))
  material.fill(0)
  if(!/^[0-9a-f]{64}$/.test(session?.token)||!/^[0-9a-f]{120}$/.test(session?.sealed))throw Error('response')
  const raw=fromHex(session.sealed)
  let clear
  try{
    clear=new Uint8Array(await crypto.subtle.decrypt({
      name:'AES-GCM',iv:raw.subarray(0,12),additionalData:encoder.encode('DE-learn/login/v1')
    },key,raw.subarray(12)))
  }catch{throw Error('key')}
  const device=await openDevice(session.token+'.'+hex(clear),transport)
  clear.fill(0)
  return device
}

// Re-enter with the unlocked page's key once if the service restarted or the
// short-lived token expired. A changed sync key must never be used for a write.
export async function loginDevice(master,transport=fetch){
  let session=await startSession(master,transport)
  async function invoke(method,args){
    try{return await session[method](...args)}
    catch(err){
      if(err.message!=='denied')throw err
      const next=await startSession(master,transport)
      if(next.prefix!==session.prefix)throw Error('key')
      session=next
      return session[method](...args)
    }
  }
  return {prefix:session.prefix,get:(...args)=>invoke('get',args),put:(...args)=>invoke('put',args)}
}
