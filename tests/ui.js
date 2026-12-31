const fs=require('fs'),assert=require('assert')
for(const channel of ['stable','isolated']){
 const app=fs.readFileSync('out/'+channel+'/app.js','utf8')
 const str=app.slice(app.indexOf('async function updates113'),app.indexOf('function settings(){'))
 let html=''
 const btn=(title)=>title,esc=String,tip57=()=>'',modal=(title,h)=>{html=h}
 eval(str+`
 const cfg=Object.fromEntries(Object.entries(quota113).map(([k,x])=>[k,x[1]]))
 cfg.low=0
 draw113({cfg,path:'Cache',sizes:[306,20,520,10].map(n=>n*1048576)})
 `)
 for(const text of ['1,430 MB','856 MB','最大录像文件个数','打开本地缓存文件夹','不可清理','id="q113low" min="0" max="102400" step="1" value="0"','id="q113files" min="1" max="1000" step="1" value="3"'])assert(html.includes(text),text)
 assert(app.includes("toolIndex===4?btn('检查 BBCP 更新'")&&!app.includes('待开发')&&!app.includes('5,9,10]')&&app.includes('if(i===9)return cacheSettings()'))
 assert(!app.includes('缓存清理设置'))
 assert.strictEqual(app.includes('随机抽取路线'),channel==='isolated')
 const parse=new Function(app.slice(app.indexOf('function parseNotes114'),app.indexOf('async function history114'))+';return parseNotes114')()
 const entries=parse('## 1.1.4（2026-12-31）\n### 修复\n- 示例\n## 1.1.3（2026-12-31）\n### 新增\n- 示例')
 assert.strictEqual(entries.length,2)
 assert(app.includes("btn('版本更新内容',history114)"))
 console.log(channel,'UI passed')
}
