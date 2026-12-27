const {handler}=require('../lib/workspace')
const {get,put,del}=require('@vercel/blob')
const config={access:'private',addRandomSuffix:false,contentType:'application/json'}
const store={
 async read(path){
  const result=await get(path,{access:'private',useCache:false})
  if(!result)return null
  return {etag:result.blob.etag,value:await new Response(result.stream).json()}
 },
 create:(path,value)=>put(path,JSON.stringify(value),{...config,allowOverwrite:false}),
 update:(path,value,ifMatch)=>put(path,JSON.stringify(value),{...config,allowOverwrite:true,ifMatch}),
 remove:(path,ifMatch)=>del(path,ifMatch?{ifMatch}:{})
}
module.exports=handler(process.env.BLOB_READ_WRITE_TOKEN?store:null)
