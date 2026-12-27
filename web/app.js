const $=s=>document.querySelector(s), I=k=>icons[k]||''
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const uid=()=>'b'+crypto.randomUUID().slice(0,8)
const btn=(action,icon,label='',cls='')=>`<button class="${cls}" data-act="${action}" title="${esc(label||action)}">${I(icon)}${esc(label)}</button>`
const seed={active:'plan',pages:[{id:'plan',title:'Q1 business plan',blocks:[
 {type:'text',id:'intro',text:'We’re targeting {{forecast.B4}} in revenue this quarter. After operating expenses, that leaves {{forecast.D4}} in projected profit.'},
 {type:'sheet',id:'forecast',definitions:{B4:'Projected Q1 revenue before operating expenses',D4:'Projected Q1 operating profit, revenue less operating expenses'},title:'Financial projections',headers:['Month','Revenue','Expenses','Profit'],units:['','USD','USD','USD'],rows:[['January','10000','4000','=B1-C1'],['February','15000','5000','=B2-C2'],['March','20000','7000','=B3-C3'],['Total','=SUM(B1:B3)','=SUM(C1:C3)','=SUM(D1:D3)']]},
 {type:'deck',id:'review',title:'Investor presentation',at:0,slides:[{text:'Quarterly outlook\n{{forecast.B4}} revenue  ·  {{forecast.D4}} profit'},{text:'Operating expenses\nWe plan to spend {{forecast.C4}} across three months.'},{text:'March forecast\n{{forecast.D3}} in projected profit'}]},
 {type:'heading',id:'next',text:'Next steps'},{type:'task',id:'todo',text:'Review the forecast with the team'}]},
 {id:'guide',title:'Getting started',blocks:['Type / on an empty line to insert a block. Use the menu beside a block to move or remove it.','Select a cell to see its formula. Try =SUM(B1:B3) or =B1-C1. Use the table settings to assign dollars to a column.','Choose Link in a table to copy a live reference. Paste it into text or an editable slide.','Simulate previews a new input without changing the saved page. AI context shows the sources and dependencies.','Pages stay in this browser. Use Export workspace to keep a backup.'].map(text=>({type:'text',id:uid(),text}))}]}
