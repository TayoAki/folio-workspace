const {randomBytes,createHash}=require('node:crypto')
const token=()=>randomBytes(32).toString('hex')
const digest=x=>createHash('sha256').update(x).digest('hex')
const valid=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x)
const limit=3_500_000
const ttl=7*24*60*60
function handler(store){
 return async (req,res)=>{
  res.setHeader('Cache-Control','private, no-store')
  const error=(status,message)=>res.status(status).json({error:message})
  if(req.method!=='POST'||req.headers['x-folio']!=='workspace'||
     req.headers.origin!=='https://'+req.headers.host||
     !req.headers['content-type']?.startsWith('application/json'))return error(403,'Invalid request')
  if(!store)return error(503,'Cloud sync requires a private Vercel Blob store. Your local pages still work.')
  const {action,key,data,revision,name}=req.body||{}
  const sid=req.headers.cookie?.match(/(?:^|; *)__Host-folio=([0-9a-f]{64})(?:;|$)/)?.[1]
  const cookie=(id,age)=>res.setHeader('Set-Cookie','__Host-folio='+id+'; Secure; HttpOnly; Path=/; SameSite=Strict; Max-Age='+age)
  const sessionPath=id=>'sessions/'+digest(id)+'.json'
  const userPath=id=>'accounts/'+id+'.json'
  async function login(id,account,secret){
    const next=token()
    await store.create(sessionPath(next),{id,expires:Date.now()+ttl*1000})
    cookie(next,ttl)
    return res.json({...account.value,revision:account.etag,key:secret})
  }
  try{
   if(action==='create'){
    if(typeof name!=='string'||!name.trim()||name.length>64)return error(400,'Enter a workspace name')
    if(!Array.isArray(data?.pages)||Buffer.byteLength(JSON.stringify(data))>limit)return error(413,'Workspace exceeds the 3.5 MB cloud limit')
    const secret=token(),id=digest(secret)
    const value={name:name.trim(),data}
    const {etag}=await store.create(userPath(id),value)
    return await login(id,{value,etag},secret)
   }
   if(action==='login'){
     if(!valid(key))return error(401,'Check your recovery key')
     const id=digest(key),account=await store.read(userPath(id))
     if(!account)return error(401,'Check your recovery key')
     return await login(id,account)
   }
   if(action==='logout'){
     if(sid)await store.remove(sessionPath(sid))
     cookie('',0);return res.json({ok:true})
   }
   const session=sid&&await store.read(sessionPath(sid))
   if(!session||session.value.expires<=Date.now())return error(401,'Sign in again with your recovery key')
   const path=userPath(session.value.id)
   const account=await store.read(path)
   if(!account)return error(401,'Workspace unavailable')
   if(action==='load')return res.json({...account.value,revision:account.etag})
   if(!revision||revision!==account.etag)return error(409,'Another device saved changes. Export this version before reloading.')
   if(action==='delete'){
     if(!valid(key)||digest(key)!==session.value.id)return error(403,'Check your recovery key')
     await store.remove(path,revision)
     cookie('',0)
     await store.remove(sessionPath(sid))
     return res.json({ok:true})
   }
   if(action!=='save'||!Array.isArray(data?.pages))return error(400,'Invalid workspace')
   if(Buffer.byteLength(JSON.stringify(data))>limit)return error(413,'Workspace exceeds the 3.5 MB cloud limit')
   const result=await store.update(path,{name:account.value.name,data},revision)
   return res.json({revision:result.etag})
  }catch(e){
   return e.name==='BlobPreconditionFailedError'?error(409,'Cloud version changed. Export before reloading.'):error(503,'Cloud storage unavailable. Export your changes.')
  }
 }
}
module.exports={handler}
