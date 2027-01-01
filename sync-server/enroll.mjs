// Stdin only, in an isolated, networkless Node 24 process. Never log secrets.
import {createHash,createCipheriv,createDecipheriv,pbkdf2Sync,randomBytes} from 'node:crypto'
import {readFileSync} from 'node:fs'

export function enroll(password,secret,lesson){
  if(!password||!/^[0-9a-f]{64}$/.test(secret))throw Error('input')
  // Authenticate the password against the already published Today payload.
  // Decrypted lesson contents are discarded and never written to disk.
  const buf=Buffer.from(lesson.trim(),'base64')
  if(buf.length<45)throw Error('lesson')
  const old=pbkdf2Sync(password,buf.subarray(0,16),600000,32,'sha256')
  const check=createDecipheriv('aes-256-gcm',old,buf.subarray(16,28))
  check.setAuthTag(buf.subarray(-16))
  check.update(buf.subarray(28,-16))
  check.final()

  const salt=randomBytes(32)
  const material=pbkdf2Sync(password,salt,600000,64,'sha256')
  const verifier=createHash('sha256').update(material.subarray(0,32).toString('hex')).digest('hex')
  const iv=randomBytes(12)
  const cipher=createCipheriv('aes-256-gcm',material.subarray(32),iv)
  cipher.setAAD(Buffer.from('DE-learn/login/v1'))
  const data=cipher.update(Buffer.from(secret,'hex'))
  const sealed=Buffer.concat([iv,data,cipher.final(),cipher.getAuthTag()]).toString('hex')
  return {v:1,salt:salt.toString('hex'),verifier,sealed}
}
if(process.argv[2]==='setup'){
  try{
    const [password,secret,...lesson]=readFileSync(0,'utf8').split('\n')
    process.stdout.write(JSON.stringify(enroll(password,secret,lesson.join('')))+'\n')
  }catch{
    console.error('СТОП. Проверь пароль DE-learn и доступность файла уроков. Ничего не изменено.')
    process.exitCode=1
  }
}