let state=seed,db,engines={},selected,position,modal=$('dialog'),status='Local only',revision=0
const page=()=>state.pages.find(p=>p.id===state.active)
const graph=()=>calculate(page())
const block=id=>page().blocks.find(b=>b.id===id)
const mobile=()=>innerWidth<=840
if(mobile())document.body.classList.add('hide')
function save(){
  if(cloud)return queueSync()
  const version=++revision
  function note(msg){if(version===revision){status=msg;if($('#status'))$('#status').textContent=msg}}
  if(!db)return note('Unsaved · export a copy')
  note('Saving…')
  try{
    const tx=db.transaction('docs','readwrite')
    tx.objectStore('docs').put(state,'workspace')
    tx.oncomplete=()=>note('Saved locally')
    tx.onabort=()=>note('Unsaved · export a copy')
  }catch{note('Unsaved · export a copy')}
}
function sidebar(){
 $('aside').innerHTML=`<div class="brand">${I('Layers')} Folio<span class="grow"></span>${btn('sidebar','PanelLeft')}</div>
 ${btn('new','Plus','New page','outline')}${btn('search','Search','Search')}${btn('import','Upload','Import')}
 ${location.protocol==='https:'?btn('account','CloudCheck',cloud?cloud.name:'Cloud account'):''}
 <small>Workspace</small>${state.pages.map(p=>`<button data-act="open" data-page="${esc(p.id)}" class="${p===page()?'active':''}">${I('FileText')}<span class="clip">${esc(p.title||'Untitled')}</span></button>`).join('')}
 <div class="grow"></div>${btn('context','Database','AI context')}${btn('backup','Download','Export workspace')}`
}
function linked(text,g){
 const map=new Map(g.cells.map(c=>[c.id,c]))
 return esc(text).replace(/\{\{([\w-]+\.[A-Z]\d+)\}\}/g,(_,id)=>'<mark title="'+id+'">'+esc(format(map.get(id)))+'</mark>')
}
function slide(b,g){
 const s=b.slides[b.at], [title,...body]=linked(s.text,g).split('\n')
 return `<div class="slide ${s.image?'rendered':''}">${s.image?`<img alt="${esc(s.text)}" src="${esc(s.image)}">`:`<small>${esc(b.title)} &nbsp; / &nbsp; 0${b.at+1}</small><h2>${title}</h2><p>${body.join('\n')}</p>`}</div>
 <footer>${btn('prev','ChevronLeft')}${b.at+1} / ${b.slides.length}${btn('next','ChevronRight')}</footer>`
}
function content(b,g){
 if(['text','heading','task'].includes(b.type))return `<div class="row">${b.type==='task'?'<input type=checkbox '+(b.checked?'checked':'')+'>':''}<div contenteditable="plaintext-only" class="grow ${b.type==='heading'?'heading':'prose'}" data-hint="Type / for blocks">${linked(b.text,g)}</div></div>`
 let isSheet=b.type==='sheet'
 let bar=`<div class="bar"><span class="badge">${I(isSheet?'Table2':'Presentation')}</span><input class="name" aria-label="Block name" value="${esc(b.title)}">`
 if(!isSheet)return bar+`<span class="muted">${esc(b.preview||'')}</span>${btn('edit','Pencil','Edit')}${btn('present','Play','Present')}</div>`+slide(b,g)
 const map=new Map(g.cells.map(c=>[c.id,c]))
 return bar+btn('link','Link2','Link')+btn('settings','MoreHorizontal')+'</div><div class="scroll"><table style="min-width:'+ (36+120*b.headers.length)+'px"><thead><tr><th></th>'+
 b.headers.map((h,i)=>`<th>${col(i)} <input data-h="${i}" value="${esc(h)}"></th>`).join('')+'</tr></thead><tbody>'+
 b.rows.map((row,r)=>`<tr class="${row[0]==='Total'?'total':''}"><td>${r+1}</td>`+row.map((raw,c)=>{
 const id=b.id+'.'+col(c)+(r+1)
 return `<td><input aria-label="${col(c)+(r+1)}" data-cell="${id}" data-r="${r}" data-c="${c}" title="${esc(raw)}" value="${esc(format(map.get(id)))}"></td>`
 }).join('')+'</tr>').join('')+'</tbody></table></div><div class="row">'+btn('row','Plus','Row','muted')+btn('column','Plus','Column','muted')+'</div>'
}
function render(){
 sidebar()
 $('header').innerHTML=btn('sidebar','PanelLeft')+'<span class="optional">Workspace &nbsp; / </span><span class="clip grow" id="crumb">'+esc(page().title)+'</span><span id="status" class="optional">'+status+'</span>'+btn('simulate','FlaskConical','Simulate','outline')+btn('insert','Plus','Insert','primary')
 let g=graph()
 $('article').innerHTML='<input id="title" placeholder="Untitled" aria-label="Page title" value="'+esc(page().title)+'">'+page().blocks.map(b=>`<section data-id="${b.id}" class="${b.type}"><div class="tools">${btn('after','Plus')}${btn('options','MoreHorizontal')}</div>${content(b,g)}</section>`).join('')+btn('append','Plus','Add block')
 document.title=(page().title||'Untitled')+' · Folio'
}
function refresh(){
 let g=graph(),cells=new Map(g.cells.map(c=>[c.id,c]))
 document.querySelectorAll('article section').forEach(el=>{
   const b=block(el.dataset.id)
   el.querySelectorAll('[data-cell]').forEach(e=>{if(e!==document.activeElement)e.value=format(cells.get(e.dataset.cell))})
   let edit=el.querySelector('[contenteditable]')
   if(edit&&edit!==document.activeElement)edit.innerHTML=linked(b.text,g)
   if(b.type==='deck')el.querySelector('.slide').outerHTML=slide(b,g).split('<footer>')[0]
 })
}
function show(title,body,wide=false){
 modal.className=wide?'wide':''
 modal.innerHTML='<div class="bar"><h2 class="grow">'+esc(title)+'</h2>'+btn('close','X')+'</div>'+body
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
function commit(){modal.close();save();render()}
function focusBlock(b){document.querySelector('[data-id="'+b.id+'"] [contenteditable], [data-id="'+b.id+'"] .name')?.focus()}
function add(b){
 b.id=uid()
 page().blocks.splice(position??page().blocks.length,0,b)
 position=undefined;commit();focusBlock(b)
}
function menu(){
 show('Insert block',[['text','Type','Text'],['heading','Heading2','Heading'],['task','SquareCheck','To-do'],['sheet','Table2','Spreadsheet'],['deck','Presentation','Presentation'],['import','FileUp','Import PowerPoint, Word or Excel']].map(x=>btn(...x)).join(''))
}
function download(name,obj){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}));a.download=name;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
function simulate(){
 const base=graph(),inputs=base.cells.filter(c=>typeof c.value==='number'&&!String(c.raw).trim().startsWith('='))
 if(!inputs.length)return show('Simulate','Add a numeric input to a spreadsheet first.')
 show('Simulate a change','<label>Input<select id="driver">'+inputs.map(c=>'<option value="'+c.id+'">'+esc(block(c.sheet).title+' · '+(c.definition||c.label)+' ('+c.address+')')+'</option>').join('')+'</select></label><label>Scenario value<input type=number id="amount" step="any"></label><div id="impact"></div><p class="muted">Your saved values stay unchanged until you apply.</p>'+btn('apply','Check','Apply change','primary'))
 const driver=$('#driver'),amount=$('#amount')
 function preview(){
   const valid=amount.value!==''&&Number.isFinite(+amount.value)
   const scenario=calculate(page(),{[driver.value]:+amount.value})
   const diff=scenario.cells.filter((c,i)=>c.value!==base.cells[i].value)
   const changed=scenario.blocks.filter((b,i)=>JSON.stringify(b)!==JSON.stringify(base.blocks[i]))
   const error=diff.some(c=>c.error)
   $('[data-act=apply]').disabled=!valid||error
   $('#impact').innerHTML=!valid?'Enter a number.':diff.map(c=>'<div class="row"><span class="grow">'+esc(c.label)+'</span>'+esc(format(base.cells.find(a=>a.id===c.id)))+' → <b>'+esc(format(c))+'</b></div>').join('')+changed.map(b=>'<p>'+esc(b.text||b.title+' · '+b.slides.join(' / '))+'</p>').join('')
 }
 driver.onchange=()=>{amount.value=inputs.find(c=>c.id===driver.value).value;preview()}
 driver.onchange();amount.oninput=preview
 $('[data-act=apply]').onclick=()=>{
   const [sheet,a]=driver.value.split('.')
   const row=block(sheet).rows[+a.slice(1)-1],index=a.charCodeAt(0)-65
   const history=page().history??=[]
   history.push({at:new Date().toISOString(),input:driver.value,before:+row[index],after:+amount.value})
   if(history.length>100)history.shift()
   row[index]=amount.value
   commit()
 }
}
function openPage(id){state.active=id;position=undefined;if(mobile())document.body.classList.add('hide');commit();scrollTo(0,0)}
document.addEventListener('click',async e=>{
 const el=e.target.closest('button')
 if(!el)return
 const act=el.dataset.act,sec=el.closest('section')
 if(sec)selected=sec.dataset.id
 const b=block(selected),list=page().blocks,i=list.indexOf(b)
 switch(act){
 case 'account':case 'createCloud':case 'loginCloud':case 'logout':case 'deleteCloud':case 'destroy':case 'retry':return accountAction(act,el)
 case 'sidebar':document.body.classList.toggle('hide');break
 case 'close':modal.close();break
 case 'open':openPage(el.dataset.page);break
 case 'new':{
   let p={id:uid(),title:'',blocks:[{id:uid(),type:'text',text:''}]}
   state.pages.push(p);openPage(p.id);$('#title').focus();break
 }
 case 'search':
   show('Search pages','<input id="query" placeholder="Page, phrase or slide"><div id="results"></div>')
   $('#query').oninput=()=>{$('#results').innerHTML=state.pages.filter(p=>JSON.stringify(calculate(p)).toLowerCase().includes($('#query').value.toLowerCase())).map(p=>'<button data-act="open" data-page="'+p.id+'">'+esc(p.title||'Untitled')+'</button>').join('')||'No results'}
   $('#query').oninput();$('#query').focus();break
 case 'after':position=i+1;menu();break
 case 'append':case 'insert':position=list.length;menu();break
 case 'options':show('Block',btn('up','ArrowUp','Move up')+btn('down','ArrowDown','Move down')+btn('after','Plus','Insert below')+btn('remove','Trash2','Delete block'));break
 case 'remove':if(confirm('Remove this block? References to its cells will show #REF!')){list.splice(i,1);commit()}break
 case 'up':case 'down':list.splice(i,1);list.splice(Math.max(0,i+(act==='up'?-1:1)),0,b);commit();break
 case 'text':case 'heading':case 'task':add({type:act,text:''});break
 case 'sheet':add({type:'sheet',title:'New spreadsheet',headers:['Item','Quantity','Price','Total'],units:['','','USD','USD'],rows:[['Item 1','1','10','=B1*C1'],['Item 2','2','15','=B2*C2'],['Total','','','=SUM(D1:D2)']]});break
 case 'row':{
   const last=b.rows.at(-1)
   if(last?.[0]==='Total'){
     if(!confirm('Append after Total? Existing formulas and references stay fixed. Edit the total formula to include new values.'))break
   }
   b.rows.push(b.headers.map(()=>''));commit();break
 }
 case 'column':if(b.headers.length>=26)return show('Column limit','This version supports A to Z.');b.headers.push('Column '+col(b.headers.length));b.units.push('');b.rows.forEach(r=>r.push(''));commit();break
 case 'settings':
   show('Column formats',b.headers.map((h,j)=>'<label>'+esc(h)+'<select data-unit="'+j+'"><option value="">General</option><option '+(b.units[j]==='USD'?'selected':'')+'>USD</option></select></label>').join('')+btn('formats','Check','Save','primary'));break
 case 'formats':b.units=Array.from(modal.querySelectorAll('select'),x=>x.value);commit();break
 case 'link':
   show('Link a cell','<select id="source">'+graph().cells.filter(c=>c.sheet===b.id).map(c=>'<option value="'+c.id+'">'+esc(c.address+' · '+c.label+' · '+format(c))+'</option>').join('')+'</select><input readonly id="token"><p>Paste the reference into a paragraph or slide. Click outside to see its live value.</p>'+btn('copy','Link2','Copy reference','primary')+'<hr><label>What does this cell mean?<input id="meaning" placeholder="e.g. Annual recurring revenue, USD"></label>'+btn('define','Check','Save definition'))
   $('#source').onchange=()=>{
     $('#token').value='{{'+$('#source').value+'}}'
     $('#meaning').value=b.definitions?.[$('#source').value.split('.')[1]]||''
   };$('#source').onchange();break
 case 'define':{
   const defs=b.definitions??={}
   defs[$('#source').value.split('.')[1]]=$('#meaning').value.trim()
   commit();break
 }
 case 'copy':$('#token').select();try{await navigator.clipboard.writeText($('#token').value);modal.close()}catch{document.execCommand('copy')}break
 case 'deck':add({type:'deck',title:'New presentation',at:0,slides:[{text:'Slide title\nClick Edit to write your story.'}]});break
 case 'prev':case 'next':b.at=(b.at+b.slides.length+(act==='prev'?-1:1))%b.slides.length;save();render();if(modal.open)show(b.title,'<div class="deck">'+slide(b,graph())+'</div>',true);break
 case 'present':show(b.title,'<div class="deck">'+slide(b,graph())+'</div>',true);break
 case 'edit':show('Edit slide '+(b.at+1),'<p class="muted">First line is the title. Paste live references anywhere.'+(b.slides[b.at].image?' Saving replaces the rendered image with a text slide.':'')+'</p><textarea>'+esc(b.slides[b.at].text)+'</textarea><div class="row">'+btn('slideSave','Check','Save','primary')+btn('slideAdd','Plus','Save & add slide')+(b.slides.length>1?btn('slideRemove','Trash2'):'')+'</div>');break
 case 'slideRemove':b.slides.splice(b.at,1);b.at=Math.max(0,b.at-1);commit();break
 case 'slideSave':case 'slideAdd':
   b.slides[b.at]={text:$('textarea').value}
   if(act==='slideAdd'){b.slides.splice(++b.at,0,{text:''});commit();document.querySelector('[data-id="'+b.id+'"] [data-act=edit]').click();$('textarea').focus()}else commit()
   break
 case 'context':show('AI context','<p>Page text, slides, cell definitions, dependencies, applied changes and suggested links. Nothing is sent to an AI provider.</p>'+btn('json','Download','Export context','primary')+'<pre>'+esc(JSON.stringify(graph(),null,2))+'</pre>');break
 case 'json':download('context.json',graph());break
 case 'backup':download('folio.json',state);break
 case 'simulate':simulate();break
 case 'import':if(!modal.open)position=list.length;show('Import','<p>PowerPoint · '+(engines.pptx?'DeckCraft rendering':'Text preview')+'</p><p>Word · '+(engines.docx?'WordCraft':'Text preview')+'</p><p>Excel · '+(engines.xlsx?'GridCraft values':'Requires GridCraft')+'</p><p class="muted">You can also restore a Folio JSON backup.</p>'+btn('choose','Upload','Choose file','primary'));break
 case 'choose':$('input[type=file]').click();break
 }
})
function validateWorkspace(data){
     const ids=new Set()
     for(const page of data.pages){
       if(ids.has(page.id))throw Error('Duplicate page')
       ids.add(page.id)
       if(!Array.isArray(page.blocks)||new Set(page.blocks.map(b=>b.id)).size!==page.blocks.length)throw Error('Invalid blocks')
       for(const b of page.blocks){
         if(typeof b.id!=='string'||typeof b.type!=='string')throw Error('Invalid block')
         if(b.type==='sheet'&&(!Array.isArray(b.rows)||!Array.isArray(b.headers)||!b.headers.length||b.headers.length>26||b.rows.some(r=>!Array.isArray(r)||r.length!==b.headers.length)))throw Error('Invalid spreadsheet')
       }
     }
     if(!data.pages.some(p=>p.id===data.active))throw Error('Invalid backup')
     for(const p of data.pages){
       if(![p,...p.blocks].every(b=>/^[\w-]+$/.test(b.id)))throw Error('Invalid identifier')
       for(const b of p.blocks){
         if(!['text','task','heading','deck','sheet'].includes(b.type))throw Error('Unknown block')
         if(b.type==='deck'&&(!Number.isInteger(b.at)||!b.slides[b.at]||b.slides.some(s=>s.image&&!/^data:image\/png;base64,/.test(s.image))))throw Error('Invalid slide')
       }
       const g=calculate(p);p.blocks.forEach(b=>content(b,g))
     }
 }
