// Headless component checks. The XML shim implements only the APIs used by Office previews.
const fs=require('node:fs'),assert=require('node:assert/strict')
const {xml2js}=require('xml-js')
class XMLNode {
 constructor(node){this.node=node}
 getAttribute(k){return this.node.attributes[k]}
 get textContent(){return this.node.text||(this.node.elements||[]).map(x=>new XMLNode(x).textContent).join('')}
 getElementsByTagNameNS(ns,name){
   return (this.node.elements||[]).flatMap(child=>{
     const x=new XMLNode(child)
     return [...(child.name?.split(':').pop()===name?[x]:[]),...x.getElementsByTagNameNS(ns,name)]
   })
 }
 querySelector(){return null}
}
class DOMParser {parseFromString(text){return new XMLNode(xml2js(text))}}
const nodes={}
const document={querySelector:key=>nodes[key]??={},addEventListener(){},body:{classList:{add(){}}}}
const window={addEventListener(){}},innerWidth=1280,location={protocol:'file:'}
const src=['icons','model','office','cloud','app'].map(k=>fs.readFileSync('web/'+k+'.js','utf8')).join('\n')
const api=Function('document','window','innerWidth','location','DOMParser',src+'\nreturn {readOffice,graph,render,block}')(
 document,window,innerWidth,location,DOMParser)
assert.match(nodes.article.innerHTML,/\$29,000/)
api.block('forecast').rows[0][1]='20000'
api.render()
assert.match(nodes.article.innerHTML,/\$39,000<\/mark> profit/)
assert.match(nodes.article.innerHTML,/\$55,000/)
assert.equal(window.Folio.simulate({'forecast.B1':30000}).cells.at(-1).value,49000)
assert.equal(window.Folio.context().cells.at(-1).value,39000)
async function verify(){
 const file=new File([fs.readFileSync('test.pptx')],'test.pptx')
 const b=await api.readOffice(file,{})
 assert.equal(b.slides[0].text,'Folio deck test')
 assert.equal(b.slides[1].text,"Folio second slide")
 console.log('Rendering, simulation and PowerPoint text preview passed')
}
verify()
