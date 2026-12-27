// A page owns its sheet namespace. Bindings use sheet IDs, never captions.
const col=i=>String.fromCharCode(65+i)
function calculate(page, overrides={}) {
  const cells=new Map(), pending=new Set(), links=[]
  for(const sheet of page.blocks.filter(b=>b.type==='sheet')){
    sheet.rows.forEach((row,r)=>row.forEach((raw,c)=>{
      const address=col(c)+(r+1),id=sheet.id+'.'+address
      cells.set(id,{id,address,sheet:sheet.id,label:row[0]+' / '+sheet.headers[c],
        unit:sheet.units[c],definition:sheet.definitions?.[address]||null,
        sourceValue:raw,raw:overrides[id]??raw,dependsOn:[]})
    }))
  }
  for(const [id,x] of Object.entries(overrides)){
    const raw=cells.get(id)?.sourceValue
    if(raw==null||String(raw).trim()===''||!Number.isFinite(+raw)||!Number.isFinite(x))
      throw Error('Expected a numeric input and a finite scenario value for '+id)
  }
  function value(id){
    const cell=cells.get(id)
    if(!cell) throw Error('#REF!')
    if(pending.has(id)) throw Error('#CYCLE!')
    if('value' in cell) return cell.value
    pending.add(id)
    try{
      const raw=String(cell.raw).trim()
      if(!raw.startsWith('=')) return cell.value=raw!==''&&Number.isFinite(+raw)?+raw:raw
      const tokens=raw.slice(1).toUpperCase().match(/[A-Z]+\d*|\d*\.\d+|\d+|[^\s]/g)||[]
      let i=0
      function requireToken(t){if(tokens[i++]!==t)throw Error('#FORMULA!')}
      function ref(a){
        const key=cell.sheet+'.'+a
        cell.dependsOn.push(key)
        const x=value(key)
        if(x==='')return 0
        if(typeof x!=='number')throw Error('#VALUE!')
        return x
      }
      function atom(){
        const t=tokens[i++]
        if(t==='-')return -atom()
        if(t==='('){const n=expr();requireToken(')');return n}
        if(['SUM','AVERAGE','MIN','MAX'].includes(t)){
          requireToken('(')
          let nums=[]
          do{
            if(tokens[i+1]===':'){
              let a=tokens[i],b=tokens[i+2];i+=3
              if(![a,b].every(s=>/^[A-Z][1-9]\d{0,4}$/.test(s)))throw Error('#REF!')
              for(let r=+a.slice(1);r<=+b.slice(1);r++)
                for(let c=a.charCodeAt(0);c<=b.charCodeAt(0);c++)nums.push(ref(String.fromCharCode(c)+r))
            }else nums.push(expr())
            if(tokens[i]!==',')break
            i++
          }while(true)
          requireToken(')')
          if(!nums.length)throw Error('#REF!')
          let total=nums.reduce((a,b)=>a+b,0)
          return t==='SUM'?total:t==='AVERAGE'?total/nums.length:t==='MIN'?Math.min(...nums):Math.max(...nums)
        }
        if(/^[A-Z]\d+$/.test(t))return ref(t)
        if(Number.isFinite(+t))return +t
        throw Error('#FORMULA!')
      }
      function product(){
        let n=atom()
        while(['*','/'].includes(tokens[i])){
          const op=tokens[i++],x=atom()
          if(op==='/'&&!x)throw Error('#DIV/0!')
          n=op==='*'?n*x:n/x
        }
        return n
      }
      function expr(){
        let n=product()
        while(['+','-'].includes(tokens[i]))n+=tokens[i++]==='+'?product():-product()
        return n
      }
      const n=expr()
      if(i!==tokens.length||!Number.isFinite(n))throw Error('#FORMULA!')
      return cell.value=n
    }finally{pending.delete(id)}
  }
  for(let c of cells.values())try{value(c.id)}catch(e){c.error=e.message;c.value=e.message}
  function resolve(text,target){
    return text.replace(/\{\{([\w-]+\.[A-Z]\d+)\}\}/g,(_,source)=>{
      links.push({source,target,broken:!cells.has(source)})
      return format(cells.get(source))
    })
  }
  const blocks=page.blocks.map(b=>{
    const out={id:b.id,type:b.type}
    if(b.type==='sheet')return {...out,title:b.title,headers:b.headers,units:b.units}
    if(b.type==='deck')return {...out,title:b.title,templates:b.slides.map(s=>s.text),slides:b.slides.map((s,i)=>resolve(s.text,b.id+'/'+i))}
    return {...out,template:b.text,text:resolve(b.text,b.id),checked:b.checked}
  })
  // DataDungeon semantic-inference probe, adapted to page columns.
  const columns=blocks.filter(b=>b.type==='sheet').flatMap(b=>b.headers.map((name,i)=>{
    const vals=[...cells.values()].filter(c=>c.sheet===b.id&&c.address[0]===col(i)&&!c.error).map(c=>c.value)
    const distinct=new Set(vals)
    return {sheet:b.id,name,column:col(i),distinct,candidateKey:vals.length>1&&distinct.size===vals.length&&!distinct.has('')&&vals.length===page.blocks.find(x=>x.id===b.id).rows.length}
  }))
  const suggestions=[]
  for(const a of columns)for(const b of columns)if(a.sheet!==b.sheet&&b.candidateKey&&a.name&&a.name.toLowerCase()===b.name.toLowerCase()&&a.distinct.size>1&&[...a.distinct].every(v=>b.distinct.has(v)))
    suggestions.push({from:a.sheet+'.'+a.column,to:b.sheet+'.'+b.column,evidence:'matching names and value containment',confirmed:false})
  return {version:1,history:page.history||[],page:page.id,title:page.title,overrides,blocks,cells:[...cells.values()],links,
    columns:columns.map(({distinct,...c})=>({...c,distinctCount:distinct.size})),suggestions}
}
function format(c){
  if(!c)return '#REF!'
  return typeof c.value==='number'?c.value.toLocaleString('en-US',{maximumFractionDigits:2,...(c.unit==='USD'?{style:'currency',currency:'USD',minimumFractionDigits:0}:{})}):c.value
}
if(typeof module!=='undefined')module.exports={calculate,format}
