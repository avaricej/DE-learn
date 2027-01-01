// Private, one-owner storage behind Caddy. No SQLka credentials, tables or cookies.
import {createServer} from 'node:http'
import {createHash,randomBytes,timingSafeEqual} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {existsSync, readFileSync} from 'node:fs'
import {basename, dirname, join, resolve} from 'node:path'

const origin='https://avaricej.github.io'
const scopes=new Set(['today','listen','calendar','business','prompts'])
const limit=4*1024*1024
const maxBody=limit+64
const keep=10
const tag=revision=>'"'+revision+'"'

function deviceTokens(filename){
  const lines=readFileSync(filename,'utf8').split(/\r?\n/).filter(Boolean)
  if(!lines.length||lines.some(s=>!/^[0-9a-f]{64}$/.test(s)))throw Error('Invalid device file')
  return lines.map(s=>Buffer.from(s,'ascii'))
}
function authorized(header,tokens){
  if(!/^Bearer [0-9a-f]{64}$/.test(header))return false
  const supplied=Buffer.from(header.slice(7),'ascii')
  let accepted=false
  for(const token of tokens)accepted=timingSafeEqual(supplied,token)||accepted
  return accepted
}

function openStore(dir,create){
  const file=join(dir,'progress.sqlite')
  if(!create&&!existsSync(file))throw Error('Missing store')
  const db=new DatabaseSync(file,{timeout:2000})
  try{
    db.exec('PRAGMA synchronous=FULL; PRAGMA trusted_schema=OFF;')
    if(create)db.exec(`
      CREATE TABLE IF NOT EXISTS versions(
        scope TEXT NOT NULL, revision INTEGER NOT NULL,
        created TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
        sealed TEXT NOT NULL,
        PRIMARY KEY(scope,revision)
      ) STRICT, WITHOUT ROWID;
    `)
    const current=db.prepare('SELECT revision FROM versions WHERE scope=? ORDER BY revision DESC LIMIT 1')
    const read=db.prepare('SELECT revision,sealed FROM versions WHERE scope=? ORDER BY revision DESC LIMIT 1')
    const history=db.prepare('SELECT revision,created,length(sealed) AS bytes FROM versions WHERE scope=? ORDER BY revision DESC')
    const old=db.prepare('SELECT sealed FROM versions WHERE scope=? AND revision=?')
    const insert=db.prepare('INSERT INTO versions(scope,revision,sealed) VALUES (?,?,?)')
    const trim=db.prepare('DELETE FROM versions WHERE scope=? AND revision<=?')

    // A restore also appends a new revision. An offline client can never overwrite it
    // using an old If-Match. Compare, insert and trim inside the same write lock.
    function append(scope,expected,sealed,restoreRevision){
      db.exec('BEGIN IMMEDIATE')
      try{
        const previous=current.get(scope)?.revision??0
        if(restoreRevision!==undefined){
          sealed=old.get(scope,restoreRevision)?.sealed
          if(!sealed)throw Error('Revision not found')
        }else if(previous!==expected){
          db.exec('ROLLBACK')
          return null
        }
        const next=previous+1
        insert.run(scope,next,sealed)
        trim.run(scope,next-keep)
        db.exec('COMMIT')
        return next
      }catch(error){
        if(db.isTransaction)db.exec('ROLLBACK')
        throw error
      }
    }
    return {
      read:scope=>read.get(scope), append,
      history:scope=>history.all(scope),
      backup:path=>db.prepare('VACUUM INTO ?').run(path),
      close:()=>db.close()
    }
  }catch(error){db.close();throw error}
}

// Administrative actions are available only to a local process in the container.
// No endpoint exposes old revisions, device names, backup paths or diagnostics.
export function maintain(dir,[command,arg,revision,...rest]){
  const store=openStore(dir,false)
  try{
    if(rest.length)throw Error('Unexpected argument')
    if(command==='backup'&&arg&&!revision){
      const dest=resolve(dir,arg)
      if(dirname(dest)!==resolve(dir)||!/^[-a-zA-Z0-9_]+\.sqlite$/.test(basename(dest))||existsSync(dest))
        throw Error('Expected new .sqlite file in data directory')
      store.backup(dest)
      return {backup:dest}
    }
    if(!scopes.has(arg))throw Error('Unknown scope')
    if(command==='history'&&!revision)return store.history(arg)
    if(command==='restore'&&/^[1-9]\d{0,14}$/.test(revision))
      return {scope:arg,revision:store.append(arg,null,null,Number(revision))}
    throw Error('Expected history, restore or backup')
  }finally{store.close()}
}

function send(res,status,body){
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
  res.end(body===undefined?undefined:JSON.stringify(body))
}
function fail(res,status,code){
  if(!res.req.complete)res.setHeader('Connection','close')
  send(res,status,{code})
}
async function payload(req){
  const chunks=[]
  let size=0
  for await(const chunk of req.iterator({destroyOnReturn:false})){
    size+=chunk.length
    if(size>maxBody)return {error:413}
    chunks.push(chunk)
  }
  let input
  try{input=JSON.parse(Buffer.concat(chunks,size).toString('utf8'))}catch{return {error:400}}
  const value=input?.sealed
  if(typeof value!=='string'||Object.keys(input).length!==1||value.length<40||
    value.length%4!==0||!/^[a-zA-Z0-9+/]+={0,2}$/.test(value))return {error:400}
  if(value.length>limit)return {error:413}
  return {value}
}

