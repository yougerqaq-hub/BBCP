'use strict';
let weekBusy=false,weekResult=null,weekMode='ap',weekOpen=false,weekMsg='',weekCancel=false,weekUsed=false
let weekSession=null
function weekCompleted(notice){
 return !!(weekSession&&!weekCancel&&live?.token===weekSession.token&&live.page===weekSession.page&&notice&&notice.source==='BBC 原版'&&notice.kind==='ok'&&notice.title==='脚本停止！'&&notice.id&&
       String(notice.message).replace(/\s/g,'')==='页面'+live.page+'任务结束！已完成设定次数刷本任务！'&&live.remaining===0)
}
function practicePoll(){return localStorage.getItem('practice.poll')||'100'}
let replayEnabled=typeof document!=='undefined'&&localStorage.getItem('weekly.replay')!=='off', replayActive=false
async function replayCall(action,data){
 const res=await fetch('replay-'+action,{method:'POST',body:data?JSON.stringify({time:Date.now()/1000,...data}):''})
 if(!res.ok)throw Error('诊断录制请求失败')
 return res.json()
}
async function replayEvent(data){
 if(replayActive)try{await replayCall('event',data)}catch{}
}
async function weekCall(body=''){
 if(body)body+=' '+practicePoll()
 await replayEvent({operation:body})
 const res=await fetch('weekly',{method:'POST',body})
 const obj=await res.json()
 if(!res.ok||obj.error)throw Error(obj.error||'周常组件未加载')
 return obj
}
async function stopWeek(){
 weekCancel=true
 await fetch('stop-week',{method:'POST'}).catch(()=>{})
 if(live?.battle&&!live.stopping)await send13('停止')
 else if(weekSession&&!live?.running){
  const session=weekSession
  for(let i=0;i<15;i++){
   await new Promise(resolve=>setTimeout(resolve,200))
   if(live?.token!==session.token||live.page!==session.page||live.stopping)break
   if(live.battle){await send13('停止');break}
  }
 }
}
async function scanWeek(){
 if(weekBusy)return
 if(bondServer()!=='CN')return plusAlert('周常测试仅支持国服')
 if(live?.stopping||waiting>Date.now()){
  weekMsg='正在等待 BBC 完成操作';render()
  for(let i=0;i<50&&(live?.stopping||waiting>Date.now());i++)await new Promise(r=>setTimeout(r,100))
  if(weekBusy)return
 }
 if(live?.stopping||live?.running||live?.battle||live?.prompt){
  weekMsg=live?.prompt?'请先处理 BBC 提示':live?.stopping?'BBC 正在停止，稍后可重新抽取':'BBC 仍有任务运行中';render();return
 }
 weekBusy=true;weekCancel=false;weekUsed=false;weekResult=null;weekMsg='正在随机抽取路线，请勿操作模拟器…';render()
 try{weekResult=await weekCall();weekMsg=''}
 catch(e){weekMsg=weekCancel?'已停止':e.message}
 finally{weekSession=null;weekBusy=false;render();if(typeof sync16==="function")sync16()}
}
function recalcWeek(plan){
 plan.runs=plan.routes.reduce((v,q)=>v+q.runs,0)
 plan.ap=plan.routes.reduce((v,q)=>v+q.ap*q.runs,0)
}
function setRouteRuns(plan,i,x){
 const q=plan.routes[i]
 if(!Number.isInteger(x)||x<1||x>999)return false
 if(q.originalRuns==null)q.originalRuns=q.runs
 q.runs=x
 recalcWeek(plan)
 return true
}
async function executeWeek(){
 const plan=JSON.parse(JSON.stringify(weekResult?.plans[weekMode]||{}))
 if(!plan?.routes?.length||weekBusy||weekUsed)return
 recalcWeek(plan)
 if(plan.routes.some(q=>!Number.isInteger(q.runs)||q.runs<1)||plan.runs>999)return plusAlert('每关至少 1 次，合计不能超过 999 次')
 if(!live?.connected||live.running||live.stopping||live.prompt||bondServer()!=='CN')return plusAlert('请先连接空闲的国服 MuMu 0，并处理 BBC 提示')
 const snapshot=JSON.stringify([live.token,live.page,output()]),rev=rev17,stamp=weekResult.stamp,mode=weekMode
 const errors=issues(output())
 if(errors.length)return plusAlert(errors.join('\n'))
 const intact=()=>live?.connected&&live.revision===rev&&rev&&snapshot===sig17&&snapshot===JSON.stringify([live.token,live.page,output()])&&bondServer()==='CN'
 if(!intact())return plusAlert('请等待配队同步完成')
 const apple=$('#apple').value
 if(!await plusConfirm('隔离版实战测试，将按当前配队和 BBC 运行设置执行 '+plan.runs+' 次，常规消耗 '+plan.ap+' AP。请确认 BBC 已连接 MuMu 0、游戏队伍正确且体力充足。体力不足时 BBC 可能使用所选苹果。\n'+plan.routes.map(q=>q.quest+' × '+q.runs).join('\n')))return
 if(weekBusy||weekUsed||weekResult?.stamp!==stamp||weekMode!==mode)return
 weekBusy=true;weekCancel=false;weekUsed=true;weekResult.plans[mode].used=true
 try{
  if(typeof document!=='undefined'){const gate=await fetch('cache-task',{method:'POST',body:'on'});if(!gate.ok)throw Error('缓存正在处理')}
  if(replayEnabled){
   replayActive=(await replayCall('start')).active
   if(!replayActive)throw Error('诊断录制启动失败')
   await replayEvent({routes:plan.routes,randomTouch:live.prefs55?.randomTouch})
  }
  for(const [i,q] of plan.routes.entries()){
   if(!intact()||live.running||live.stopping||weekCancel)throw Error('配队或任务状态变化，已暂停')
   weekMsg='正在定位 '+q.quest;render()
   const ready=await weekCall(stamp+' '+mode+' '+i)
   if(!ready.ready||ready.runs!==(q.originalRuns??q.runs)||weekCancel||!intact()||live.running||live.stopping||live.prompt)throw Error('关卡或配队未确认，已停止')
   let current=i,handled=null
   weekMsg='正在执行 '+q.quest+' × '+q.runs;render()
   const reply=await fetch('link',{method:'POST',body:JSON.stringify({action:'执行',page:live.page,token:live.token,revision:rev,applePanel:!!ready.applePanel,weekCounts:plan.routes.map(v=>v.runs),count:q.runs,apple,fire:[0,0,0,0,0,0]})})
   if(!reply.ok)throw Error((await reply.json()).error||'BBC 提交失败')
   weekSession={token:live.token,page:live.page}
   let retried=false,started=false,begin=Date.now(),syncSince=0,ack=null,ackTime=0
   while(true){
    await new Promise(resolve=>setTimeout(resolve,180))
    if(weekCancel)throw Error('已停止')
    if(!live?.connected)throw Error('模拟器连接中断，已暂停后续关卡')
    if(bondServer()!=='CN'||snapshot!==JSON.stringify([live.token,live.page,output()])||snapshot!==sig17||rev17!==rev)
     throw Error('BBC 会话、页面或配队设置已更改，已暂停后续关卡')
    if(live.revision!=null&&live.revision!==rev)throw Error('BBC 已切换配队版本，已暂停后续关卡')
    if(live.battle){
     started=true
     if(!retried&&live.phase==='等待出击'&&live.phaseSeconds>=8&&!live.prompt&&!live.stopping&&live.remaining>0){
      retried=true
      await weekCall('retry '+live.token+' '+live.page)
      continue
     }
     const stage=live.phase||'BBC 正在执行'
     const msg=plan.routes[current].quest+' · '+stage+(live.phaseSeconds>=18?' · '+live.phaseSeconds+' 秒':'')
     if(weekMsg!==msg){weekMsg=msg;render()}
    }
    const pending=live.weekSwitch
    if(pending&&pending.id!==handled){
     const valid=()=>!weekCancel&&live?.connected&&live.battle&&!live.stopping&&!live.prompt&&
      live.weekSwitch?.id===pending.id&&live.weekSwitch.index===pending.index&&live.weekSwitch.revision===rev&&
      (live.revision==null||live.revision===rev)&&rev17===rev&&sig17===snapshot&&bondServer()==='CN'&&
      snapshot===JSON.stringify([live.token,live.page,output()])
     if(pending.revision!==rev)throw Error('换关标记与本次配队版本不一致')
     if(pending.index!==current+1||!plan.routes[pending.index])throw Error('收到意外关卡序号 '+pending.index+'，预期 '+(current+1))
     if(!valid())throw Error('换关期间战斗已停止或出现弹窗')
     handled=pending.id
     weekMsg='正在退出结算 · '+plan.routes[current].quest;render()
     if(!(await weekCall(stamp+' '+mode+' '+current+' settle')).settled||!valid())throw Error('换关结算未确认')
     current=pending.index
     weekMsg='正在定位 '+plan.routes[current].quest;render()
     const next=await weekCall(stamp+' '+mode+' '+current)
     if(!valid()||!next.ready||next.runs!==(plan.routes[current].originalRuns??plan.routes[current].runs))throw Error('下一关未确认')
     const resume=await fetch('link',{method:'POST',body:JSON.stringify({action:'周常继续',revision:rev,applePanel:!!next.applePanel,ticket:handled,page:live.page,token:live.token})})
     if(!resume.ok)throw Error('继续战斗失败')
     retried=false
     continue
    }
    const notice=live.prompt
    if(started&&weekCompleted(notice)){
     if(!ack){
      ack=notice.id;ackTime=Date.now()
      const response=await fetch('link',{method:'POST',body:JSON.stringify({answer:'ok',id:ack,token:live.token})})
      if(!response.ok)throw Error('BBC 完成提示确认失败')
     }
     if(notice.id!==ack||Date.now()-ackTime>12000)throw Error('BBC 完成提示未关闭，请检查原版')
     continue
    }
    if(notice){
     if(started&&live.battle&&notice.kind==='okcancel'&&String(notice.message).includes('队伍和游戏中不符'))continue
     throw Error('BBC 需要人工确认，已暂停后续关卡')
    }
    if(ack&&(live.running||live.stopping)){
     if(Date.now()-ackTime>20000)throw Error('BBC 结束任务超时，已暂停后续关卡')
     continue
    }
    if(live.stopping)throw Error('BBC 正在停止任务，已暂停后续关卡')
    if(started&&!live.running){
     if(!ack)throw Error(live.fault||'未收到 BBC 指定次数完成确认，已暂停后续关卡')
     if(current+1<plan.routes.length)throw Error('跨关标记未生效，已停止')
     break
    }else if(!started&&Date.now()-begin>30000)throw Error(live.msg||'BBC 未启动')
   }
   weekSession=null
   weekMsg='正在退出结算 · '+plan.routes[current].quest;render()
   const settled=await weekCall(stamp+' '+mode+' '+current+' settle')
   if(!settled.settled||weekCancel)throw Error('未确认退出结算');break
  }
  weekMsg='测试结束，所有关卡已完成'
 }catch(e){if(weekSession&&live?.weekSwitch&&!weekCancel)await send13('停止');weekMsg=weekCancel?'已停止':e.message;if(!weekCancel)plusAlert(weekMsg)}
 finally{
  if(typeof document!=='undefined')await fetch('cache-task',{method:'POST',body:'off'}).catch(()=>{})
  if(replayActive){
   await replayEvent({result:weekMsg})
   try{await replayCall('stop')}catch{}
   replayActive=false
  }
  weekSession=null;weekBusy=false;render();if(typeof sync16==="function")sync16()
 }
}
function weeklyPage(back){
 if(bondServer()!=='CN')return '<section><h2>'+back+'自动周常</h2>目前仅支持国服 MuMu 0</section>'
 const r=weekResult,plan=r?.plans[weekMode],lock=weekBusy?'disabled':''
 let html='<section><div class="row"><h2 style="margin:0;flex:1">'+back+'隔离测试 · 周常路线</h2>'+btn(r?'刷新路线':'加载测试路线',scanWeek,'primary',lock)+(weekBusy?btn('停止',stopWeek):'')+'</div><p style="color:#86dbd3">'+esc(weekMsg||'MuMu 0　·　跳过周常任务板，执行将实际消耗 AP，请确认当前配队和体力')+'</p></section>'
 html+='<section class="row"><b>导航截图间隔</b>'+sel([50,75,100,150,200,300,500].map(v=>[v,v+' ms']),practicePoll(),v=>localStorage.setItem('practice.poll',v))+tip57('默认 100 ms · 下次定位时生效 · 切章最长等待 15 秒')+'</section>'
 html+='<section class="row"><b>本地诊断</b>'+btn(replayActive?'正在录制 · 停止录制':replayEnabled?'自动录制：开':'自动录制：关',async()=>{
  if(replayActive){await replayCall('stop');replayActive=false}
  else replayEnabled=!replayEnabled
  localStorage.setItem('weekly.replay',replayEnabled?'on':'off');render()
 })+btn('打开录像目录',()=>replayCall('open'))+tip57('一键执行期间录制 MuMu 0 国服画面及操作 · 容量和清理时间可设置')+'</section>'
 if(!r)return html
 html+='<section><div class="row"><b>测试路线</b>'+sel(Object.entries(r.plans).map(([k,v])=>[k,v.label]),weekMode,k=>{if(!weekBusy&&r.plans[k]){weekMode=k;weekMsg='';weekUsed=!!r.plans[k].used;render()}}).replace('<select','<select '+(weekBusy?'disabled':''))+'</div><div class="row" style="flex-wrap:wrap;margin-top:12px">'
 for(const [i,q] of plan.routes.entries()){
  html+=num('第'+(i+1)+'关次数',q.runs,1,999,x=>{
   if(weekBusy||weekUsed||weekResult!==r)return
   setRouteRuns(plan,i,x)
   render()
  }).replace('<input','<input '+(weekBusy||weekUsed?'disabled':''))
 }
 html+='<b>共 '+plan.runs+' 次　·　预计 '+plan.ap+' AP</b>'
 html+='<span style="flex:1"></span>'+btn('一键执行',executeWeek,'primary',weekBusy||weekUsed||!plan.routes?.length?'disabled':'')+'</div>'
 if(plan.warning)html+='<p>'+esc(plan.warning)+'</p>'
 else if(!plan.routes.length)html+='<p>已无待刷任务</p>'
 else for(const [i,q] of plan.routes.entries())html+='<div style="margin:12px 0;padding:14px 18px;border-radius:12px;background:#141e2e;border:1px solid #324258;display:flex;gap:18px;align-items:center"><b style="color:#83e2d4;font-size:19px">0'+(i+1)+'</b><div style="flex:1"><small>'+esc(q.chapter)+'　›　'+esc(q.spot)+'</small><h3 style="margin:6px 0">'+esc(q.quest)+'</h3><span style="color:#83e2d4">'+esc(q.gains==='第一关出击 1 次后换关'?'完成后换关':q.gains==='每日任务出击一次'?'每日任务':q.gains)+'</span></div><div style="text-align:right"><strong style="color:#f7d289;font-size:18px">× '+q.runs+'</strong><p>'+q.ap+' AP / 次</p></div></div>'
 return html+'<small>Mooncell · '+esc(r.status)+'</small><p data-note57>按常规 AP 规划，限时减免以游戏为准。掉落按期望值估算。</p></section>'
}

