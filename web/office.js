// Read selected XML parts in memory. No external relationships or macros run.
async function parts(file){
  const buf=await file.arrayBuffer(),v=new DataView(buf),files=new Map()
  const u16=i=>v.getUint16(i,true),u32=i=>v.getUint32(i,true)
  let end=buf.byteLength-22
  while(end>=0&&u32(end)!==0x06054b50)end--
  if(end<0)throw Error('Invalid Office archive')
  let pos=u32(end+16),budget=32*1024*1024
  for(let i=0;i<u16(end+10);i++){
    const name=new TextDecoder().decode(buf.slice(pos+46,pos+46+u16(pos+28)))
    const offset=u32(pos+42),size=u32(pos+20),method=u16(pos+10)
    files.set(name,async()=>{
      const start=offset+30+u16(offset+26)+u16(offset+28)
      let stream=new Blob([buf.slice(start,start+size)]).stream()
      if(method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'))
      else if(method!==0)throw Error('Unsupported compression')
      const chunks=[]
      for await(const chunk of stream){
        budget-=chunk.length
        if(budget<0)throw Error('Office document exceeds the preview limit')
        chunks.push(chunk)
      }
      const xml=new DOMParser().parseFromString(await new Blob(chunks).text(),'application/xml')
      if(xml.querySelector('parsererror'))throw Error('Malformed Office XML')
      return xml
    })
    pos+=46+u16(pos+28)+u16(pos+30)+u16(pos+32)
  }
  return files
}
const tags=(el,name)=>Array.from(el.getElementsByTagNameNS('*',name))
const paragraphs=xml=>tags(xml,'p').map(p=>tags(p,'t').map(t=>t.textContent).join('')).filter(Boolean)
async function readOffice(file,engines){
  if(file.size>25*1024*1024)throw Error('Choose a file under 25 MB')
  const ext=file.name.split('.').pop().toLowerCase()
  const title=file.name.replace(/\.[^.]+$/,'')
  let data={}
  if(engines[ext]){
    let res=await fetch('/import/'+ext,{method:'POST',body:file,headers:{'X-Folio':'local'}})
    data=await res.json()
    if(!res.ok)throw Error(data.error)
  }
  if(ext==='xlsx'){
    if(!data.rows)throw Error('Start server.py with GridCraft installed for Excel imports.')
    const [headers,...rows]=data.rows
    if(!headers?.length||headers.length>26||!rows.length)throw Error('Expected headers and data, up to 26 columns.')
    return {type:'sheet',title,headers,units:headers.map(()=>''),rows:rows.map(row=>headers.map((_,i)=>row[i]??''))}
  }
  if(data.text)return {type:'text',text:data.text}
  const files=await parts(file)
  if(ext==='docx')return {type:'text',text:paragraphs(await files.get('word/document.xml')()).join('\n')}
  const manifest=await files.get('ppt/presentation.xml')(),rels=await files.get('ppt/_rels/presentation.xml.rels')()
  const targets=new Map(tags(rels,'Relationship').map(r=>[r.getAttribute('Id'),r.getAttribute('Target')]))
  const slides=[]
  for(const id of tags(manifest,'sldId')){
    const path=targets.get(id.getAttribute('r:id'))
    const xml=await files.get(path.startsWith('/')?path.slice(1):'ppt/'+path)()
    slides.push({text:paragraphs(xml).join('\n')||'Slide '+(slides.length+1),image:data.images?.[slides.length]})
  }
  if(!slides.length)throw Error('No slides found')
  return {type:'deck',title,slides,at:0,preview:data.images?'DeckCraft':'Text preview'}
}