// Optional, single-owner login. The page key stays in the browser. Only the
// verifier, a salt and an encrypted copy of the sync key are provisioned here.
function passwordAccess(file){
  const config=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):null
  if(config&&(config.v!==1||!/^[0-9a-f]{64}$/.test(config.salt)||
    !/^[0-9a-f]{64}$/.test(config.verifier)||!/^[0-9a-f]{120}$/.test(config.sealed)))
    throw Error('Invalid login file')
  const digest=value=>createHash('sha256').update(value).digest()
  const sessions=new Map()
  const failures=[]
  const lifetime=12*60*60*1000
  function handle(req,res){
    if(!config)return fail(res,404,'disabled')
    if(req.headers.origin!==origin)return fail(res,403,'origin')
    if(req.method!=='GET')return fail(res,405,'method')
    if(req.url==='/v1/login')return send(res,200,{v:1,salt:config.salt})
    const now=Date.now()
    while(failures.length&&failures[0]<=now-60000)failures.shift()
    if(failures.length>=6){
      res.setHeader('Retry-After','60')
      return fail(res,429,'wait')
    }
    const auth=req.headers.authorization||''
    if(!/^Bearer [0-9a-f]{64}$/.test(auth)||
       !timingSafeEqual(digest(auth.slice(7)),Buffer.from(config.verifier,'hex'))){
      failures.push(now)
      return fail(res,401,'unauthorized')
    }
    for(const [id,end] of sessions)if(end<=now)sessions.delete(id)
    if(sessions.size>=256)sessions.delete(sessions.keys().next().value)
    const token=randomBytes(32).toString('hex')
    sessions.set(digest(token).toString('hex'),now+lifetime)
    return send(res,200,{token,sealed:config.sealed})
  }
  function accepts(header){
    if(!config||!/^Bearer [0-9a-f]{64}$/.test(header))return false
    return sessions.get(digest(header.slice(7)).toString('hex'))>Date.now()
  }
  return {handle,accepts}
}

export function createAPI({dir,tokenFile}){
  const login=passwordAccess(join(dirname(tokenFile),'login.json'))
  const tokens=deviceTokens(tokenFile)
  const store=openStore(dir,true)
  let writes=0
  async function handler(req,res){
    const {method,url,headers:h}=req
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Vary','Origin')
    if(h.origin!==undefined&&h.origin!==origin)return fail(res,403,'origin')
    if(h.origin===origin){
      res.setHeader('Access-Control-Allow-Origin',origin)
      res.setHeader('Access-Control-Expose-Headers','ETag')
    }
    if(url==='/health'&&method==='GET')return send(res,200,{ok:true})
    const scope=url.slice(4)
    const entry=url==='/v1/login'||url==='/v1/session'
    if(!entry&&(!url.startsWith('/v1/')||!scopes.has(scope)))return fail(res,404,'route')
    if(method==='OPTIONS'){
      res.setHeader('Access-Control-Allow-Methods','GET, PUT, OPTIONS')
      res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type, If-Match, If-None-Match')
      res.setHeader('Access-Control-Max-Age','600')
      return send(res,204)
    }
    if(entry)return login.handle(req,res)
    if(!authorized(h.authorization,tokens)&&!login.accepts(h.authorization)){
      res.setHeader('WWW-Authenticate','Bearer')
      return fail(res,401,'unauthorized')
    }
    if(method==='GET'){
      const row=store.read(scope)
      if(!row)return fail(res,404,'missing')
      res.setHeader('ETag',tag(row.revision))
      if(h['if-none-match']===tag(row.revision))return send(res,304)
      return send(res,200,{sealed:row.sealed})
    }
    if(method!=='PUT'){
      res.setHeader('Allow','GET, PUT, OPTIONS')
      return fail(res,405,'method')
    }
    const match=h['if-match'],none=h['if-none-match']
    if(match===undefined&&none===undefined)return fail(res,428,'precondition')
    const create=none==='*'&&match===undefined
    if(!create&&(none!==undefined||!/^"[1-9]\d{0,14}"$/.test(match)))return fail(res,400,'precondition')
    if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(h['content-type'])||h['content-encoding'])
      return fail(res,415,'type')
    if(Number(h['content-length'])>maxBody)return fail(res,413,'size')
    if(writes>=2)return fail(res,429,'busy')
    writes++
    try{
      const {value,error}=await payload(req)
      if(error)return fail(res,error,error===413?'size':'payload')
      const rev=store.append(scope,create?0:Number(match.slice(1,-1)),value)
      if(!rev)return fail(res,412,'conflict')
      res.setHeader('ETag',tag(rev))
      return send(res,create?201:200,{ok:true})
    }finally{writes--}
  }
  const server=createServer({
    requestTimeout:30000,headersTimeout:10000,keepAliveTimeout:5000,
    connectionsCheckingInterval:2000,maxHeaderSize:8192,joinDuplicateHeaders:true
  },(req,res)=>{
    handler(req,res).catch(()=>{
      if(!res.headersSent&&!res.destroyed)fail(res,503,'unavailable')
      else res.destroy()
    })
  })
  server.maxConnections=16
  server.once('close',store.close)
  return server
}

if(import.meta.main){
  process.umask(0o077)
  const dir=process.env.DATA_DIR||'/data'
  const tokenFile=process.env.TOKEN_FILE||'/run/secrets/devices'
  const args=process.argv.slice(2)
  try{
    if(args.length)console.log(JSON.stringify(maintain(dir,args),null,2))
    else{
      const server=createAPI({dir,tokenFile})
      server.listen(8787,'0.0.0.0')
      process.once('SIGTERM',()=>server.close())
      process.once('SIGINT',()=>server.close())
    }
  }catch{
    console.error(args.length?'Check backup name, scope, revision and data permissions.':
      'Cannot start sync. Check the device file and data directory permissions.')
    process.exitCode=1
  }
}
