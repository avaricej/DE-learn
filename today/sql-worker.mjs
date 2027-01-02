import {PGlite} from './pg-0.6.4/index.js'
import {checkSQL} from './sql-check.mjs?v=1'

// No persistent store, credentials or connection to the project database.
self.onmessage=async ({data:{id,sql}})=>{
  try{
    const db=await PGlite.create()
    self.postMessage({ready:true})
    self.postMessage({result:await checkSQL(db,id,sql)})
  }catch(error){
    console.error('SQL practice',error.message)
    self.postMessage({unavailable:true})
  }
}
