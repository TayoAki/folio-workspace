const assert=require('node:assert/strict')
const {handler}=require('./lib/workspace')
const store=new Map()
let count=0
function write(path,value){const item={value,etag:String(++count)};store.set(path,item);return item}
const api=handler({read:path=>store.get(path),create:write,remove:path=>store.delete(path),update:(path,v,tag)=>{
  assert.equal(store.get(path).etag,tag);return write(path,v)
}})
async function call(body,cookie='',origin='https://test'){
 const res={code:200,status(n){this.code=n;return this},setHeader(k,v){if(k==='Set-Cookie')this.cookie=v.split(';')[0]},json(v){this.body=v}}
 await api({body,method:'POST',headers:{cookie,origin,host:'test','content-type':'application/json','x-folio':'workspace'}},res)
 return res
}
async function test(){
 const newUser={action:'create',name:'Account',data:{pages:[{title:'Private'}]}}
 assert.equal((await call(newUser,'','https://other')).code,403)
 assert.equal((await call({action:'load'})).code,401)
 const a=await call(newUser),b=await call({...newUser,data:{pages:[]}})
 const save={action:'save',revision:a.body.revision,data:{pages:[{title:'Edited'}]}}
 assert.equal((await call(save,b.cookie)).code,409)
 assert.equal((await call(save,a.cookie)).code,200)
 assert.equal((await call(save,a.cookie)).code,409)
 assert.equal((await call({action:'load'},b.cookie)).body.data.pages.length,0)
 const second=await call({action:'login',key:a.body.key})
 assert.equal(second.body.data.pages[0].title,'Edited')
 assert.equal(second.body.key,undefined)
 await call({action:'logout'},a.cookie)
 assert.equal((await call({action:'load'},a.cookie)).code,401)
 const remove={action:'delete',revision:second.body.revision,key:b.body.key}
 assert.equal((await call(remove,second.cookie)).code,403)
 assert.equal((await call({...remove,key:a.body.key},second.cookie)).code,200)
 assert.equal((await call({action:'login',key:a.body.key})).code,401)
 console.log('Cloud isolation, conflict, session and deletion checks passed')
}
test()
