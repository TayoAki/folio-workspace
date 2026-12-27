const {calculate}=require('./web/model')
const assert=require('node:assert/strict')
const sheet={id:'sales',type:'sheet',rows:[['A','3','=B1*2'],['B','5','=SUM(B1:B2)']],units:['','','USD'],headers:['Name','Count','Revenue']}
const page={blocks:[sheet,{...sheet,id:'other'},{id:'t',type:'text',text:'{{sales.C2}}'},{id:'d',type:'deck',slides:[{text:'{{sales.C2}}'}]}]}
const g=calculate(page,{'sales.B1':10})
assert.equal(g.blocks[2].text,'$15')
assert.equal(g.blocks[3].slides[0],'$15')
assert.deepEqual(g.cells[5].dependsOn,['sales.B1','sales.B2'])
assert.equal(g.cells[2].value,20)
assert.equal(calculate(page).cells[5].value,8)
assert.ok(g.suggestions.some(x=>x.from==='sales.A'&&!x.confirmed))
for(const [raw,expected] of [['=C1','#CYCLE!'],['=D1','#REF!'],['=1/0','#DIV/0!'],['=1+2*3',7],['=AVERAGE(B1:B2)',4],['=2+','#FORMULA!']]){
 sheet.rows[0][2]=raw
 assert.equal(calculate(page).cells[2].value,expected)
}
console.log('Model tests passed')
assert.throws(()=>calculate(page,{'sales.C1':1}),/numeric/)
assert.throws(()=>calculate(page,{'other.B9':1}),/numeric/)
assert.throws(()=>calculate(page,{'sales.B1':Infinity}),/numeric/)