$('input[type=file]').onchange=async e=>{
 const file=e.target.files[0];e.target.value=''
 if(!file)return
 try{
   if(/\.json$/i.test(file.name)){
     const data=JSON.parse(await file.text())
     validateWorkspace(data)
     if(confirm('Replace this browser’s workspace with the backup?')){state=data;commit()}
   }else{
     show('Importing…',esc(file.name))
     const target=page(),at=position
     const imported=await readOffice(file,engines)
     if(target!==page())throw Error('Page changed. Import again on the destination page.')
     position=at;add(imported)
   }
 }catch(err){show('Import failed',esc(err.message))}
}
function owner(t){return block(t.closest('section')?.dataset.id)}
document.addEventListener('focusin',({target:t})=>{
 const b=owner(t)
 if(t.dataset.cell){t.value=b.rows[t.dataset.r][t.dataset.c];t.select()}
 if(t.isContentEditable&&t.querySelector('mark'))t.textContent=b.text
})
document.addEventListener('focusout',({target:t})=>{if(t.dataset.cell||t.isContentEditable)refresh()})
document.addEventListener('input',({target:t})=>{
 const b=owner(t)
 if(t.id==='title'){page().title=t.value;sidebar();$('#crumb').textContent=t.value}
 else if(!b)return
 else if(t.isContentEditable)b.text=t.innerText.replace(/\n$/,'')
 else if(t.dataset.cell){b.rows[t.dataset.r][t.dataset.c]=t.value;t.title=t.value;refresh()}
 else if(t.dataset.h!==undefined)b.headers[t.dataset.h]=t.value
 else if(t.type==='checkbox')b.checked=t.checked
 else if(t.classList.contains('name'))b.title=t.value
 save()
})
document.addEventListener('keydown',e=>{
 const t=e.target,b=owner(t)
 if(modal.open&&modal.classList.contains('wide')&&['ArrowLeft','ArrowRight'].includes(e.key))modal.querySelector('[data-act='+(e.key==='ArrowLeft'?'prev':'next')+']').click()
 if(e.key==='Enter'&&t.dataset.cell)t.blur()
 if(e.key==='Enter'&&t.id==='title'){let first=page().blocks[0];if(first)focusBlock(first);else add({type:'text',text:''})}
 if(t.isContentEditable&&!e.shiftKey&&(e.key==='Enter'||(e.key==='/'&&!b.text))){
   e.preventDefault();position=page().blocks.indexOf(b)+1
   if(e.key==='/')menu();else add({type:'text',text:''})
 }
})
window.Folio={context:()=>structuredClone(graph()),simulate:overrides=>structuredClone(calculate(page(),overrides))}
if(location.protocol.startsWith('http'))fetch('/engines').then(r=>r.json()).then(x=>engines=x).catch(()=>{})
function init(){
 const req=indexedDB.open('folio-v1',1)
 req.onupgradeneeded=()=>req.result.createObjectStore('docs')
 req.onsuccess=()=>{
   db=req.result
   let read=db.transaction('docs').objectStore('docs').get('workspace')
   read.onsuccess=()=>{if(read.result)state=read.result;render();save();restoreCloud()}
   read.onerror=()=>{db=null;render()}
 }
 req.onerror=()=>{status='Unsaved · export a copy';render()}
}
try{init()}catch{status='Unsaved · export a copy';render()}
