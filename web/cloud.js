// Keep cloud documents out of the local guest database.
let cloud=null, syncTimer, syncing=false, dirty=false, conflict=false
async function request(action,fields={}){
 const r=await fetch('/api/workspace',{method:'POST',headers:{'Content-Type':'application/json','X-Folio':'workspace'},body:JSON.stringify({action,...fields})})
 let body
 try{body=await r.json()}catch{throw Error('Cloud accounts require the Vercel deployment. Your local workspace is available here.')}
 if(!r.ok)throw Object.assign(Error(body.error||'Cloud request failed'),{status:r.status})
 return body
}
function syncStatus(msg){
 status=msg
 if($('#status'))$('#status').textContent=msg
 if($('#cloudStatus'))$('#cloudStatus').textContent=msg
}
function queueSync(){
 dirty=true
 if(conflict)return
 syncStatus('Saving…')
 clearTimeout(syncTimer)
 syncTimer=setTimeout(flushCloud,900)
}
async function flushCloud(){
 if(!cloud||syncing||!dirty||conflict)return
 syncing=true;dirty=false
 try{
   const r=await request('save',{revision:cloud.revision,data:state})
   cloud.revision=r.revision
   if(!dirty)syncStatus('Saved to cloud')
   else queueSync()
 }catch(e){
   dirty=true
   conflict=e.status===409
   syncStatus(conflict?'Conflict · export a copy':'Unsaved · account')
   cloud.error=e.message
 }finally{syncing=false}
}
function accounts(){
 if(!cloud){
   show('Cloud workspace','<p>Use a private recovery key to open your pages on another device. Creating a workspace uploads a copy of your current pages. The cloud copy has a 3.5 MB limit.</p><input id="accountName" maxlength="64" placeholder="Workspace name">'+btn('createCloud','CloudCheck','Create cloud workspace','primary')+'<p>Already have a workspace?</p><input id="key" type="password" autocomplete="off" placeholder="Recovery key">'+btn('loginCloud','ArrowRight','Sign in')+'<p class="muted" id="error"></p>')
 }else{
   show(cloud.name,'<p id="cloudStatus">'+esc(status)+'</p><p>'+esc(cloud.error||'Cloud edits save automatically. Sign out on shared devices.')+'</p>'+btn('retry','CloudCheck','Retry save')+btn('backup','Download','Export workspace')+btn('logout','ArrowRight','Sign out')+btn('deleteCloud','Trash2','Delete cloud workspace')+'<p id="error"></p>')
 }
}
async function accountAction(act,el){
 if(act==='account')return accounts()
 if(act==='retry'){await flushCloud();return accounts()}
 if(act==='deleteCloud')return show('Delete cloud workspace','<p>Deletion is permanent. Enter your recovery key to delete the account and all its cloud pages.</p><input id="key" type=password autocomplete=off>'+btn('destroy','Trash2','Permanently delete')+'<p id="error"></p>')
 el.disabled=true
 try{
   if(act==='logout'||act==='destroy'){
     if(syncing)throw Error('Save in progress. Please try again.')
     if(dirty&&!confirm('Discard unsaved cloud edits? Export a backup first if needed.'))return
     clearTimeout(syncTimer)
     if(act==='destroy')await request('delete',{key:$('#key').value.trim(),revision:cloud.revision})
     else await request('logout')
     dirty=false;cloud=null;sessionStorage.removeItem('folio-cloud')
     location.reload();return
   }
   const data=act==='createCloud'?await request('create',{name:$('#accountName').value,data:state}):
     act==='restoreCloud'?await request('load'):await request('login',{key:$('#key').value.trim()})
   validateWorkspace(data.data)
   cloud={name:data.name,revision:data.revision}
   state=data.data;revision++;dirty=false;conflict=false;status='Saved to cloud'
   sessionStorage.setItem('folio-cloud','1')
   modal.close();render()
   if(data.key){
     show('Save your recovery key','<p>This is the only way to sign in again. Store it in a password manager. Anyone with this key can access your pages.</p><textarea readonly id="token">'+esc(data.key)+'</textarea>'+btn('copy','Link2','Copy recovery key','primary'))
   }
 }catch(e){
   if(act==='restoreCloud'){sessionStorage.removeItem('folio-cloud');show('Cloud sync paused',esc(e.message)+'<p>Showing your local workspace. Sign in to reopen the cloud copy.</p>')}
   else if($('#error'))$('#error').textContent=e.message
   else show('Cloud workspace',esc(e.message))
 }finally{el.disabled=false}
}
function restoreCloud(){
 if(location.protocol==='https:'&&sessionStorage.getItem('folio-cloud')){
   show('Opening workspace…','')
   accountAction('restoreCloud',{})
 }
}
window.addEventListener('beforeunload',e=>{
 if(dirty||syncing){e.preventDefault();e.returnValue=''}
})
