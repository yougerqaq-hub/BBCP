const fs=require('fs'),assert=require('assert')
for(const channel of ['stable','isolated']){
 const app=fs.readFileSync('out/'+channel+'/app.js','utf8')
 const part=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)))
 const move=new Function(part('function paired','function removeStep')+part('function actionID','function cdKey')+part('function applyOrderSwap','const skillMarker')+';return reorderSkills')()
 const order=[0,1,2,3,4,5],skill=[4,3],swap=[12,1,4]
 const list=[1,2,skill,6]
 const moved=move(list,2,0,order)
 assert.strictEqual(moved.values[0],skill)
 assert.deepStrictEqual(moved.values,[[4,3],1,2,6])
 assert.deepStrictEqual(move(list,0,4,order).values,[2,skill,6,1])
 assert.strictEqual(move(list,2,3,order).values,undefined)
 assert.deepStrictEqual(list,[1,2,[4,3],6])
 assert(move([1,swap,[1,3]],2,0,order).error)
 assert(move([1,swap,[1,3]],1,3,order).error)
 assert(move([swap,['Kukulkan',2,0,3]],1,0,order).error)
 assert.deepStrictEqual(move([1,swap,skill],2,0,order).values,[skill,1,swap])
 assert(move([['Start',true],1,['End']],0,3,order).error)
 console.log(channel,'skill ordering passed')
}
