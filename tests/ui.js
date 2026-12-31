const fs=require('fs'),assert=require('assert')
for(const channel of ['stable','isolated']){
 const app=fs.readFileSync('out/'+channel+'/app.js','utf8')
 const str=app.slice(app.indexOf('async function updates113'),app.indexOf('function settings(){'))
 let html=''
 const btn=(title)=>title,esc=String,modal=(title,h)=>{html=h}
 eval(str+`
 const cfg=Object.fromEntries(Object.entries(quota113).map(([k,x])=>[k,x[1]]))
 cfg.low=0
 draw113({cfg,path:'Cache',sizes:[306,20,520,10].map(n=>n*1048576)})
 `)
 for(const text of ['1,430 MB','856 MB','最大录像文件个数','打开本地缓存文件夹','不可清理','id="q113low" min="0" max="102400" step="1" value="0"','id="q113files" min="1" max="1000" step="1" value="3"'])assert(html.includes(text),text)
 assert(app.includes('if(i===10)return updates113()')&&app.includes('if(i===9)return cacheSettings()'))
 assert(!app.includes('缓存清理设置'))
 assert.strictEqual(app.includes('随机抽取路线'),channel==='isolated')
 console.log(channel,'UI passed')
}
