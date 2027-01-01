'use strict';
let weekBusy=false,weekResult=null,weekMode='ap',weekOpen=false,weekMsg='',weekCancel=false,weekUsed=false
let weekSession=null
function weekCompleted(notice){
 return !!(weekSession&&!weekCancel&&live?.token===weekSession.token&&live.page===weekSession.page&&notice&&notice.source==='BBC 原版'&&notice.kind==='ok'&&notice.title==='脚本停止！'&&notice.id&&
       String(notice.message).replace(/\s/g,'')==='页面'+live.page+'任务结束！已完成设定次数刷本任务！'&&live.remaining===0)
}
function navigationPoll(){return localStorage.getItem('weekly.poll')||'100'}
let replayEnabled=typeof document!=='undefined'&&localStorage.getItem('weekly.replay')==='on', replayActive=false
async function replayCall(action,data){
 const res=await fetch('replay-'+action,{method:'POST',body:data?JSON.stringify({time:Date.now()/1000,...data}):''})
 if(!res.ok)throw Error('诊断录制请求失败')
 return res.json()
}
async function replayEvent(data){
 if(replayActive)try{await replayCall('event',data)}catch{}
}
async function weekCall(body=''){
 if(body)body+=' '+navigationPoll()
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
 if(bondServer()!=='CN')return plusAlert('自动周常仅支持国服')
 if(live?.stopping||waiting>Date.now()){
  weekMsg='正在等待 BBC 完成操作';render()
  for(let i=0;i<50&&(live?.stopping||waiting>Date.now());i++)await new Promise(r=>setTimeout(r,100))
  if(weekBusy)return
 }
 if(live?.stopping||live?.running||live?.battle||live?.prompt){
  weekMsg=live?.prompt?'请先处理 BBC 提示':live?.stopping?'BBC 正在停止，稍后可重新抽取':'BBC 仍有任务运行中';render();return
 }
 weekBusy=true;weekCancel=false;weekUsed=false;weekResult=null;weekMsg='正在读取周常并规划，请勿操作模拟器…';render()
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
 if(!await plusConfirm('按当前配队和 BBC 运行设置执行 '+plan.runs+' 次，常规消耗 '+plan.ap+' AP。请确认 BBC 已连接 MuMu 0、游戏队伍正确且体力充足。体力不足时 BBC 可能使用所选苹果。\n'+plan.routes.map(q=>q.quest+' × '+q.runs).join('\n')))return
 if(weekBusy||weekUsed||weekResult?.stamp!==stamp||weekMode!==mode)return
 weekBusy=true;weekCancel=false;weekUsed=true;weekResult.plans[mode].used=true
 try{
  if(typeof document!=='undefined'){const gate=await fetch('cache-task',{method:'POST',body:'on'});if(!gate.ok)throw Error('请等待缓存操作完成')}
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
  weekMsg='周常路线已完成'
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
 let html='<section><div class="row"><h2 style="margin:0;flex:1">'+back+'自动周常 · 国服</h2>'+btn(r?'重新读取':'读取周常并规划',scanWeek,'primary',lock)+(weekBusy?btn('停止',stopWeek):'')+'</div><p style="color:#86dbd3">'+esc(weekMsg||'MuMu 0　·　只读取任务板，执行时再确认每日副本是否开放')+'</p></section>'
 html+='<section class="row"><b>导航截图间隔</b>'+sel([50,75,100,150,200,300,500].map(v=>[v,v+' ms']),navigationPoll(),v=>localStorage.setItem('weekly.poll',v))+tip57('默认 100 ms · 下次定位时生效 · 切章最长等待 15 秒')+'</section>'
 html+='<section class="row"><b>本地诊断</b>'+btn(replayActive?'正在录制 · 停止录制':replayEnabled?'自动录制：开':'自动录制：关',async()=>{
  if(replayActive){await replayCall('stop');replayActive=false}
  else replayEnabled=!replayEnabled
  localStorage.setItem('weekly.replay',replayEnabled?'on':'off');render()
 })+btn('打开录像目录',()=>replayCall('open'))+tip57('一键执行期间录制 MuMu 0 国服画面及操作 · 容量和清理时间可设置')+'</section>'
 if(!r)return html
 const done=r.tasks.filter(t=>t.done).length
 html+='<section>'+btn((weekOpen?'▾':'▸')+'　本周进度　'+done+' / '+r.tasks.length+'　　'+(weekOpen?'收起':'展开'),()=>{weekOpen=!weekOpen;render()}) 
 if(weekOpen)for(const t of r.tasks)html+='<div style="display:flex;align-items:center;gap:16px;padding:9px 0;border-bottom:1px solid #334155"><b style="min-width:75px;color:'+(t.done?'#78dfce':'#f4cd88')+'">'+(t.done?'已完成':t.now+' / '+t.total)+'</b><span>'+esc(t.name)+'</span></div>'
 html+='</section><section><h2>推荐关卡</h2><div class="row">'
 for(const [k,title] of [['ap','最少体力'],['runs','最少次数']]){
  const v=r.plans[k]
  html+=btn(title+(v.ap!=null?'　'+v.ap+' AP · '+v.runs+' 次':''),()=>{if(!weekBusy){weekMode=k;weekUsed=!!v.used;render()}},weekMode===k?'on':'',lock)
 }
 html+='<div style="flex-basis:100%"></div>'
 for(const [i,q] of (plan.routes||[]).entries()){
  html+=num('第'+(i+1)+'关次数',q.runs,1,999,x=>{
   if(weekBusy||weekUsed||weekResult!==r)return
   setRouteRuns(plan,i,x)
   render()
  }).replace('<input','<input '+(weekBusy||weekUsed?'disabled':''))
 }
 if(plan.routes?.length)html+='<b>共 '+plan.runs+' 次　·　预计 '+plan.ap+' AP</b>'
 html+='<span style="flex:1"></span>'+btn('一键执行',executeWeek,'primary',weekBusy||weekUsed||!plan.routes?.length?'disabled':'')+'</div>'
 if(plan.warning)html+='<p>'+esc(plan.warning)+'</p>'
 else if(!plan.routes?.length)html+='<p>已无待刷任务</p>'
 else for(const [i,q] of plan.routes.entries())html+='<div style="margin:12px 0;padding:14px 18px;border-radius:12px;background:#141e2e;border:1px solid #324258;display:flex;gap:18px;align-items:center"><b style="color:#83e2d4;font-size:19px">0'+(i+1)+'</b><div style="flex:1"><small>'+esc(q.chapter)+'　›　'+esc(q.spot)+'</small><h3 style="margin:6px 0">'+esc(q.quest)+'</h3><span style="color:#83e2d4">'+esc(q.gains)+'</span></div><div style="text-align:right"><strong style="color:#f7d289;font-size:18px">× '+q.runs+'</strong><p>'+q.ap+' AP / 次</p></div></div>'
 return html+'<small>Mooncell · '+esc(r.status)+'</small><p data-note57>按常规 AP 规划，限时减免以游戏为准。掉落按期望值估算。</p></section>'
}

const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],clone=x=>JSON.parse(JSON.stringify(x));
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pic=(src,cls='mini')=>src?`<img class="${cls}" draggable="false" loading="lazy" src="${esc(src)}">`:'';
const range=n=>Array.from({length:n},(_,i)=>i),slots=range(6),front=range(3);
const paths=['M3 4h7v7H3z M14 4h7v7h-7z M3 15h7v6H3z M14 15h7v6h-7z','M4 5h16M4 12h16M4 19h16 M9 3v4m7 3v4m-8 3v4','M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 8v4l3 2','M5 3l6 6-2 2-6-6zM14 14l7 7m-1-18a6 6 0 0 0-7 7L3 20l1 1 10-10a6 6 0 0 0 7-7l-4 4-2-2z','M4 20V10h3v10z M11 20V4h3v16z M18 20v-7h3v7z','M8 5l10 7-10 7z','M12 4v16M4 12h16','M4 12h16m-6-6 6 6-6 6','M4 4l16 16M20 4 4 20','M3 12h18M12 3v18M5 12a7 7 0 1 1 14 0 7 7 0 1 1-14 0','M6 9l6 6 6-6','M5 12l5 5 9-10']
const glyph43=i=>'<svg class="ic43" aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[i]+'"/></svg>'
function rank43(v){
 if(!v)return '<div class="rarity43 sub">待选择</div>'
 const order=['Saber','Archer','Lancer','Rider','Caster','Assassin','Berserker','Shielder','Ruler','Avenger','MoonCancer','Alterego','Foreigner','Pretender','Beast']
 let j=order.findIndex(x=>x.toLowerCase()===v.class?.toLowerCase())
 const x=j<7?155+80*j:115+80*(j-7),y=j<7?131:206
 return '<div class="rarity43" title="'+esc(v.class)+'">'+(j<0?esc(v.class):'<i style="background-position:'+(32-x)+'px '+(32-y)+'px"></i>')+'<em>'+'★'.repeat(Math.min(5,+v.star||0))+'</em></div>'
}
function face43(pos){
 return '<span class="actorFace">'+pic(db()[name(pos)]?.pic)+(pos===+p.assistIdx?'<img class="mark43" src="fp.png" alt="助战">':'')+'</span>'
}
const tabs=['编辑配队','礼装与助战','编辑操作','运行设置','功能','羁绊计算'];
let D,p,source,tab=0,w=1,t=0,dirty=false,hist=[],seq=0,handlers=new Map(),editing=null;
const db=()=>D.servants[p.server]||D.servants.CH,sk=i=>'servant_'+i+'_name',name=i=>p[sk(i)]||'空位',master=()=>Object.entries(D.master).find(([k,v])=>v.SN===p.master_equip)||['未选择',{}];
const prefix=()=>`round${w}_turn${t}_`,extra=()=>`round${w}_extra`,turns=()=>+p['round'+w+'_turns']||1;
function bind(fn){handlers.set(++seq,fn);return seq}
function btn(text,fn,cls='',attr=''){return `<button class="${cls}" data-act="${bind(fn)}" ${attr}>${text}</button>`}
function sel(values,val,fn){return `<select data-change="${bind(fn)}">${values.map(x=>{const [k,n]=Array.isArray(x)?x:[x,x];return `<option value="${esc(k)}" ${String(k)===String(val)?'selected':''}>${esc(n)}</option>`}).join('')}</select>`}

const hints57={
 '系统缩放':'修改后的缩放比例在重启 BBC 后生效。',
 '无冠位时提前刷新':'选择冠位助战时，如果当前列表未找到冠位助战，就提前刷新。',
 '闪退重启':'检测到游戏闪退后尝试重启游戏并继续任务。',
 '添加好友':'刷本结束出现好友申请界面时自动申请。',
 '操作前间隔':'每次操作前的等待时间，单位为秒。',
 '操作后间隔':'每次操作后的等待时间，单位为秒。',
 '卡死检查间隔':'开启卡死重启后，每隔指定秒数检查一次。',
 '助战滑动后间隔':'滑动助战列表后再等待指定秒数，减少点错位置的情况。',
 '选卡前间隔':'等待指定秒数后识别指令卡，避免卡面尚未显示完整。',
 '随机点击':'在合理范围内随机调整点击位置。',
 '清空体力':'持续消耗可用体力。执行前请核对补充体力的苹果设置。',
 '仅好友助战':'当前屏幕没有好友助战时提前刷新列表。',
 '满破礼装':'仅从者和不识别模式下不检查礼装。',
 '首次调速':'首次战斗时设置战斗速度，方便切换账号。',
 '允许其他苹果':'所选苹果用尽后允许使用其他苹果，不包括圣晶石。',
 '低级苹果补满体力':'允许一次使用多个低级苹果补满体力。',
 'ALL 页不切职阶':'在助战列表的 ALL 页保留当前职阶筛选。',
 '避免连携':'宝具之后尽量选择其他从者的指令卡。',
 '不加速技能':'技能释放后不点击屏幕加速技能动画。',
 '卡死重启':'按下方的卡死检查间隔监测游戏，卡死时尝试重启。',
 '从者满羁绊时停止刷本':'在「编辑配队 → 羁绊与梦火」中设置忽略位置和梦火次数。',
 '卡色优先':'按指令卡候选顺序匹配，关闭后优先考虑暴击星。',
 '1/2指令卡不同从者':'第 1 张和第 2 张指令卡必须来自不同从者。',
 '2/3指令卡不同从者':'第 2 张和第 3 张指令卡必须来自不同从者。',
 '每':'填入完成多少场战斗后强制刷新助战列表。填 0 关闭。',
 '累计掉落':'先选择要监测的礼装图片，再填写目标张数。填 0 关闭。',
 '随机时间':'在操作前间隔基础上，额外等待 0 到设定值之间的随机秒数。',
 '滑动限制':'助战列表滑块的极限位置，原版要求小于 0.966。',
 '冠位数量':'每名冠位从者提供 1 个免费报酬槽。',
 '启动时自动连接上次设备':'下次启动 BBC 时尝试连接上次使用的设备。',
 '出击前确认助战':'开始刷本前显示助战设置确认界面。'
}
function tip57(text){
 return text?'<span class="tip57" role="note" tabindex="0" aria-label="'+esc(text)+'">!</span>':''
}
function notes57(root){
 for(const note of root.querySelectorAll('[data-note57]')){
  const box=note.closest('details,section,#modal')||root
  const header=box.querySelector(':scope > summary,:scope > .bar,:scope > h2,:scope > .row')
  const msg=note.textContent.trim()
  note.remove()
  if(!msg||!header)continue
  const prev=header.querySelector(':scope > .group57')
  if(prev){prev.setAttribute('aria-label',prev.getAttribute('aria-label')+'\n'+msg);continue}
  const icon=document.createElement('span')
  icon.className='tip57 group57';icon.tabIndex=0;icon.textContent='!'
  icon.setAttribute('role','note');icon.setAttribute('aria-label',msg)
  header.classList.add('hasNote57')
  if(box===root&&root.id==='modal')header.insertBefore(icon,header.lastElementChild)
  else header.append(icon)
 }
}
let bubble57,owner57
function close57(){bubble57?.remove();bubble57=owner57=null}
function open57(e){
 const a=e.target.closest?.('.tip57')
 if(!a||a===owner57)return
 close57();owner57=a
 const b=bubble57=document.createElement('div')
 b.className='bubble57';b.textContent=a.getAttribute('aria-label')
 const host=a.closest('dialog')||document.body
 if(b.showPopover)b.setAttribute('popover','manual')
 host.append(b);if(b.showPopover)b.showPopover()
 const r=a.getBoundingClientRect(),t=b.getBoundingClientRect()
 b.style.left=Math.max(8,Math.min(innerWidth-t.width-8,r.right-t.width+10))+'px'
 b.style.top=(r.bottom+t.height+10<=innerHeight?r.bottom+7:Math.max(6,r.top-t.height-7))+'px'
}
for(const type of ['pointerover','focusin'])document.addEventListener(type,open57)
for(const type of ['pointerout','focusout'])document.addEventListener(type,e=>{if(e.target===owner57)close57()})
document.addEventListener('click',e=>{if(e.target.closest?.('.tip57')){e.preventDefault();e.stopPropagation();open57(e)}},true)
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&bubble57){e.preventDefault();close57()}},true)
document.addEventListener('scroll',close57,true)
document.addEventListener('close',close57,true)
window.addEventListener('resize',close57)
function check(n,v,fn){return `<label class="field">${esc(n)} <input type="checkbox" ${v?'checked':''} data-change="${bind(fn)}">${tip57(n==='每'?'':hints57[n])}</label>`}
function num(n,v,min,max,fn,step=1){return `<label class="field">${esc(n)}<input type="number" value="${esc(v)}" min="${min}" max="${max}" step="${step}" data-change="${bind(x=>{if(x===''||+x<min||+x>max||!Number.isFinite(+x)||(step===1&&!Number.isInteger(+x))){plusAlert('请输入有效范围内的数值');render();return}fn(+x)})}">${tip57(n==='每'?'':hints57[n])}</label>`}
function eventClosest53(e,selector){
 const node=e.target
 const element=node instanceof Element?node:node?.parentElement
 return element instanceof Element?element.closest(selector):null
}
document.addEventListener('click',e=>{let b=eventClosest53(e,'[data-act]');if(b)handlers.get(+b.dataset.act)?.()});
document.addEventListener('change',e=>{let b=e.target;if(b.dataset.change)handlers.get(+b.dataset.change)?.(b.type==='checkbox'?b.checked:b.value)});
function closeModal(){$('dialog').close()}
function modal(title,html){$('#modal').innerHTML=`<div class="bar"><h2>${esc(title)}</h2>${btn('×',closeModal,'closeX','aria-label="关闭" title="关闭"')}</div>`+html;close57();if(!$('dialog').open)$('dialog').showModal();notes57($('#modal'))}
function change(fn){let old=clone(p);try{fn()}catch(e){p=old;plusAlert(e.message);return}if(old.assistIdx!==p.assistIdx||slots.some(i=>old[sk(i)]!==p[sk(i)])){
 firePlans.delete(p)
 p.ignoreFriendship=slots.filter(i=>p[sk(i)]&&p[sk(i)]===old[sk(i)]&&ignored(old,i)&&i!==p.assistIdx).map(i=>bondIndex(p,i)).join('')
}
sync(old);dirty=true;closeModal();render()}
function put(k,v){change(()=>p[k]=v)}
function load(k){source=k;cdCuts={};p=clone(D.plans[k]);w=1;t=0;hist=[];dirty=false;render()}

function navigate(i){tab=i;render();$('main').scrollTop=0}
function render(){if(tab===1)tab=0;Object.assign(p,clone(shared));
 if($(".adv46"))adv46=$(".adv46").open;const opened=!!$("details.fallback[open]");handlers.clear();seq=0
 t=0;while(w>1&&!available(w))w--;
 $('#state').textContent=dirty?'●  临时编辑中':'本地方案  /  '+(p.server||'CH');
 $('nav').innerHTML=tabs.map((n,i)=>i===1?'':btn(glyph43(i?i-1:0)+n,()=>navigate(i),i===tab?'on':'')).join('');
 $('#region').innerHTML='区服 '+sel(Object.keys(D.servants),p.server,chooseRegion104)
 draftBar();side101();queueMicrotask(updateTeam17);
 $('main').innerHTML=[team,equipment,actions,settings,panel101,panel101][tab]();art101();close57();notes57($('main'));if(opened&&$(".fallback"))$(".fallback").open=true;
}
function chooseHero(i){
 let keys=Object.keys(db()),cl='全部职阶';
 const rows=[['Saber','Archer','Lancer','Rider','Caster','Assassin','Berserker'],['Shielder','Ruler','Avenger','MoonCancer','Alterego','Foreigner','Pretender','Beast']];
 function pick(x){cl=x;all('.classbtn').forEach(b=>{let on=b.dataset.class===x;b.classList.toggle('chosen',on);b.setAttribute('aria-pressed',on)});filter();$('#heroes').scrollTop=0}
 function glyph(x,cx,cy){return btn('<span style="background-position:'+ (32-cx)+'px '+(32-cy)+'px"></span>',()=>pick(x===cl?'全部职阶':x),'classbtn','data-class="'+x+'" title="'+x+'" aria-label="'+x+'"')}
 let icons=rows.map((row,y)=>'<div class="classrow">'+row.map((x,j)=>glyph(x,155-y*40+80*j,131+y*75)).join('')+'</div>').join('');
 modal('选择从者 · '+(i+1)+' 号位',`<div class="row"><input class="grow" id="query" placeholder="搜索名称、别名或编号">${btn('清空位置',()=>put(sk(i),null))}</div><div class="classes">${glyph('全部职阶',355,56)}<div>${icons}</div></div><div class="choices" id="heroes"></div>`);
 let tiles=keys.map(k=>{let v=db()[k];return btn(pic(v.pic,'')+'<div class="name">'+esc(k)+'</div><small>'+esc(v.class)+' '+esc(v.star)+'★</small>',()=>put(sk(i),k),p[sk(i)]===k?'on':'',`title="${esc(k)}"`)});
 function filter(){let q=$('#query').value.toLowerCase().trim();$('#heroes').innerHTML=tiles.filter((_,j)=>{let k=keys[j],v=db()[k];return (cl==='全部职阶'||v.class===cl)&&[k,v.other_name,v.SN].join(' ').toLowerCase().includes(q)}).join('')||'无匹配从者'}
 $('#query').oninput=filter;pick('全部职阶');$('#query').focus()
}
const firePlans=new WeakMap()
function bondIndex(d,i){
 const a=d.assistIdx
 return a===i?'':String(i+1-(a!=null&&i>a?1:0))
}
function ignored(d,i){
 const key=bondIndex(d,i)
 return !!key&&String(d.ignoreFriendship||'').includes(key)
}
function fireCounts(d){
 const values=firePlans.get(d)||[]
 return slots.map(i=>d[sk(i)]&&i!==d.assistIdx&&!ignored(d,i)?values[i]||0:0)
}
function setBond(i,value){
 if(!p[sk(i)]||p.assistIdx===i)return
 const counts=fireCounts(p);counts[i]=Number(value)||0
 const ignore=slots.filter(j=>j===i?value==='ignore':ignored(p,j)).map(j=>bondIndex(p,j)).join('')
 firePlans.set(p,counts)
 if(ignore!==(p.ignoreFriendship||''))put('ignoreFriendship',ignore)
 else render()
}
function bondControl(i){
 if(p.assistIdx===i||!p[sk(i)])return '<span class="bondOff">'+(p.assistIdx===i?'助战':'空位')+'</span>'
 const skip=ignored(p,i)
 return btn(skip?'✓　忽略满绊':'忽略满绊',()=>setBond(i,skip?0:'ignore'),skip?'on':'','aria-pressed="'+skip+'"')+
 `<label class="fireRow" aria-disabled="${skip}">梦火<input class="fireInput" type="text" inputmode="numeric" autocomplete="off" data-pos="${i}" aria-label="${i+1} 号位梦火次数" title="0 至 6 次" value="${fireCounts(p)[i]}" ${skip?'disabled':''}>次</label>`
}
document.addEventListener('focusin',e=>{if(e.target.matches('.fireInput'))e.target.select()})
document.addEventListener('input',e=>{
 const box=e.target
 if(!box.matches('.fireInput')||box.disabled)return
 const i=+box.dataset.pos,counts=fireCounts(p)
 if(!/^[0-6]?$/.test(box.value)){box.value=counts[i];box.select();return}
 counts[i]=Number(box.value);firePlans.set(p,counts)
})
document.addEventListener('focusout',e=>{if(e.target.matches('.fireInput')&&!e.target.value)e.target.value='0'})
document.addEventListener('keydown',e=>{if(e.target.matches('.fireInput')&&e.key==='Enter')e.target.blur()})
function swap(i,j){if(i===j)return;change(()=>{[p[sk(i)],p[sk(j)]]=[p[sk(j)],p[sk(i)]];if(p.assistIdx===i)p.assistIdx=j;else if(p.assistIdx===j)p.assistIdx=i})}
function team(){
 return `<div class="team"><div class="party">`+slots.map(i=>{
 let h=db()[name(i)],assist=p.assistIdx===i;
 return (i===3?'</div><div class="party">':'')+`<div draggable="true" data-slot="${i}" class="slot ${assist?'support':''}"> <div class="bar"><small>0${i+1} ${assist?'助战':''}</small><div class="slotTools">${h?btn('−',()=>put(sk(i),null),'minus','title="移除从者" aria-label="移除第'+(i+1)+'号从者"'):''}</div></div>${btn((h?.pic?pic(h.pic,'')+(assist?'<img class="fp" src="fp.png" alt="助战">':''):'<div class="empty">＋</div>')+`<span class="name">${esc(name(i))}</span>`,()=>chooseHero(i),'portrait',`title="${esc(name(i))}"`)}${rank43(h)}${btn(assist?'助战设置':'设为助战',()=>assist?$('#assist').scrollIntoView({block:'center'}):put('assistIdx',i),assist?'on':'' )}</div>`
 }).join('')+`</div></div><div class="loadout">${equipment()}</div><section class="bondPanel"><h2>羁绊与梦火</h2><div class="bondGrid">${slots.map(i=>`<div title="${esc(name(i))}"><div class="bondName"><em>0${i+1}</em><span class="name">${esc(name(i))}</span></div><div class="bondSlot">${bondControl(i)}</div></div>`).join('')}</div></section><section class="overview"><h2>三面概览</h2><div class="trio">${front.map(i=>btn(`第 ${i+1} 面　·　${waveText(i+1)}${preview(i+1)}`,()=>{if(!available(i+1))return plusAlert("请先设置前一面宝具或选卡");w=i+1;t=0;navigate(2)})).join('')}</div></section>`
}
function masterView(){let [k,v]=master();return `<div class="row">${pic(v.pic)}<b>${esc(k)}</b></div>`}
function chooseMaster(){modal('选择御主礼装','<div class="outfits">'+Object.entries(D.master).map(([k,v])=>btn(pic(v.pic)+'<div>'+esc(k)+'</div>',()=>put('master_equip',v.SN),p.master_equip===v.SN?'on':'')).join('')+'</div>')}
const asList=x=>x==null?[]:Array.isArray(x)?x:[x];
const grand30=d=>['冠位助战','冠位助战仅礼装'].includes(d.assistMode)
function ordinary30(d){
 return [...new Set(asList(d.assistEquip).flat().filter(Boolean))]
}
function equipSlots(){
 if(!grand30(p))return [ordinary30(p),null,null]
 return Array.isArray(p.assistEquip)?p.assistEquip:[p.assistEquip,null,null]
}
function mode30(mode){
 change(()=>{
  const was=grand30(p),a=ordinary30(p)
  p.assistMode=mode
  if(!was&&grand30(p))p.assistEquip=[a.length?a:null,null,null]
  if(was&&!grand30(p))p.assistEquip=asList(p.assistEquip)[0]||null
 })
}
function manageCE(index,pending,filter=''){
 const names=Object.keys(D.equip)
 let queue=Promise.resolve(),changed=false
 const enqueue=fn=>queue=queue.then(fn).catch(e=>pluginFault('礼装管理失败',e))
 modal('助战礼装 · 槽位 '+(index+1),'<div class="row pickerTop"><input class="grow" id="manageSearch" placeholder="搜索名称"><span>编辑名称 · 回车或失焦保存</span>'+btn('完成',()=>enqueue(()=>{render();equipPick(index,pending)}),'gold')+'</div><div class="choices ceRows">'+names.map((n,j)=>'<div>'+pic(D.equip[n],'ceThumb')+'<input maxlength="40" aria-label="礼装名称" value="'+esc(n)+'">'+btn('−',()=>enqueue(()=>commit(j,true)),'minus danger','aria-label="删除礼装" title="删除礼装"')+'</div>').join('')+'</div>')
 const rows=all('.ceRows>div'),search=$('#manageSearch')
 search.value=filter
 search.oninput=()=>rows.forEach((row,j)=>row.hidden=!names[j]||!names[j].toLowerCase().includes(search.value.trim().toLowerCase()))
 search.oninput()
 rows.forEach((row,j)=>{
  const input=row.querySelector('input')
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)input.blur()}
  input.onblur=()=>{const value=input.value.trim();if(value!==names[j])enqueue(()=>commit(j,false,value))}
 })
 $('dialog').addEventListener('close',()=>enqueue(()=>{if(changed&&!$('dialog').open)render()}),{once:true})
 async function commit(j,remove,value){
  const old=names[j],input=rows[j].querySelector('input')
  const name=remove?null:value
  if(!old||name===old)return
  if(!remove&&!name){input.value=old;return plusAlert('请输入新的礼装名称')}
  const used=groups.filter(g=>g&&ordinary30(g.p).includes(old)).length
  if(remove&&!await plusConfirm('删除「'+old+'」及配套识别图？'+(used?'会从 '+used+' 支临时配队移除此候选。':'')+'已导出的方案不会修改。'))return
  if(live?.running||live?.stopping||waiting>Date.now()){input.value=old;return plusAlert('请在任务停止后管理礼装')}
  try{
   const r=await fetch('ce-manage',{method:'POST',body:JSON.stringify({old,name})}),items=await r.json()
   if(!r.ok)throw Error(items.error)
   D.equip=items
   const swap=v=>v===old?name:v
   const list=a=>a.map(swap).filter(Boolean)
   pending=list(pending)
   for(const g of groups){
    if(!g||!ordinary30(g.p).includes(old))continue
    const d=g.p
    if(grand30(d))d.assistEquip=asList(d.assistEquip).map(x=>Array.isArray(x)?(list(x).length?list(x):null):swap(x))
    else d.assistEquip=list(ordinary30(d)).concat(null,null,null).slice(0,3)
    g.dirty=true;if(d===p)dirty=true
   }
   for(const k of Object.keys(localStorage))if(k.startsWith('bond.map.')&&localStorage.getItem(k)===old)localStorage.setItem(k,name||'-')
   for(const [id,n] of [[9403520,'午茶'],[9407480,'nff'],...Object.values(bondCatalog).flatMap(c=>Object.entries(c.equips))]){
    const k='bond.map.'+id
    if(n===old&&!localStorage.getItem(k))localStorage.setItem(k,name||'-')
   }
   names[j]=name;changed=true
   if(remove)rows[j].hidden=true
   else input.value=name
   snapshot();saveDrafts();queueMicrotask(updateTeam17)
   if(!$('dialog').open)render()
  }catch(e){input.value=old;pluginFault('礼装管理失败',e)}
 }
}
function equipPick(i,pending=null){
 let isTag=i===-1,lib=isTag?D.tags:D.equip,old=isTag?p.assistTags:equipSlots()[i],chosen=new Set(pending??asList(old));
 if(isTag){const names=new Map([...chosen].map(x=>[short55(x),x]));lib=Object.fromEntries(Object.entries(lib).map(([k,v])=>[names.get(k)||k,v]))}
 let limit=grand30(p)?4:3;let keys=[...new Set([...Object.keys(lib),...chosen])];
 modal(isTag?'助战标签':'助战礼装 · 槽位 '+(i+1),`<div class="row pickerTop"><input type="search" id="ceSearch" placeholder="搜索名称"><span id="total"></span>${isTag?'':btn('识别礼装',maker)+btn('管理',()=>manageCE(i,all('.ces input:checked').map(x=>keys[+x.value]),$('#ceSearch').value),'','id="ceManage"')+btn('刷新',()=>reload(true))}</div>${isTag?'':``}<div class="choices ces">${keys.map((k,j)=>`<label><input type="checkbox" value="${j}" ${chosen.has(k)?'checked':''}>${pic(lib[k],'')}<div>${esc(isTag?short55(k):k)}</div><i>✓</i></label>`).join('')}</div><div class=pickFoot>`+btn('清空选择',()=>{all('.ces input').forEach(x=>x.checked=false);refresh()})+btn('应用选择',()=>{
 let v=all('#modal input:checked').map(el=>keys[+el.value]);if(isTag)return put('assistTags',v.map(x=>tagPaths55[x]||x));
 if(v.length>limit)return plusAlert("最多选择 "+limit+" 个礼装");if(!grand30(p))return put('assistEquip',v.concat(null,null,null).slice(0,3));let a=clone(equipSlots());a[i]=v.length>1||v.length&&Array.isArray(old)?v:v[0]??null;put('assistEquip',a)
 },'gold')+'</div>')
 const grid=$('.ces')
 async function reload(force=false){
  if(isTag||!grid.isConnected||!$('dialog').open)return
  try{
   const res=await fetch('equip-list');if(!res.ok)throw Error('读取礼装失败')
   const items=await res.json()
   if(!grid.isConnected||!$('dialog').open)return
   if(!force&&JSON.stringify(Object.keys(items).sort())===JSON.stringify(Object.keys(lib).sort()))return
   const selected=all('.ces input:checked').map(x=>keys[+x.value])
   D.equip=Object.fromEntries(Object.entries(items).sort(([a],[b])=>Number(b in lib)-Number(a in lib)))
   equipPick(i,selected)
  }catch(e){if(force)plusAlert(e.message)}
 }
 function maker(){
  const selected=all('.ces input:checked').map(x=>keys[+x.value])
  scanCE(()=>equipPick(i,selected))
 }
 if(!isTag){
  const timer=setInterval(()=>{if(!grid.isConnected||!$('dialog').open)clearInterval(timer);else reload()},1300)
  reload()
 }
 function refresh(){
 const count=all('.ces input:checked').length
 $('#total').textContent='已选 '+count+(isTag?' 项 · 可多选':' / '+limit+(count>limit?' · 请取消多余项':''))
 for(const x of all('.ces input'))x.disabled=!isTag&&count>=limit&&!x.checked
 $('.pickFoot .gold').disabled=!isTag&&count>limit
 for(let l of all('.ces label'))l.hidden=!l.textContent.toLowerCase().includes($('#ceSearch').value.trim().toLowerCase())
 }
 $('#ceSearch').oninput=refresh;$('.ces').onchange=refresh;refresh()
}
const toggle=(k,n)=>check(n,p[k],x=>put(k,typeof p[k]==='boolean'?x:+x));
function equipment(){
 return `<section><div class="bar"><h2>御主礼装</h2>${btn('更换',chooseMaster)}</div>${masterView()}</section><section id="assist"><div class="bar"><h2>助战礼装</h2><div class="row"><label>识别 ${sel(['不识别','仅礼装','仅从者','从者礼装','冠位助战','冠位助战仅礼装'],p.assistMode,mode30)}</label></div></div>${`<div class="trio">${front.map(i=>{let grand=['冠位助战','冠位助战仅礼装'].includes(p.assistMode),off=(['不识别','仅从者'].includes(p.assistMode)||i&&!grand)?'disabled':'';
 if(i===1)return '<div class="bond '+(off?'off':'')+'">羁绊礼装<div>'+['任意','NP50','初始'].map(v=>btn(v==='NP50'?'50充':v,()=>put('jbType',v),(p.jbType||'任意')===v?'on':'',off)).join('')+'</div></div>';
 let a=asList(equipSlots()[i]);return btn(`<small>槽位 0${i+1} · ${['普通','羁绊','报酬'][i]}</small><div>`+a.map(k=>pic(D.equip[k])).join('')+'</div>'+esc(!grand&&a.length>3?'已超限 · 请减少至 3 件':a.join(' / ')||'＋ 添加礼装'),()=>equipPick(i),"",off)}).join('')}</div>`}</section>`
}

function available(n){
 let existing='round'+n+'_turn0_';
 if(['np','skill','strategy','condition'].some(x=>p[existing+x]?.length))return true;
 for(let a=1;a<n;a++){
 let k='round'+a+'_turn0_',depth=0;
 for(let x of p[k+'skill']||[]){if(x?.[0]==='Start')depth++;if(x?.[0]==='End')depth--}
 if(depth||(!p[k+'np']?.length&&!p[k+'strategy']?.length))return false
 }return true
}
function waveText(n){
 let key='round'+n+'_turn0_',rules=p[key+'strategy']||[];
 return rules.length?(rules.every(r=>[r.card1,r.card2,r.card3].every(c=>c&&(c.type===2||c.cards?.length)))?'应用出卡策略':'出卡策略未完成'):'宝具 '+((p[key+'np']||[]).join(' → ')||'未设')
}
function turnBar(){
 return '<div class="row">'+front.map(i=>btn('第 '+(i+1)+' 面　·　'+waveText(i+1),()=>{w=i+1;t=0;render()},w===i+1?'on':'',available(i+1)?'':'disabled')).join('')+''+tip57('设置宝具或选卡并闭合条件后解锁下一面')+'</div>'
}
function skillInfo(id,k=prefix()+"skill",idx=Infinity){
 let i=Math.floor((id-1)/3),j=(id-1)%3,v=i===3?master()[1]:db()[name(orderAt(k,idx)[i])];
 return [i===3?'御主':(i+1)+' 号位',v?.skill_name?.[j]||'技能 '+(j+1),v?.skill_type?.[j]??0]
}
function describe(x,k,i){
 let [id,a,b]=asList(x);
 if(id===13)return '选敌 · '+a+' 号';
 if(id==='Start')return '条件开始 · '+(a?'满足时施放':'不满足时施放');
 if(typeof id==='string'&&id.startsWith('令咒'))return id+' → '+a+' 号';
 if(id==='End')return '条件结束';
 if(!Number.isInteger(id)||id<1||id>12)return JSON.stringify(x);
 let [who,n]=skillInfo(id,k,i);
 return who+' · '+n+(a!=null?' → '+a+' 号':'')+(b!=null?' ⇄ '+b+' 号':'')
}
let inserting=null;
function inside(k){return inserting?.p===p&&inserting.k===k&&p[k]?.at(-1)?.[0]==='End'}
function append(k,v){change(()=>{let a=p[k]||(p[k]=[]);a.splice(a.length-(inside(k)?1:0),0,v)})}
function paired(a){
 let open=false;
 for(let x of a){if(x?.[0]==='Start'){if(open)return false;open=true}
 if(x?.[0]==='End'){if(!open)return false;open=false}}
 return !open
}
function removeStep(k,i){
 let a=p[k],tag=a[i]?.[0],other=-1;
 if(tag==='Start'||tag==='End'){
  let dir=tag==='Start'?1:-1;
  for(let j=i+dir;j>=0&&j<a.length;j+=dir){
   if(a[j]?.[0]===tag)break;
   if(a[j]?.[0]===(dir===1?'End':'Start')){other=j;break}
  }
  inserting=null
 }
 change(()=>{p[k]=a.filter((x,j)=>j!==i&&j!==other);
 if((tag==='Start'||tag==='End')&&!p[k].some(x=>x?.[0]==='Start'))p[prefix()+'condition']=null})
}
function preview(n){
 const k='round'+n+'_turn0_skill', groups=[]
 let last=null
 ;(p[k]||[]).forEach((x,i)=>{
  const id=actionID(x)
  if(id>=1&&id<=12){
   const who=id>=10?6:orderAt(k,i)[Math.floor((id-1)/3)]
   if(!last||last.who!==who){
    const v=who===6?master()[1]:db()[name(who)]
    const face=who===+p.assistIdx&&who<6?'<span class="supportFace">'+pic(v?.pic)+'<img class="fpMini" src="fp.png" alt="助战"></span>':pic(v?.pic)
    last={who,html:face}
    groups.push(last)
   }
   last.html+='<span class="microSkill" title="'+esc(describe(x,k,i))+'">'+icon(id,k,i)+'</span>'
  }else{
   last=null
   groups.push({marker:'<small>'+esc(id===13?'◎'+x[1]:x?.[0]==='Start'?'〔':x?.[0]==='End'?'〕':'令咒')+'</small>'})
  }
 })
 return '<span class="micro">'+(groups.map(g=>g.marker||'<span>'+g.html+'</span>').join('')||'<small>未排技能</small>')+'</span>'
}
function addSkill(k,id,idx=-1){
 let [who,n,type]=skillInfo(id,k,idx<0?Infinity:idx),a=1,b=4,old=idx<0?null:p[k][idx];
 if(Array.isArray(old)){a=old[1]??1;b=old[2]??4}
 function apply(v){if(idx<0)append(k,v);else change(()=>p[k][idx]=v)}
 if(specialSkill(k,id,idx,apply))return;
 if(!type&&idx<0)return apply(id);
 let lineup=orderAt(k,idx<0?Infinity:idx);
 targets(k,who+' · '+n,(pos,left)=>apply(left?[id,left,pos]:[id,pos]),lineup,type===2)
}
function actionID(x){return Number.isInteger(x)?x:Number.isInteger(x?.[0])?x[0]:typeof x?.[0]==='string'&&!['Start','End'].includes(x[0])&&!x[0].startsWith('令咒')?x[1]:0}
function cdKey(id,k,i){
 return (id>9?'master':orderAt(k,i)[Math.floor((id-1)/3)])+':'+((id-1)%3)
}
function used(k){
 let set=new Set();
 for(let a=1;a<=w;a++){
 let key='round'+a+'_turn0_skill';
 let steps=p[key]||[],cut=cdCuts[a],from=0;
 if(cut&&JSON.stringify(steps.slice(0,cut.length))===JSON.stringify(cut)){set.clear();from=cut.length}
 for(let [i,x] of steps.entries()){if(i<from)continue;let id=actionID(x);if(id&&id<=12)set.add(cdKey(id,key,i))}
 }
 if(k.endsWith('extraSkill'))for(let [i,x] of (p[k]||[]).entries()){let id=actionID(x);if(id&&id<=12)set.add(cdKey(id,k,i))}
 return set
}
function icon(id,k,i=Infinity){let n=skillInfo(id,k,i)[1];return pic(D.icons?.[n])||'<b>'+((id-1)%3+1)+'</b>'}
let moving=null;
function chain43(k,list){
 let groups=[],last
 list.forEach((x,i)=>{
  const id=actionID(x),skill=id>=1&&id<=12,who=skill?(id>9?6:orderAt(k,i)[Math.floor((id-1)/3)]):null
  if(!skill||!last||last.who!==who){
   last={who,html:skill?(who===6?pic(master()[1]?.pic):face43(who)):''}
   groups.push(last)
  }
  const edit=x?.[0]==='Start'?()=>condition(k,i):skill&&skillInfo(id,k,i)[2]?()=>addSkill(k,id,i):null
  const target=Array.isArray(x)&&Number.isInteger(x[0])&&x[1]>0?'<b class="aim45'+(x[2]>0?' swap46':'')+'">'+(x[2]>0?Number(x[1])+' ⇄ '+Number(x[2]):'→'+Number(x[1]))+'</b>':''
  const label=skill?icon(id,k,i)+target:id===13?glyph43(9)+'敌方 '+x[1]:esc(describe(x,k,i))
  last.html+='<span class="step" draggable="true" data-list="'+k+'" data-index="'+i+'" title="'+esc(describe(x,k,i))+'">'+(edit?btn(label,edit,'editstep'):label)+btn('×',()=>removeStep(k,i),'warn','aria-label="移除操作"')+'</span>'
 })
 return '<div class="chain43">'+groups.map(g=>'<div class="block43">'+g.html+'</div>').join(glyph43(7))+'</div>'
}
function track(k,np=false){
 let list=p[k]||[];
 if(!np&&k===prefix()+'skill'&&list.length)return chain43(k,list);
 if(!list.length)return '<p class="sub">尚未添加操作</p>';
 return '<div class="track">'+list.map((x,i)=>{
 let id=actionID(x),label=np?x+' 号 · '+name(orderAt(prefix()+'skill')[x-1]):describe(x,k,i);
 let edit=x?.[0]==='Start'?()=>condition(k,i):!np&&id&&id<=12&&skillInfo(id,k,i)[2]?()=>addSkill(k,id,i):null;
 let detail=label;if(!np&&id>=1&&id<=12)label=compact(x,id);return '<div title="'+esc(detail)+'" class="step" draggable="true" data-list="'+k+'" data-index="'+i+'"><small>0'+(i+1)+'</small>'+(np?pic(db()[name(orderAt(prefix()+'skill')[x-1])]?.pic):id===13?"◎":id?icon(id,k,i):'')+(edit?btn(esc(label),edit,'editstep'):esc(label))+btn('×',()=>removeStep(k,i),'warn')+'</div>'
 }).join('')+'</div>'
}
function applyOrderSwap(order,x){
   if(Array.isArray(x)&&x.length===3&&Number.isInteger(x[0])&&x[0]>=10&&x[1]>=1&&x[1]<=3&&x[2]>=4&&x[2]<=6){
    const a=x[1]-1,b=x[2]-1
    ;[order[a],order[b]]=[order[b],order[a]]
   }
}
function reorderSkills(list,from,gap,initial){
 const to=gap-(gap>from?1:0)
 if(to===from)return {to}
 const entries=list.map((value,index)=>({value,index}))
 entries.splice(to,0,entries.splice(from,1)[0])
 if(!paired(entries.map(e=>e.value)))return {error:'不能拆开或嵌套条件边界'}
 // Replay both timelines. BBC stores front-line positions, not servant identities.
 function replay(items){
  const order=initial.slice(),casters=[]
  for(const {value:x,index} of items){
   const id=actionID(x)
   if(id>=1&&id<=9)casters[index]=order[Math.floor((id-1)/3)]
   applyOrderSwap(order,x)
  }
  return casters
 }
 const before=replay(list.map((value,index)=>({value,index}))),after=replay(entries)
 if(before.some((actor,i)=>actor!==after[i]))return {error:'此处换人会改变施放者，请放到原从者在场的位置'}
 return {to,values:entries.map(e=>e.value)}
}
const skillMarker=document.createElement('div')
skillMarker.id='skillMarker'
function clearSkillDrag(){
 skillMarker.remove()
 if(moving)moving.node.classList.remove('dragSource')
 moving=null
}
function insertionPoint(e){
 const {root,node,key,from,list}=moving
 if(!node.isConnected||p[key]!==list||!root.contains(e.target))return null
 const steps=Array.from(root.querySelectorAll('.step'))
 let best
 for(const step of steps){
  const rect=step.getBoundingClientRect()
  const dy=Math.max(rect.top-e.clientY,0,e.clientY-rect.bottom)
  for(const side of [0,1]){
   const x=side?rect.right:rect.left
   const dist=(x-e.clientX)**2+4*dy**2
   if(!best||dist<best.dist)best={dist,x,rect,gap:Number(step.dataset.index)+side}
  }
 }
 if(!best)return null
 return {...best,...reorderSkills(list,from,best.gap,orderAt(key,0))}
}
document.addEventListener('dragstart',e=>{
 const node=eventClosest53(e,'.step')
 if(!node)return
 clearSkillDrag()
 const key=node.dataset.list,root=node.closest('.chain43,.track')
 if(!root||!Array.isArray(p[key]))return
 moving={node,root,key,from:Number(node.dataset.index),list:p[key]}
 e.dataTransfer.effectAllowed='move'
 e.dataTransfer.setData('text/plain',node.dataset.index)
 node.classList.add('dragSource')
})
document.addEventListener('dragover',e=>{
 if(!moving)return
 const hit=insertionPoint(e)
 if(!hit){skillMarker.remove();return}
 e.preventDefault()
 e.dataTransfer.dropEffect=hit.error?'none':'move'
 const {x,rect}=hit
 skillMarker.className=hit.error?'invalid':''
 skillMarker.dataset.label=hit.error||(hit.values?'松开后第 '+(hit.to+1)+' 步':'原位置')
 Object.assign(skillMarker.style,{left:x+'px',top:rect.top+'px',height:rect.height+'px'})
 const width=hit.error?310:120
 skillMarker.style.setProperty('--offset',Math.max(8-x,Math.min(-width/2,innerWidth-width-x-8))+'px')
 if(!skillMarker.isConnected)document.body.append(skillMarker)
})
document.addEventListener('dragleave',e=>{
 if(moving&&!moving.root.contains(e.relatedTarget))skillMarker.remove()
})
document.addEventListener('dragend',clearSkillDrag)
document.addEventListener('drop',e=>{
 if(!moving)return
 const key=moving.key,hit=insertionPoint(e)
 clearSkillDrag()
 if(!hit)return
 e.preventDefault()
 if(hit.values){inserting=null;put(key,hit.values)}
})
function targets(k,title,apply,lineup=orderAt(k),swap=false){
 let block=document.querySelector('.palette[data-key="'+k+'"]'),left=0;
 function choose(back){
 block.innerHTML='<div class="bar"><b>'+esc(title)+(back?' · 选择后排':' · 点击目标头像')+'</b>'+btn('取消',render)+'</div><div class="trio">'+front.map(j=>{
 let pos=j+(back?3:0),n=name(lineup[pos]);
 return btn(pic(db()[n]?.pic)+'<div>'+esc(n)+'</div>',()=>{if(swap&&!back){left=j+1;choose(true)}else apply(j+1+(back?3:0),left)},'on',db()[n]?'':'disabled')
 }).join('')+'</div>'
 }
 choose(false)
}
function palette(k){
 let blocked=used(k);
 return '<div class="palette" data-key="'+k+'"><div class="casters">'+range(4).map(i=>{
 let n=i===3?'御主':name(orderAt(k)[i]),v=i===3?master()[1]:db()[n];
 return '<div><div class="row">'+(i===3?pic(v?.pic):face43(orderAt(k)[i]))+'<span class="grow name">'+esc(n)+'</span></div><div class="skills">'+front.map(j=>{
 let id=i*3+j+1,cd=blocked.has(cdKey(id,k,Infinity)),text=skillInfo(id,k)[1];
 return btn('<span class="skillPic">'+icon(id,k)+(cd?'<b>CD</b>':'')+'</span><small>'+esc(text)+'</small>',()=>addSkill(k,id),'skill','title="'+esc(text)+'" '+(!v||cd?'disabled':''))
 }).join('')+'</div></div>'
 }).join('')+'</div></div>'
}
function seal(k,id){targets(k,id,pos=>append(k,[id,pos]))}
function replacement(){
 let k=prefix()+'replace',old=p[k]||{},map=slots.map(i=>Object.hasOwn(old,i+1)?old[i+1]:i+1);
 const order=orderAt(prefix()+'skill')
 const avatar=v=>v&&order[v-1]>=0&&name(order[v-1])?face43(order[v-1]):'空位'
 modal('回合结束后的站位', '<p data-note57>指定原位置的从者在下一回合出现在哪里。未变化的位置保持原值。</p><div class="positions46">'+slots.map(i=>'<div><h3>下一回合 '+(i+1)+' 号</h3><div id="seat46'+i+'">'+avatar(map[i])+'</div>'+sel([[0,'空位'],...slots.map(j=>[j+1,'原 '+(j+1)+' 号'])],map[i]||0,x=>{map[i]=+x||null;$('#seat46'+i).innerHTML=avatar(map[i])})+'</div>').join('')+'</div><br>'+btn('应用站位',()=>{
 let busy=map.filter(Boolean);if(new Set(busy).size!==busy.length)return plusAlert('同一位从者不能重复上场');
 let d={};map.forEach((v,i)=>{if(v!==i+1)d[i+1]=v});change(()=>{if(Object.keys(d).length)p[k]=d;else delete p[k]})
 },'gold')+' '+btn('清除补位',()=>change(()=>delete p[k])))
}
function enemy(k,n){change(()=>{let list=p[k]||(p[k]=[]);let j=list.length-(inside(k)?1:0);if(list[j-1]?.[0]===13)list[j-1]=[13,n];else list.splice(j,0,[13,n])})}
function conditionTools(k){
 const a=p[k]||[],i=a.findIndex(x=>x?.[0]==='Start');
 if(i<0)return btn('条件释放技能',()=>condition(k));
 return btn('编辑条件',()=>condition(k,i))+(inside(k)?btn('完成条件段',()=>{inserting=null;render()},'on'):a.at(-1)?.[0]==='End'?btn('继续添加条件技能',()=>{inserting={p,k};render()}):'')
}
function actions(){
 let k=prefix()+'skill',np=prefix()+'np',lineup=orderAt(k);
 return turnBar()+`<section><div class="bar"><h2>技能顺序</h2><div class="row">${conditionTools(k)}${btn('重置 CD',()=>change(()=>{cdCuts[w]=clone(p[k]||[])}),'on')}${btn('清空操作',()=>change(()=>{inserting=null;p[k]=[];p[np]=[];p[prefix()+'condition']=null;delete p[prefix()+'replace'];delete cdCuts[w]}),'','title="清空本面技能、选敌、宝具和补位，保留高级参数"')}</div></div>${inside(k)?'<p class="sub">正在添加条件内技能</p>':''}${track(k)}<div class="command55"><div class="enemy47"><em>选敌</em>${slots.map(i=>btn(glyph43(9)+(i+1),()=>enemy(k,i+1),'enemy'+((p[k]||[]).filter(x=>x?.[0]===13).at(-1)?.[1]===i+1?' on':''),'title="敌方 '+(i+1)+'"')).join('')}</div><div class="row seals55">${btn('令咒 · 宝具解放',()=>seal(k,'令咒·宝具解放'))}${btn('令咒 · 灵基修复',()=>seal(k,'令咒·灵基修复'))}${btn('回合结束后退场 / 补位',replacement)}</div></div><div class="divider"></div>${palette(k)}<p data-note57>点「完成条件段」后可继续添加普通技能。拖动图标排序，点击指向性技能图标重选目标。重置 CD 只解除编辑器的锁定，不会改变游戏冷却。换人或退场后请按实际位置核对技能，名称按计划换人推算，条件未触发时可能不同。</p></section><section><h2>第 ${w} 面 · 宝具顺序</h2><div class="row np43">${front.map(i=>{
 const pos=lineup[i],rank=(p[np]||[]).indexOf(i+1)
 return btn(face43(pos)+'<span class="name">'+(i+1)+' 号 · '+esc(name(pos))+'</span>'+(rank>=0?'<b>'+(rank+1)+'</b>':''),()=>rank>=0?removeStep(np,rank):append(np,i+1),'np'+(rank>=0?' on':''),rank<0&&(!p[sk(pos)]||p[np]?.length>=3)?'disabled':'')
 }).join('')}</div></section>${advanced()}`
}
function copyTurn(){
 let before=prefix(),keys=Object.keys(p).filter(k=>k.startsWith(before));
 change(()=>{t=turns();p['round'+w+'_turns']=t+1;for(let key of keys)p[prefix()+key.slice(before.length)]=clone(p[key])})
}
function exportStrategy(k){
 if(!p[k]?.length)return plusAlert('请先添加方案');
 let data=p[k].map((strategy,i)=>({tag:'Plus-'+w+'-'+(t+1)+'-'+(i+1),strategy}));
 let url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
 let link=document.createElement('a');link.href=url;link.download='BBC-'+k+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
}
function condition(k,i=-1){
 if(i<0&&p[k]?.some(x=>x?.[0]==='Start'))return;
 let old=p[k]?.[i],v=clone(old||['Start',1,[],null]),test=v[3]?.[0]==='np'?v[3]:['np',...front.map(()=>[0,'≥',100]),'state',...front.map(()=>[0,'有','sleep'])];
 if(!test.includes('state'))test.push('state',...front.map(()=>[0,'有','sleep']));
 let key=prefix()+'condition',refs=clone(p[key]||[]),indices=refs.map((_,j)=>j);
 function draw(){
 let editor={refs,draw,add(){v[2][refs.length]=1;indices.push(-1);refs.push(blankRule());draw()},remove(j){
 if(p[k]?.some((x,z)=>z!==i&&x?.[0]==='Start'&&x[2]?.[indices[j]]))return plusAlert('其他条件技能正在使用这项判断');
 refs.splice(j,1);v[2].splice(j,1);indices.splice(j,1);draw()
 }};

 modal('条件释放技能 · 第 '+w+' 面',`<p data-note57>起点和终点自动配对。删除任一端会同时删除另一端，保留中间的技能。</p><div class="row">${sel([[1,'符合时施放'],[0,'符合时不施放']],v[1],x=>v[1]=+x)}</div><h3>选卡条件 · 任一符合</h3>${btn('全选',()=>all('#modal .grid input').forEach(e=>{if(!e.checked)e.click()}))} ${btn('反选',()=>all('#modal .grid input').forEach(e=>e.click()))}<div class="grid">${refs.map((_,j)=>check('条件策略 '+(j+1),!!v[2][j],x=>v[2][j]=+x)).join('')||'可只设置 NP 或状态，也可以在下方添加手牌判断。'}</div>${strategy(key,'手牌判断',editor)}<h3>NP 与状态 · 同时符合</h3>${front.map(j=>{let a=test[j+1],b=test[test.indexOf('state')+j+1];return `<div class="row">${check((j+1)+' 号 NP',a[0],x=>a[0]=+x)}${sel(['≥','≤'],a[1],x=>a[1]=x)}${num('%',a[2],0,300,x=>a[2]=x)}${check('睡眠',b[0],x=>b[0]=+x)}${sel(['有','无'],b[1],x=>b[1]=x)}</div>`}).join('')}<br>${btn('应用条件',()=>{v[2]=refs.map((_,j)=>+!!v[2][j]);if(!v[2].some(Boolean)&&!test.some(x=>Array.isArray(x)&&x[0]))return plusAlert('至少指定一个条件');if(refs.some(r=>[r.card1,r.card2,r.card3].some(c=>c?.type===1&&!c.cards?.length)))return plusAlert('请选择指令卡');v[3]=test;change(()=>{
 p[key]=refs.length?refs:null;
 for(let x of p[k]||[])if(x?.[0]==='Start')x[2]=indices.map(n=>+!!x[2]?.[n]);
 if(!p[k])p[k]=[];if(i<0){p[k].push(v,['End']);inserting={p,k}}else p[k][i]=v
 })},'gold')}`)
}
 draw()
}
const blankCard=()=>({type:2,cards:[],criticalStar:0,more_or_less:true});
const blankRule=()=>({card1:blankCard(),card2:blankCard(),card3:blankCard(),breakpoint:[false,false],colorFirst:true});
function strategy(k,title,editor){
 const cond=k.endsWith('_condition');
 const hint=cond?'只判断手牌能否匹配，不会出牌。勾选的判断满足任意一项即可，还须符合已选 NP 和状态条件。':'实际出牌时按优先级匹配，使用首个可执行的三张卡组合。';
 let list=editor?.refs||p[k]||[];const update=editor?(fn=>{fn();editor.draw()}):change;
 return `<section><div class="bar"><h2>${title} · ${list.length}</h2><div class="row">${k===prefix()+'strategy'?btn('纹章指令卡 · '+(p.specialKeys?.length||0),sigils,'entry52'):''}${btn(cond?'＋ 添加判断':'＋ 添加出卡顺序',()=>editor?editor.add():append(k,blankRule()))}${editor?'':btn('导出策略',()=>exportStrategy(k))}</div></div><p data-note57>${hint}</p>`+list.map((r,i)=>{
 if(!r?.card1||!r.card2||!r.card3)return btn('保留的特殊策略 · 查看',()=>raw(k));
 return `<section><div class="bar"><b>${cond?'条件策略':'优先级'} ${i+1}</b><div class="row">${i&&k.indexOf('_condition')<0?btn('提前',()=>update(()=>{list.splice(i,1);list.splice(i-1,0,r)})):''}${btn('删除',()=>{if(editor)return editor.remove(i);if(k.endsWith('_condition')&&p[prefix()+'skill']?.some(x=>x?.[0]==='Start'&&x[2]?.slice(i).some(Boolean)))return plusAlert('有条件技能引用该序号或后续序号，请先修改引用。');update(()=>{list.splice(i,1);if(!list.length)p[k]=null})},'warn')}</div></div><div class="trio">${front.map(j=>{
 let c=r['card'+(j+1)];
 return `<div><h3>第 ${j+1} 张</h3>${sel([[0,'宝具卡'],[1,'指令卡'],[2,'缺省']],c.type,x=>update(()=>{c.type=+x;c.cards=+x===0?[1]:[]}))} ${c.type===0?sel([[1,'1 号'],[2,'2 号'],[3,'3 号']],c.cards[0],x=>update(()=>c.cards=[+x])):c.type===1?`<p>${esc(c.cards.map(label100).join(' → ')||'请选择')}</p>${btn('选择指令卡',()=>cards(c,editor))}<div class="crit">${sel([[1,'至少 ≥'],[0,'至多 ≤']],+c.more_or_less,x=>update(()=>c.more_or_less=!!+x))}${num('暴击星',c.criticalStar,0,10,x=>update(()=>c.criticalStar=x))}</div>`:''}</div>`
 }).join('')}</div><div class="divider"></div><div class="row">${check('卡色优先',r.colorFirst,x=>update(()=>r.colorFirst=x))}${[0,1].map(j=>check((j+1)+'/'+(j+2)+'指令卡不同从者',r.breakpoint?.[j],x=>update(()=>{r.breakpoint=r.breakpoint||[false,false];r.breakpoint[j]=x}))).join('')}</div></section>`
 }).join('')+'</section>'
}
function markName100(file){return String(file).split(/[\\/]/).pop().split(']')[0].replace(/^\[/,'')}
function label100(code){
 const m=/^([123][ABQ])S(\d+)$/.exec(code)
 if(!m)return code
 const pair=p.specialKeys?.[+m[2]]
 return m[1]+' · '+(pair?.[1]===m[1]?markName100(pair[0]):'纹章失效')
}
function visit100(d,fn){
 for(const [k,v] of Object.entries(d))if(/(_strategy|_condition|extraStrategy)$/.test(k)&&Array.isArray(v))
 for(const r of v)for(const i of [1,2,3]){
  const a=r?.['card'+i]?.cards
  if(Array.isArray(a))a.forEach((x,j)=>{const m=/^([123][ABQ])S(\d+)$/.exec(x);if(m)fn(a,j,m[1],+m[2])})
 }
}
function migrate100(d){
 const keys=d.specialKeys||[]
 visit100(d,(a,j,base,i)=>{
  if(keys[i]?.[1]!==base&&i>0&&keys[i-1]?.[1]===base)a[j]=base+'S'+(i-1)
 })
}
function updateMarks100(keys){
 const before=p.specialKeys||[]
 let missing=false
 visit100(p,(a,j,base,i)=>{if(!keys[i]||keys[i][0]!==before[i]?.[0])missing=true})
 if(missing)return plusAlert('该纹章仍被出卡或技能条件引用，请先在候选中移除，再删除模板。')
 change(()=>{visit100(p,(a,j,base,i)=>a[j]=keys[i][1]+'S'+i);p.specialKeys=keys})
}
function cards(c,editor){
 let draft=clone(c.cards)
 function toggle100(code){draft=draft.includes(code)?draft.filter(x=>x!==code):draft.concat(code);draw()}
 function key100(base){
  const marks=(p.specialKeys||[]).flatMap(([file,key],i)=>key===base?[[base+'S'+i,markName100(file)]]:[])
  const selected=draft.includes(base)||marks.some(([id])=>draft.includes(id))
  function choose(){
   if(!marks.length)return toggle100(base)
   const prev=$('#markMenu100');if(prev)prev.remove()
   const anchor=$('[data-base100="'+base+'"]'),r=anchor.getBoundingClientRect()
   const box=document.createElement('div');box.id='markMenu100';box.setAttribute('popover','auto')
   box.innerHTML=[[base,'普通 '+base+'（不限纹章）'],...marks.map(([id,n])=>[id,base+' · '+n])].map(([id,n])=>btn((draft.includes(id)?'✓　':'')+esc(n),()=>{box.remove();toggle100(id)},draft.includes(id)?'on':'','data-pick100="'+id+'"')).join('')
   $('#modal').append(box);box.showPopover()
   const size=box.getBoundingClientRect()
   box.style.left=Math.max(8,Math.min(r.left,innerWidth-size.width-10))+'px'
   box.style.top=(r.bottom+size.height+8<innerHeight?r.bottom+4:Math.max(6,r.top-size.height-4))+'px'
  }
  return btn(base[0]+' 号 · '+base[1]+(marks.length?'<i class="diamond100" aria-hidden="true"></i>':''),choose,'card100'+(selected?' on':''),'data-base100="'+base+'" title="'+(marks.length?'已绑定 '+marks.length+' 个纹章，点击选择':base)+'"')
 }
 function draw(){modal('指令卡候选',`<p data-note57>按点击顺序添加，再次点击移除。金色菱形表示该卡绑定了纹章。普通卡匹配任意同位置同色卡，选择具体纹章才要求识别图案。</p><h3>${esc(draft.map(label100).join(' → ')||'请选择')}</h3>`+front.map(i=>'<div class="row">'+['B','A','Q'].map(v=>key100((i+1)+v)).join('')+'</div>').join('')+'<br>'+(editor?btn('返回条件',editor.draw):'')+btn('应用',()=>editor?(c.cards=draft,editor.draw()):change(()=>c.cards=draft),'gold'))}
 draw()
}
let adv46=true
function advanced(){
 let k=extra()+'Skill';
 return '<details class="adv46" '+(adv46?'open':'')+'><summary>高级参数 · 第 '+w+' 面</summary>'+strategy(prefix()+'strategy','出卡策略 · 实际出牌')+`<details class="fallback"><summary>额外回合 · 技能与选卡（可选）</summary><p data-note57>超出计划回合时供 BBC 参考。常规三面三回合可留空。</p><section><h2>额外回合技能</h2>${track(k)}${palette(k)}</section>`+strategy(extra()+'Strategy','额外回合选卡')+'</details></details>'
}

function raw(k){
 modal('兼容字段 · '+k,`<p data-note57>保留原版扩展参数。修改前请确认格式。</p><textarea id="raw">${esc(JSON.stringify(p[k]??[],null,2))}</textarea>`+btn('应用到草稿',()=>{try{put(k,JSON.parse($('#raw').value))}catch(e){pluginFault('插件操作失败',e)}},'gold'))
}
function name55(){return groups[active]?.title||front.map(j=>p[sk(j)]).find(Boolean)||'未命名队伍'}
function parseNotes114(markdown){
 const versions=[]
 let entry,section
 for(const line of markdown.split(/\r?\n/)){
  const version=/^## (\d+\.\d+\.\d+)（(\d{4}-\d{2}-\d{2})）\s*$/.exec(line)
  if(line.startsWith('## ')){
   entry=null;section=null
   if(version){
    entry={version:version[1],date:version[2],sections:[]}
    versions.push(entry)
   }
  }else if(entry&&line.startsWith('### ')){
   section={title:line.slice(4),items:[]}
   entry.sections.push(section)
  }else if(section&&line.startsWith('- '))section.items.push(line.slice(2))
 }
 return versions.filter(v=>v.sections.some(s=>s.items.length))
}
async function history114(installed=false){
 modal(installed===true?'当前版本更新内容':'版本更新内容','<div id="history114" aria-live="polite">正在读取版本记录…</div>')
 const host=$('#history114'),dialog=$('dialog')
 function dispose(){
  host.onclick=null
  host.replaceChildren()
 }
 dialog.addEventListener('close',dispose,{once:true})
 const active=()=>host.isConnected&&dialog.open
 try{
  const r=await fetch('bbcp-update',{method:'POST',body:'history',cache:'no-store'})
  const data=await r.json()
  if(!active())return
  if(!r.ok||data.error)throw Error(data.error||'日志暂不可用')
  const versions=parseNotes114(data.notes)
  if(!versions.length)throw Error('没有可显示的记录')
  host.innerHTML='<div class="list114" aria-label="版本列表">'+versions.map((v,i)=>'<button data-ver="'+i+'">'+esc(v.version)+'</button>').join('')+'</div><article></article>'
  function select(index){
   const v=versions[index],article=host.querySelector('article')
   host.querySelectorAll('[data-ver]').forEach((el,i)=>el.setAttribute('aria-pressed',String(i===index)))
   article.innerHTML='<h2>'+(index?'版本':'最新版本')+' v'+esc(v.version)+'</h2><div class="date114">发布日期 '+esc(v.date)+'　·　当前版本 v'+esc(data.current)+'</div>'+v.sections.map(s=>'<section><h3>'+esc(s.title)+'</h3><ul>'+s.items.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul></section>').join('')
   article.scrollTop=0
  }
  host.onclick=e=>{const b=e.target.closest('[data-ver]');if(b)select(+b.dataset.ver)}
  const current=versions.findIndex(v=>v.version===data.current)
  if(installed===true&&current<0)throw Error('日志尚未同步')
  select(installed===true?current:0)
  if(current>=0)try{localStorage.setItem('bbcp.notes.seen',data.current)}catch{}
 }catch(e){
  if(!active())return
  host.innerHTML='<p>暂时无法读取更新记录，请检查网络后重试。</p><button>重试</button>'
  host.querySelector('button').onclick=()=>history114(installed)
 }
}
async function request115(op){
 const r=await (await fetch('bbcp-update',{method:'POST',body:op,cache:'no-store'})).json()
 if(!r.current&&!r.ok)throw Error(r.error||'更新服务不可用')
 return r
}
let offered115=''
function offer115(r,preview=false){
 const v=preview?r.current:r.latest
 if(!preview)offered115=v
 modal(preview?'更新提示预览':'发现 BBCP 新版本','<section><h2>BBChannelPlus v'+esc(v)+'</h2><p>'+(preview?'仅演示确认流程，不会下载或安装。':'当前版本 v'+esc(r.current)+'。要下载此更新吗？校验通过后，由你选择何时重启。')+'</p></section><div class="row"><button id="later115">稍后再说</button><button class="gold" id="yes115">下载更新</button></div>')
 $('#later115').onclick=closeModal
 $('#yes115').onclick=()=>preview?history114(true):updates113('install:'+v)
}
async function updates113(op='status'){
 const busy=op.startsWith('install:')
 modal('检查 BBCP 更新','<p id="waiting113">'+(busy?'正在下载并校验更新包…':'正在读取 BBCP 发布信息…')+'</p>')
 const host=$('#waiting113')
 try{
  let r=await request115(op)
  if(!host.isConnected||!$('dialog').open)return
  if(r.downloading){
   host.innerHTML='<span id="downloadText"></span><progress id="downloadBar" aria-label="下载进度"></progress>'
   const bar=$('#downloadBar'),label=$('#downloadText')
   while(r.downloading){
    if(r.total>0){
     bar.max=r.total;bar.value=r.received
     label.textContent=r.received===r.total?'下载完成，正在校验…':'正在下载 '+Math.floor(100*r.received/r.total)+'% · '+Math.ceil(r.received/1024)+' / '+Math.ceil(r.total/1024)+' KB'
    }else label.textContent='正在连接下载服务器…'
    await new Promise(resolve=>setTimeout(resolve,250))
    if(!host.isConnected||!$('dialog').open)return
    r=await request115('status')
    if(!host.isConnected||!$('dialog').open)return
   }
  }
  if(!host.isConnected||!$('dialog').open)return
  if(!r.error&&!r.checking&&!r.pending&&r.available&&['check','on'].includes(op))return offer115(r)
  const status=r.checking?'正在检查…':r.pending?'v'+r.latest+' 下载完成，校验通过。点击重启并更新后安装。':r.error?r.error:r.available?'发现新版 '+r.latest:r.latest?'当前已是最新版本':'尚未检查'
  modal('检查 BBCP 更新','<section><div class="bar"><b>BBChannelPlus · '+(r.channel==='stable'?'正式版':'隔离版')+' '+esc(r.current)+'</b></div><p id="status115">'+esc(status)+'</p><p data-note57>启动时及每 15 分钟检查 GitHub 正式发布。确认后才下载，只更新 BBCP。</p><label class="row"><input type="checkbox" id="auto113" '+(r.enabled?'checked':'')+'>自动检查更新</label></section><div class="row">'+(r.pending?'<button id="later115">稍后再说</button><button id="restart115" class="gold">重启并更新</button>':'<button id="preview115">预览更新提示</button><button id="check115" class="gold">检查更新</button>')+'</div>')
  if(r.pending)$('#status115').insertAdjacentHTML('afterend','<progress id="downloadBar" value="100" max="100" aria-label="下载完成"></progress>')
  const toggle=$('#auto113')
  toggle.onchange=e=>updates113(e.target.checked?'on':'off')
  if(r.pending){
   $('#later115').onclick=closeModal
   $('#restart115').onclick=async()=>{try{await request115('restart')}catch(e){if($('#status115'))$('#status115').textContent=e.message}}
  }else{
   $('#check115').onclick=()=>updates113('check')
   $('#preview115').onclick=()=>offer115(r,true)
  }
  if(r.checking)setTimeout(()=>{if(toggle.isConnected&&$('dialog').open)updates113()},1200)
 }catch(e){if(host.isConnected&&$('dialog').open)host.textContent=e.message}
}
function idle115(){
 return !window.plusClosing&&!weekBusy&&!live?.running&&!live?.stopping&&!live?.prompt&&!$('dialog').open&&!$('#notice').open
}
function whenIdle115(show){
 if(idle115())show()
 else setTimeout(()=>whenIdle115(show),1500)
}
async function poll115(){
 try{
  const r=await request115('poll')
  if(r.enabled&&r.available&&!r.pending&&!r.error&&!r.checking&&offered115!==r.latest){
   whenIdle115(async()=>{
    try{
     const now=await request115('status')
     if(idle115()&&now.enabled&&now.available&&!now.checking&&!now.error&&!now.pending&&offered115!==now.latest)offer115(now)
    }catch{}
   })
  }
 }catch{}
}
async function startup115(){
 try{
  const r=await request115('status')
  if(localStorage.getItem('bbcp.notes.seen')!==r.current)whenIdle115(()=>history114(true))
 }catch{}
 setTimeout(poll115,2000)
 setInterval(poll115,15*60*1000)
}
const quota113={
 reportHigh:['异常日志上限',50,1,10240],reportLow:['异常清理后',30,0,10240],
 high:['录像上限',1024,10,102400],low:['录像清理后',700,0,102400],
 files:['最大录像文件个数',3,1,1000,'个'],minutes:['单场录制上限',10,1,180,'分钟'],movie:['单次录像大小上限',600,1,102400],
 ops:['操作记录上限',50,1,10240],opsLow:['操作记录清理后',30,0,10240]}
async function storage113(action,extra={}){
 const r=await (await fetch('cache-config',{method:'POST',body:JSON.stringify({action,...extra})})).json()
 if(r.error)throw Error(r.error)
 return r
}
async function cacheSettings(){
 draw113({cfg:{},path:'正在读取…'},'',true)
 const page=$('#usage113')
 try{
  const state=await storage113('config')
  if(!page.isConnected||!$('dialog').open)return
  draw113(state)
 }catch(e){if(page.isConnected&&$('dialog').open)modal('缓存','<p>'+esc(e.message)+'</p>')}
}
function usage113({cfg,sizes,required=[]}){
 const names=['必要资源','异常日志','游戏录像','操作记录'],days=['dayLog','dayVideo','dayOps']
 const colors=['#70abfa','#ffa567','#54d7aa','#b098ff']
 const fmt=n=>n>=1048576?(n/1048576).toLocaleString('zh-CN',{maximumFractionDigits:2})+' MB':n>=1024?Math.ceil(n/1024)+' KB':n+' B'
 const limits=[sizes?.[0]??0,cfg.reportHigh*1048576,cfg.high*1048576,cfg.ops*1048576]
 const sum=a=>a.reduce((x,y)=>x+y,0),total=sum(limits),used=sum(sizes||[])
 let html='<div class="bar"><b>'+(sizes?'已使用 '+fmt(used):'正在统计本地存储…')+'</b><span>总额度 '+(sizes?fmt(total):'—')+'</span>'+tip57('必要资源保留在原位置。总额度为必要资源实际大小与三类上限之和。')+'</div>'
 html+='<div class="track113">'+(sizes?'<div class="fill113">'+sizes.map((v,i)=>'<i style="background:'+colors[i]+';width:'+100*v/Math.max(total,used,1)+'%"></i>').join('')+'</div>':'')+'</div>'
 html+=names.map((n,i)=>'<div style="display:flex;justify-content:space-between;margin:6px 0"><span style="color:'+colors[i]+'">● '+n+'</span><span>'+(sizes?fmt(sizes[i]):'—')+(i?(limits[i]?' / '+fmt(limits[i]):'')+(sizes&&sizes[i]>limits[i]?' · 超额':''):' · 不可清理')+'</span></div>').join('')
 if(required.length)html+='<details class="paths113"><summary>查看必要资源位置与占用</summary>'+required.map(([name,path,bytes])=>'<div><b>'+esc(name)+'</b> · '+fmt(bytes)+'<br><small>'+esc(path)+'</small></div>').join('')+'</details>'
 return html
}
function draw113(state,note='',loading=false){
 const {cfg,path}=state
 const names=['必要资源','异常日志','游戏录像','操作记录'],days=['dayLog','dayVideo','dayOps']
 const colors=['#70abfa','#ffa567','#54d7aa','#b098ff']
 const warn=t=>{const el=$('#warn113');if(el){el.textContent=t;el.scrollIntoView({block:'nearest'})}}
 async function run(action,extra={},msg=''){
  if(msg)return modal('确认操作','<p>'+esc(msg)+'</p><div class="row">'+btn('取消',()=>draw113(state))+btn('确认',()=>run(action,extra),'gold')+'</div>')
  try{
   if(action==='open'){await storage113(action);return}
   modal('缓存','<p>正在处理，请稍候…</p>')
   const r=await storage113(action,extra)
   if($('#modal').textContent.includes('正在处理，请稍候'))draw113(r.cancel?state:r,r.cancel?'':action==='save'?'设置已保存':r.pending?'已安排迁移，下次启动生效':'操作完成')
  }catch(e){draw113(state,e.message)}
 }
 function save(){
  const data={}
  for(const [k,[label,v,min,max]] of Object.entries(quota113)){
   const raw=$('#q113'+k).value
   if(!/^\d+$/.test(raw)||+raw<min||+raw>max)return warn(label+' 请输入 '+min+' 至 '+max+' 的整数')
   data[k]=+raw
  }
  for(const [l,h] of [['low','high'],['movie','high'],['reportLow','reportHigh'],['opsLow','ops']])
   if(data[l]>data[h])return warn(quota113[l][0]+'不能超过'+quota113[h][0])
  days.forEach(k=>data[k]=$('#q113'+k).checked)
  return run('save',{cfg:data})
 }
 const field=k=>{
  const [title,v,min,max,unit='MB']=quota113[k]
  return '<label class="field">'+title+'（'+unit+'）<input type="number" id="q113'+k+'" min="'+min+'" max="'+max+'" step="1" value="'+(cfg[k]??'')+'"></label>'
 }
 const group=(i,keys,desc)=>'<section><div class="bar"><b style="color:'+colors[i]+'">'+names[i]+'</b>'+btn('清空',()=>run('clear',{kind:i-1},'清空全部'+names[i]+'？此操作无法撤销。'))+'</div><div class="grid">'+keys.map(field).join('')+'</div><p data-note57>'+desc+'</p></section>'
 let html='<div style="max-height:69vh;overflow:auto;padding:0 12px 0 2px"><section><div id="usage113">'+usage113(state)+'</div>'
 html+='</section>'
 html+='<section><div class="bar"><b>本地资源位置</b>'+tip57('LocalData 中的 WebView、草稿、设置和连接数据受保护。更改路径将在下次启动时生效。')+'</div><p style="overflow-wrap:anywhere">'+esc(path)+'</p>'+(state.pending?'<p style="overflow-wrap:anywhere">下次启动迁移至 '+esc(state.pending)+'</p>':'')+'<div class="row">'+btn('打开本地缓存文件夹',()=>run('open'))+btn('更改位置',()=>run('move',{},'下次启动时迁移缓存与受保护的本地数据。请先退出其他 BBC 实例，校验成功后移除原副本。'))+btn('恢复默认位置',()=>run('reset',{},'下次启动时将缓存和本地数据移回插件目录下的 Cache？'))+'</div></section>'
 html+=group(1,['reportHigh','reportLow'],'包括异常日志和对应截图。')+group(2,['high','low','files','minutes','movie'],'每场一个文件，超出个数先删最早的。达到时长或大小上限后停录，下一场恢复。')+group(3,['ops','opsLow'],'包括操作时间轴、导航和结算耗时记录。清空后保留录像。')
 html+='<section><div class="bar"><b>每日清理昨天及更早的内容</b></div><div class="row">'+days.map((k,i)=>'<label><input id="q113'+k+'" type="checkbox" '+(cfg[k]?'checked':'')+'>'+names[i+1]+'</label>').join('')+'</div><p data-note57>每场结束检查容量，超限后清至目标。目标为 0 时清空该类可清理文件。</p></section></div>'
 modal('缓存',html+'<p id="warn113" style="color:#f5ad70">'+esc(note)+'</p><div class="row">'+btn('恢复默认设置',()=>{for(const [k,v] of Object.entries(quota113))$('#q113'+k).value=v[1];days.forEach(k=>$('#q113'+k).checked=false)})+btn('清空全部缓存',()=>run('clear',{kind:3},'删除全部异常日志、录像和操作记录？必要资源和用户数据会保留。'))+btn('保存设置',save,'gold')+'</div>')
 if(loading){
  $('#modal').querySelectorAll('button:not(.closeX),input').forEach(el=>el.disabled=true)
 }else if(!state.sizes){
  const target=$('#usage113')
  requestAnimationFrame(()=>requestAnimationFrame(async()=>{
   if(!target.isConnected||!$('dialog').open)return
   try{
    const result=await storage113('read')
    if(!target.isConnected||!$('dialog').open)return
    Object.assign(state,result)
    target.innerHTML=usage113(state)
   }catch(e){if(target.isConnected)target.textContent='统计失败 · '+e.message}
  }))
 }

}
function settings(){
 const toggles={firstBattleSet:'首次调速',randomTouch:'随机点击',clearAP:'清空体力',allowOtherApple:'允许其他苹果',gameCrushRestart:'闪退重启',allNotSkip:'ALL 页不切职阶',addFriend:'添加好友',noChain:'避免连携',noSpeedupSkill:'不加速技能',stuckRestart:'卡死重启'};
 const nums={randomTime:'随机时间',intervalBF:'操作前间隔',intervalAF:'操作后间隔',scrollLimit:'滑动限制',checkStuckInterval:'卡死检查间隔',intervalAFswipeAssist:'助战滑动后间隔',intervalBFchooseCard:'选卡前间隔'};
 return `<div class="settings45"><section class="tagPref"><h2>助战识别标签 <span id="team55">${esc(name55())}</span></h2><div class="row">${btn('标签 · '+esc(asList(p.assistTags).map(short55).join('、')||'未选择'),()=>file55('list'))}${btn('制作标签',()=>send13('制作标签'))}${btn('添加标签',()=>file55(true))}</div></section><section class="prefs"><div class="bar"><h2>助战要求 · 全队共用</h2>${btn("恢复助战默认值",()=>change(()=>Object.assign(p,defaults())))}</div><h3>主动技能</h3><div class="lvl46">${range(Math.max(9,p.skillsLevel?.length||0)).map(i=>(i===3?'</div><h3>被动技能</h3><div class="lvl46">':'')+num((i<3?'主动 '+(i+1):'被动 '+(i-2)),p.skillsLevel?.[i]??0,0,10,x=>change(()=>{let a=p.skillsLevel||(p.skillsLevel=[]);while(a.length<=i)a.push(0);a[i]=x}))).join('')}</div><h3>助战筛选</h3><div class="grid">${toggle('onlyFriendAssist','仅好友助战')}${toggle('fullEquip','满破礼装')}${toggle('noGrandRefresh','无冠位时提前刷新')}${num('宝具等级 ≥',p.NPlevel,0,5,x=>put('NPlevel',x))}${num('从者等级 ≥',p.servantLevel,0,120,x=>put('servantLevel',x))}</div><div class="row refresh56">${num('每',Number(p.afterTimesRefresh)||0,0,99999,v=>put('afterTimesRefresh',v?String(v):''))} 场战斗后强制刷新助战列表 ${tip57(hints57['每'])}</div></section><section><h2>战斗与异常处理</h2><div class="grid">${Object.entries(toggles).map(([k,n])=>toggle(k,n)).join('')}</div></section><section><h2>操作节奏</h2><div class="grid">${Object.entries(nums).filter(([k])=>typeof p[k]==='number').map(([k,n])=>num(n,p[k],0,99999,x=>put(k,x),.01)).join('')}</div></section>${extra55()}<details><summary>原版参数兼容区 · ${Object.keys(p).length} 个字段</summary><p data-note57>未单独提供控件的参数可在这里查看和修改，保存时保留未知字段。</p><div class="grid">${Object.keys(p).map(k=>btn(esc(k),()=>raw(k))).join('')}</div></details></div>`
}
function issues(d){
 let errors=[];
 visit100(d,(a,j,base,i)=>{if(d.specialKeys?.[i]?.[1]!==base)errors.push('纹章失效，请重新选择 '+base+' 的纹章')})
 if(!grand30(d)&&ordinary30(d).length>3)errors.push('普通助战最多选择 3 个礼装，请取消多余项');else if(Array.isArray(d.assistEquip))d.assistEquip.forEach((v,i)=>{if(Array.isArray(v)&&v.length>4)errors.push('槽位 '+(i+1)+' 最多选择 4 个礼装')})
 for(let i of front)if(!d[sk(i)])errors.push('请补全前排 '+(i+1)+' 号位');
 for(let i of slots)if(d[sk(i)]&&!D.servants[d.server]?.[d[sk(i)]])errors.push((i+1)+' 号位不在所选服务器资料内');
 for(let [k,v] of Object.entries(d)){
 if(k.endsWith('_skill')||k.endsWith('extraSkill')){
 for(let x of v||[])if(Array.isArray(x)&&Number.isInteger(x[0])&&x.length===3&&x[2]>3&&!d[sk(x[2]-1)])errors.push('换人目标 '+x[2]+' 号为空');
 let depth=0;for(let x of v||[]){if(x?.[0]==='Start')depth++;if(x?.[0]==='End')depth--;if(depth<0||depth>1)break}
 if(depth)errors.push(k+' 条件起止不匹配')
 }
 if(k.endsWith('_strategy')||k.endsWith('_condition')||k.endsWith('extraStrategy'))for(let r of v||[])for(let j of [1,2,3]){let c=r['card'+j];if(c?.type===1&&!c.cards?.length)errors.push(k+' 指令卡未选择')}
 }
 return errors
}
function output(){
 let d=clone(p),used=new Set(front);
 if(!grand30(d)){let a=ordinary30(d);while(a.length<3)a.push(null);d.assistEquip=a}
 for(let [k,list] of Object.entries(d))if(k.endsWith('_skill')||k.endsWith('extraSkill'))for(let x of list||[])if(Array.isArray(x)&&typeof x[0]==='number'&&x.length===3&&x[2]>=4&&x[2]<=6)used.add(x[2]-1);
 if(!dirty)return d;
 for(let [k,a] of Object.entries(d))if(k.endsWith('_skill')&&Array.isArray(a)){
   let refs=d[k.slice(0,-5)+'condition'];
   if(Array.isArray(refs))for(let x of a)if(x?.[0]==='Start')x[2]=refs.map((_,i)=>+!!x[2]?.[i])
 }
 if(slots.some(i=>p[sk(i)]!==D.plans[source]?.[sk(i)])||Object.keys(p).some(k=>k.endsWith('_skill')&&JSON.stringify(p[k])!==JSON.stringify(D.plans[source]?.[k])))d.usedServant=[...new Set([...(d.usedServant||[]).filter(i=>d[sk(i)]),...used])];
 return d
}
function save(){
 let d,err;
 try{d=output();err=issues(d)}catch(e){plusAlert('请检查兼容字段结构：'+e.message);return}
 if(err.length)return modal('请先修正',err.map(x=>'<p>'+esc(x)+'</p>').join(''));
 let warnings=[];
 for(let i=1;i<=3;i++)for(let j=0;j<d['round'+i+'_turns'];j++){let k='round'+i+'_turn'+j+'_';if(!d[k+'np']?.length&&!d[k+'strategy']?.length)warnings.push(i+' 面第 '+(j+1)+' 回合未设宝具或选卡策略，BBC 可能跳过。')}
 modal('导出到本地',`<p data-note57>保存到 settings 文件夹，原文件保持不变。请在 BBC 载入新方案并复核。</p><p class="warn">${warnings.join('<br>')}</p><div class="row">Plus-<input id="filename" class="grow" maxlength="80" value="编队-${Date.now().toString().slice(-7)}">.json ${btn('确认导出',async()=>{
 let n=$('#filename').value.trim();
 try{let res=await fetch('save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:n,plan:d})}),v=await res.json();if(!res.ok)throw Error(v.error||'保存失败');let key=v.file.slice(0,-5);D.plans[key]=d;source=key;dirty=false;closeModal();render();$('#state').textContent='已保存到 settings'}catch(e){pluginFault('插件操作失败',e)}
 },'gold')}</div>`)
}
const ui101={v:['A','B','C'].find(v=>v===localStorage.getItem('plus.layout101'))||'B',sub:-1,cat:0,rows:2,fold:false,portraits:JSON.parse(localStorage.getItem('plus.art101')||'{}'),pins:JSON.parse(localStorage.getItem('plus.pins101')||'[6,7,0,8]'),editing:false}
const items101=[
 ['设备连接','模拟器与 ADB','M4 4h16v12H4z M9 20h6 M12 16v4'],
 ['文件管理','打开与保存队伍配置','M2 6h8l2 2h10l-2 12H3z M3 6V4h6l2 2'],
 ['常用工具','素材查询、记事本与活动工具','M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M17 14v6 M14 17h6'],
 ['系统操作','定时关机与清除 ADB','M12 2v10 M6 5a9 9 0 1 0 12 0'],
 ['更新','BBC 补丁与 BBCP 更新','M12 3v12 M7 10l5 5 5-5 M4 16v4h16v-4'],
 ['偏好','快捷键与提示音','M3 6h6 M13 6h8 M3 12h12 M19 12h2 M3 18h3 M10 18h11 M9 4h4v4H9z M15 10h4v4h-4z M6 16h4v4H6z'],
 ['羁绊计算','根据队伍与礼装推荐组合','M12 20 3 11C-1 4 8 0 12 7 16 0 25 4 21 11Z M6 12h4l2-3 2 5 2-2h2'],
 ['自动周常','任务进度与关卡规划','M4 5h16v16H4z M8 2v5 M16 2v5 M4 10h16 M8 15l3 3 5-5'],
 ['识别','助战礼装、指令纹章与掉落','M3 9V4h5 M16 4h5v5 M21 15v5h-5 M8 20H3v-5 M3 12h18 M9 9h6v6H9z']
]
items101.push(['缓存','存储用量、自动清理与迁移','M4 5h16v14H4z M4 13h16 M7 16h2 M12 16h2'])
ui101.pins=[...new Set(ui101.pins.map(i=>i===10?4:i))]
const icon101=i=>'<svg class="symbol101" viewBox="0 0 24 24"><path d="'+items101[i][2]+'"/></svg>'
const sets101=[[0,1,3,4,5,9],[6,7,8,2]]
function enter101(i){if(i===9)return cacheSettings();ui101.cat=sets101[1].includes(i)?1:0;ui101.sub=i;if(i<6)toolIndex=i;tab=i===6?5:4;render();$('main').scrollTop=0}
function home101(){ui101.sub=-1;navigate(4)}
function portal101(){
 const u=ui101
 function group(k){
 const title=k?'其他功能':'系统功能'
 return '<section class="category101 k'+k+'"><h2>'+title+'</h2><div class="tiles101">'+sets101[k].map(i=>btn(icon101(i)+'<span><b>'+items101[i][0]+'</b><small>'+items101[i][1]+'</small></span>'+'<i>›</i>',()=>enter101(i),'cell101')).join('')+'</div></section>'
 }
 const modes='<div class="switch101">'+['A','B','C'].map((v,i)=>btn(['双栏','分类','紧凑'][i],()=>{u.v=v;localStorage.setItem('plus.layout101',v);render()},v===u.v?'on':'')).join('')+'</div>'
 const heading=u.v==='B'?'<div class="row">'+['系统功能','其他功能'].map((v,i)=>btn(v,()=>{u.cat=i;render()},u.cat===i?'on':'')).join('')+'</div>':'<h1>功能</h1>'
 return '<div class="portal101"><div class="bar headline101">'+heading+modes+'</div><div class="shelf101">'+(u.v==='B'?group(u.cat):group(0)+group(1))+'</div></div>'
}
function panel101(){
 const i=ui101.sub
 if(i<0)return portal101()
 const back=btn('‹ 返回上级',home101,'back101')
 if(i===6){
  const page=bondPage()
  return page.includes('<h2>')?page.replace('<h2>','<h2>'+back):page.replace('<section>','<section>'+back)
 }
 if(i===8)return recognition101(back)
 if(i===7)return weeklyPage(back)
 const orig=toolPage()
 return orig.slice(orig.indexOf('<section>'),i===0?undefined:orig.indexOf('</section>')+10).replace('<h2>'+tools13[i][0],'<h2>'+back+items101[i][0])
}
function side101(){
 $('#fly102')?.remove();
 const u=ui101
 document.body.dataset.variant=u.v
 $('nav').innerHTML=[0,2,3,4].map(i=>btn(glyph43(i?i-1:0)+tabs[i],()=>i===4?home101():navigate(i),i===tab&&i!==4||i===4&&tab===4&&u.sub===-1?'on':'')).join('')
 const quick=$('#quick101')
 function drawPins(scroll=0){
  quick.innerHTML='<div class="pinList101">'+u.pins.map(i=>'<div class="pin101"><button class="'+(tab>=4&&u.sub===i?'on':'')+'" data-pin="'+i+'">'+icon101(i)+items101[i][0]+'</button>'+(u.editing?'<button class="minus101" aria-label="移除快捷入口 '+items101[i][0]+'" data-remove="'+i+'">−</button>':'')+'</div>').join('')+'</div><div class="actions101"><button class="add101">＋ 快捷功能</button><button class="manage101">'+(u.editing?'完成':'管理')+'</button></div>'
  resize()
  $('.pinList101').scrollTop=scroll
 }
 function changePin(i,add){
  const offset=$('.pinList101').scrollTop
  if(add){if(u.pins.includes(i))return;u.pins.push(i);u.rows=Math.max(1,u.rows)}
  else u.pins=u.pins.filter(x=>x!==i)
  localStorage.setItem('plus.pins101',JSON.stringify(u.pins))
  drawPins(add?9999:offset)
 }
 quick.onclick=e=>{
  const b=e.target.closest?.('button')
  if(!b)return
  if(b.dataset.remove!=null)return changePin(+b.dataset.remove,false)
  if(b.dataset.pin!=null)return enter101(+b.dataset.pin)
  if(b.classList.contains('manage101')){u.editing=!u.editing;u.rows=Math.max(1,u.rows);drawPins($('.pinList101').scrollTop);return}
  pick102(b,changePin)
 }
 const sep=$('#sep101'),summary=$('#summary')
 const row=summary.firstElementChild,old=row.querySelector('b')
 old.outerHTML='<button class="fold101" aria-expanded="'+!u.fold+'"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 6l5 5 5-5"/></svg> 配队 <small>'+groups.filter(Boolean).length+' / 6</small></button>'
 function resize(){
  $('aside').classList.toggle('folded101',u.fold)
  $('.pinList101').style.height=Math.min(u.rows,u.pins.length)*39+'px'
  sep.setAttribute('aria-valuenow',u.rows)
  row.querySelector('.fold101').setAttribute('aria-expanded',!u.fold)
 }
 row.querySelector('.fold101').onclick=()=>{u.fold=!u.fold;resize()}
 sep.onpointerdown=e=>{sep.setPointerCapture(e.pointerId);const start=e.clientY,prev=u.rows;sep.onpointermove=ev=>{if(!sep.hasPointerCapture(ev.pointerId))return;u.rows=Math.max(0,Math.min(4,u.pins.length,prev+Math.round((ev.clientY-start)/39)));resize()}}
 sep.onlostpointercapture=()=>sep.onpointermove=null
 sep.onkeydown=e=>{if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();u.rows=Math.min(4,u.pins.length,Math.max(0,u.rows+(e.key==='ArrowUp'?-1:1)));resize()}}
 drawPins()
}
function art101(){
 for(const el of all('.slot[data-slot]')){
  const i=Number(el.dataset.slot),sv=db()[name(i)],list=sv?.art101
  if(!list?.length)continue
  const key=[active,i,p.server,name(i),i===p.assistIdx].join('/'),img=el.querySelector('.portrait img:not(.fp)')
  if(!img)continue
  let pos=ui101.portraits[key]??Math.max(0,list.indexOf(sv.pic))
  img.src=list[pos]
  if(list.length<2)continue
  const shell=document.createElement('div');shell.className='art101'
  const portrait=el.querySelector('.portrait');portrait.before(shell);shell.append(portrait)
  for(const dir of [-1,1]){
   let b=document.createElement('button');b.type='button';b.textContent=dir<0?'‹':'›';b.title=dir<0?'上一张头像':'下一张头像'
   b.className=dir<0?'prev101':'next101'
   b.onpointerdown=e=>e.stopPropagation()
   b.onclick=()=>{pos=(pos+dir+list.length)%list.length;ui101.portraits[key]=pos;localStorage.setItem('plus.art101',JSON.stringify(ui101.portraits));img.src=list[pos]}
   shell.append(b)
  }
 }
}
function mount101(){
 $('nav').insertAdjacentHTML('afterend','<div id="quick101"></div><div id="sep101" tabindex="0" role="separator" aria-label="调整快捷功能区域" aria-valuemin="0" aria-valuemax="4" aria-orientation="horizontal"></div>')

}
function manage101Templates(back,pending=[]){
 const leaf=f=>f.split(/[\\/]/).pop(), same=(a,b)=>a.toLowerCase()===b.toLowerCase()
 let busy=false
 async function edit(action,file,name='',data=''){
  if(busy)return
  busy=true
  try{
   const refs=[p,...groups.filter(Boolean).map(g=>g.p)].flatMap(plan=>plan?.specialKeys||[]).concat(pending).filter(k=>same(k[0],file))
   if(action==='remove'){
    if(refs.length)return plusAlert('配队仍绑定该纹章，请先移除绑定并应用。')
    if(!await plusConfirm('删除本地纹章「'+leaf(file).split(']')[0].slice(1)+'」？确认后永久删除，无法撤销。'))return
   }
   if(action==='rename'&&!await plusConfirm('改名会同步当前配队列表。已导出的方案需重新导出，继续吗？'))return
   const r=await fetch('sigil-edit',{method:'POST',body:JSON.stringify({action,leaf:leaf(file),name,data})}),v=await r.json()
   if(!r.ok)throw Error(v.error)
   if(action==='rename'){for(const k of refs)k[0]=v.file;saveDrafts()}
   await paint()
  }catch(e){pluginFault('本地纹章管理失败',e)}finally{busy=false}
 }
 async function paint(){
  try{
   const files=(await (await fetch('sigil-list')).json()).filter(valid101)
   if(!$('#sigil45'))return;$('#sigil45').innerHTML='<div class="row">'+btn('完成管理',back)+btn('＋ 导入模板',()=>$('#import101').click(),'gold')+'<input hidden type="file" accept=".png" id="import101"></div><section>'+ (files.map((f,i)=>'<div class="row" style="margin:8px 0"><input class="grow" maxlength="36" id="nm101'+i+'" title="'+esc(leaf(f))+'" value="'+esc(leaf(f).slice(1).split(']')[0])+'">'+btn('改名',()=>edit('rename',f,$('#nm101'+i).value))+btn('删除',()=>edit('remove',f))+'</div>').join('')||'暂无本地模板')+'</section>'
   $('#import101').onchange=e=>{
    const f=e.target.files[0];e.target.value=''
    if(!f)return
    if(!valid101(f.name)||f.size>4194304)return plusAlert('请选择 4 MB 以内、带 BBC 位置参数的纹章 PNG。')
    const reader=new FileReader()
    reader.onload=()=>edit('import',f.name,'',reader.result.split(',')[1])
    reader.onerror=()=>pluginFault('纹章文件读取失败',reader.error)
    reader.readAsDataURL(f)
   }
  }catch(e){pluginFault('读取本地纹章失败',e)}
 }
 paint()
}
function valid101(f){return /W\d+H\d+DXL\d+(?:DXR\d+DYT\d+|DYT\d+DXR\d+)DYB\d+CON\d+\.png$/i.test(f)}
function recognition101(back){
 const jump=tag=>{navigate(3);(tag?$('.tagPref'):all('h3').find(h=>h.textContent.includes('指定礼装掉落')))?.scrollIntoView({block:'center'})}
 return '<section><h2>'+back+'识别</h2><div class="choose101">'+btn('助战礼装',()=>scanCE())+btn('纹章指令卡',sigils)+btn('助战识别标签',()=>jump(true))+btn('掉落礼装',()=>jump(false))+'</div></section>'
}

function pick102(b,commit){
 const u=ui101,values=new Set(u.pins)
 if($('#fly102')){$('#fly102').remove();return}
 const content=sets101.map((group,k)=>'<div><h3>'+['系统功能','其他功能'][k]+'</h3>'+group.map(i=>'<button data-addpin="'+i+'" aria-pressed="'+values.has(i)+'">'+icon101(i)+items101[i][0]+'<i></i></button>').join('')+'</div>').join('')
 const box=document.createElement('div');box.id='fly102';box.className='options102';box.innerHTML=content;document.body.append(box)
  const r=b.getBoundingClientRect()
  box.style.left=(r.right+62)+'px';box.style.top=Math.max(8,Math.min(r.top-50,innerHeight-box.offsetHeight-10))+'px'
 box.onclick=e=>{
  const x=e.target.closest('button[data-addpin]');if(!x)return
  const i=+x.dataset.addpin,add=!values.has(i)
  box.remove();commit(i,add)

 }
}
document.addEventListener('pointerdown',e=>{if(!e.target.closest?.('#fly102,.add101'))$('#fly102')?.remove()},true)
document.addEventListener('keydown',e=>{if(e.key==='Escape')$('#fly102')?.remove()})

async function init(){
 mount101()

 D=await(await fetch('data')).json();Object.values(D.plans).forEach(migrate100);
 setTimeout(bondCheck,500);

 $('#save').onclick=save;
 shared={...selectShared(Object.values(D.plans)[0]),...defaults()};
 try{
  const cache=JSON.parse(localStorage.getItem('bbcplus.drafts.v1'));
  if(cache&&cache.slots?.length===6&&cache.slots[cache.active]?.p){
   local55=new Set(cache.pending55||[]);groups=cache.slots;for(const g of groups)if(g)migrate100(g.p);shared=cache.shared||shared;restore(cache.active);return
  }
 }catch(e){cacheError=true}
 load(Object.keys(D.plans)[0]);
}
init().then(startup115).catch(e=>{$('#state').textContent='加载失败';pluginFault('读取本地资料失败',e)});

function orderAt(key,index=Infinity){
 let order=slots.slice();
 for(let a=1;a<=Number(key.match(/^round(\d+)/)?.[1]||w);a++){
  for(let b=0;b<(p['round'+a+'_turns']||1);b++){
   let base='round'+a+'_turn'+b+'_',steps=p[base+'skill']||[];
   for(let j=0;j<steps.length;j++){
    if(key===base+'skill'&&j>=index)return order;
    let x=steps[j];
    applyOrderSwap(order,x)
   }
   if(key===base+'skill')return order;
   let old=order.slice();
   for(let [dest,src] of Object.entries(p[base+'replace']||{}))order[dest-1]=src==null?-1:old[src-1]
  }
 }
 return order
}
function specialSkill(k,id,idx,apply){
 if(id>9)return false;
 const n=name(orderAt(k,idx<0?Infinity:idx)[Math.floor((id-1)/3)]),j=(id-1)%3+1;
 let opt={
 '太空伊什塔尔2':['',[1,2,3]],'卫宫3':['',[1,2]],
 'UDK-巴格斯特3':['Barghest',[0,1]],'静希草十郎3':['Soujyuro',['Q','A','B']],
 'BB迪拜3':['BBDubai',[0,1]],'梵高〔矿工〕1':['VanGoghMiner',['Q','A','B']],
 '但丁·阿利吉耶里2':['Dante',['A','B']],'玉兔2':['Gyokuto',['All','One']],
 '芙萝拉3':['Flora',['T','D']],'莉莉丝(Rider)3':['Lilith',['不付与即死','付与即死']]
 }[n+j];
 if(n==='库库尔坎'&&j===2){modal('库库尔坎 · 消耗暴击星', [0,1].map(x=>btn(x?'消耗':'不消耗',()=>{closeModal();targets(k,'选择充能目标',pos=>apply(['Kukulkan',id,x,pos]),orderAt(k,idx<0?Infinity:idx))})).join(''));return true}
 if(n==='库库尔坎')opt=['Kukulkan',[0,1]];
 if(n.startsWith('岸波白野(')&&j===3)opt=['Hakuno',['T','D','R']];
 if(n.endsWith('·普勒拉蒂')&&j===1)opt=['Prelati',['不替换','替换']];
 if(n==='夏洛特·科黛'&&j===3&&p.server!=='CNTW')opt=['Charlotte',['技','暴','宝']];
 if(n==='马嘶'&&j===1&&p.server==='JP')opt=['Masi',['无敌','毅力']];
 if(n.startsWith('岸波白野(')&&j===1){
 let needs=[[]];
 function paint(){modal('需求指令卡 · 每组最多五张',needs.map((a,z)=>'<section><b>第 '+(z+1)+' 组　'+esc(a.join(' / '))+'</b><div class="row">'+front.flatMap(i=>['B','A','Q'].map(col=>btn((i+1)+col,()=>{if(a.length<5)a.push((i+1)+col);paint()}))).join('')+btn('撤回',()=>{a.pop();paint()})+'</div></section>').join('')+btn('添加备选组',()=>{needs.push([]);paint()})+' '+btn('应用',()=>apply(['Hakuno',id,needs.filter(a=>a.length)]),'gold'))}
 paint();return true
 }
 if(!opt)return false;
 let [tag,values]=opt,target=1;
 modal(n+' · 技能 '+j,`<p>按原版选项顺序选择</p><div class="row">`+(tag==='Kukulkan'&&j===2?sel([[1,'目标 1'],[2,'目标 2'],[3,'目标 3']],target,x=>target=+x):'')+values.map((v,i)=>btn('选项 '+(i+1)+'　'+esc(tag==='Kukulkan'?(v?'消耗暴击星':'不消耗暴击星'):v),()=>{let out=tag?[tag,id,v]:[id,v];if(tag==='Kukulkan'&&j===2)out.push(target);apply(out)})).join('')+'</div>');
 return true
}

let cacheError=false,lastDraft='';
let groups=Array(6).fill(null),active=0,dragFrom=-1;
function snapshot(){
 groups[active]={forms:groups[active]?.forms||{},title:groups[active]?.title||'',source,p,w,t,dirty,hist,cdCuts}
}
function restore(i){
 active=i;let g=groups[i];
 cdCuts=g.cdCuts||{};p=g.p;source=g.source;hist=g.hist||[];w=g.w||1;t=g.t||0;dirty=!!g.dirty;
 closeModal();render();
}
function chooseGroup(i){
 snapshot();
 if(groups[i])return restore(i);
 function create(mode,key=source){
  const next=clone(mode==='load'?D.plans[key]:p)
  if(mode==='blank')clearTeam(next)
  groups[i]={title:mode==='load'?key.slice(0,24):'',source:key,p:next,w:1,t:0,hist:[],dirty:mode!=='load'}
  restore(i)
 }
 function faces(plan){
  return '<span class="roster">'+front.map(j=>{const n=plan[sk(j)],img=D.servants[plan.server]?.[n]?.pic;return img?pic(img):'<i>'+esc(n?.slice(0,1)||'·')+'</i>'}).join('')+'</span>'
 }
 function library(){
  const rows=Object.entries(D.plans)
  modal('选择本地方案','<div class="createTeam"><div class="row">'+btn('返回',openChoices)+'<input class="grow" id="planQuery" type="search" placeholder="搜索方案名或从者"></div><div class="libraryList">'+rows.map(([k,v])=>btn(faces(v)+'<span class="name">'+esc(k)+'</span><b>＋</b>',()=>create('load',k),'planRow','title="'+esc(k)+'"')).join('')+'</div><p id="noPlan" hidden>没有匹配的方案</p></div>')
  const input=$('#planQuery')
  input.onfocus=()=>input.select()
  input.oninput=()=>{
   let found=0
   all('.planRow').forEach((el,j)=>{const [k,v]=rows[j];el.hidden=![k,...slots.map(n=>v[sk(n)])].join(' ').toLowerCase().includes(input.value.trim().toLowerCase());if(!el.hidden)found++})
   $('#noPlan').hidden=!!found
  }
  input.focus()
 }
 function openChoices(){
  modal('新建配队 · 0'+(i+1),'<div class="createTeam"><div class="teamOptions">'+
   btn('<span class="emptyMark">＋</span><strong>新建空队</strong><small>从空位开始编排</small>',()=>create('blank'),'teamOption blank','id="emptyTeam"')+
   btn(faces(p)+'<strong>复制当前队伍</strong><small>保留礼装与战斗操作</small>',()=>create('copy'),'teamOption','id="duplicateTeam"')+
   '</div>'+btn('<span>从本地方案载入</span><small>'+Object.keys(D.plans).length+' 个方案　›</small>',library,'browsePlans')+'</div>')
 }
 openChoices()
}
function removeDraft(i){
 const g=groups[i]
 if(!g)return
 const title=g.title||g.p[sk(0)]||'未命名队伍'
 modal('删除临时配队', '<p>确定删除第 '+(i+1)+' 队「'+esc(title)+'」？已导出的方案不会受影响。</p><div class="row">'+btn('取消',closeModal)+btn('确认删除',()=>{
  closeModal();groups[i]=null
  if(i!==active)return render()
  let next=groups.findIndex(Boolean)
  if(next>=0)return restore(next)
  p=clone(p);clearTeam(p);w=1;t=0;cdCuts={};hist=[];dirty=true;render()
 },'warn')+'</div>')
}
let managingTeams=false
function draftBar(){
 snapshot();
 $('#summary').innerHTML=`<div class="row"><b>配队　${groups.filter(Boolean).length}/6</b>${btn(managingTeams?'完成':'管理',()=>{managingTeams=!managingTeams;render()},managingTeams?'on':'','id="manageTeams" aria-pressed="'+managingTeams+'"')}</div><div class="drafts">`+groups.map((g,i)=>{
  if(!g)return btn(`<em>0${i+1}</em><span>＋　添加队伍</span>`,()=>chooseGroup(i),'draft free');
  let names=front.map(j=>g.p[sk(j)]).filter(Boolean),title=g.title||names[0]||'未命名队伍',img=D.servants[g.p.server]?.[names[0]]?.pic;
  const stack='<small class="stack43">'+names.map(x=>pic(D.servants[g.p.server]?.[x]?.pic)).join('')+'</small>'
  if(!managingTeams)return '<div class="teamTile normal">'+btn(`<em>0${i+1}</em>${stack}<b class="name">${esc(title)}</b>`,()=>chooseGroup(i),'draft'+(i===active?' on':''),`title="${esc(title)}"`)+'</div>'
  return '<div class="teamTile">'+btn(`<em>0${i+1}</em>${stack}`,()=>chooseGroup(i),'draft'+(i===active?' on':''),`aria-label="切换到第${i+1}队" title="${esc(title+' · '+names.join(' / '))}"`)+`<input class="inlineName" data-team="${i}" maxlength="24" aria-label="第${i+1}队名称" placeholder="${esc(names[0]||'未命名队伍')}" value="${esc(g.title||names[0]||'')}">`+btn('−',()=>removeDraft(i),'minus','title="删除队伍" aria-label="删除第'+(i+1)+'队"')+'</div>'
 }).join('')+'</div><div id="temporary"></div>';
 for(const input of all('.inlineName')){
  const i=+input.dataset.team
  input.onfocus=()=>input.select()
  input.oninput=()=>{groups[i].title=input.value.trim();if(i===active&&$('#team55'))$('#team55').textContent=name55();saveDrafts()}
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)input.blur()}
  input.onblur=()=>{input.value=groups[i]?.title||input.placeholder}
 }
 saveDrafts()
}
function saveDrafts(){
 try{
  const data=JSON.stringify({active,shared,pending55:[...local55],slots:groups.map(g=>g?{...g,hist:undefined}:null)});
  if(data!==lastDraft){localStorage.setItem('bbcplus.drafts.v1',data);lastDraft=data}
  cacheError=false;$('#temporary').textContent='已缓存 · 下次打开自动恢复'
 }catch(e){cacheError=true;$('#temporary').textContent='缓存失败，请手动导出';$('#temporary').className='error'}

}
function clearTeam(d){
 for(let i of slots)d[sk(i)]=null;
 d.ignoreFriendship="";d.assistIdx=2;d.assistEquip=[null,null,null];d.assistTags=[];d.usedServant=[];d.specialKeys=[];
 for(let k of Object.keys(d))if(/^round\d+_/.test(k))delete d[k];
 for(let i=1;i<=3;i++){
  let base='round'+i+'_';d[base+'turns']=1;d[base+'turn0_skill']=[];d[base+'turn0_np']=[];d[base+'turn0_condition']=null;d[base+'turn0_strategy']=null;d[base+'extraSkill']=[];d[base+'extraStrategy']=null
 }
}
function dragEnd(){
 dragFrom=-1;all('.dragging,.dropping').forEach(x=>x.classList.remove('dragging','dropping'))
}
document.addEventListener('dragstart',e=>{
 let el=eventClosest53(e,'.slot');if(!el)return;
 dragFrom=Number(el.dataset.slot);e.dataTransfer.setData('text/plain',String(dragFrom));e.dataTransfer.effectAllowed='move';el.classList.add('dragging')
});
document.addEventListener('dragover',e=>{
 let el=eventClosest53(e,'.slot');if(!el||dragFrom<0)return;
 e.preventDefault();e.dataTransfer.dropEffect='move';
 all('.dropping').forEach(x=>x.classList.remove('dropping'));if(+el.dataset.slot!==dragFrom)el.classList.add('dropping')
});
document.addEventListener('dragleave',e=>{let el=eventClosest53(e,'.slot');if(el&&(!(e.relatedTarget instanceof Node)||!el.contains(e.relatedTarget)))el.classList.remove('dropping')});
document.addEventListener('dragend',dragEnd);
document.addEventListener('drop',e=>{
 let el=eventClosest53(e,'.slot');if(!el||dragFrom<0)return;
 e.preventDefault();let from=dragFrom,to=+el.dataset.slot;dragEnd();swap(from,to)
});

let shared={},cdCuts={};
function defaults(){return {skillsLevel:[10,10,10,0,0,0,0,0,0],servantLevel:90,NPlevel:1}}
function selectShared(d){
 let keys='onlyFriendAssist fullEquip noGrandRefresh NPlevel servantLevel skillsLevel randomTouch clearAP allowOtherApple fullFriendshipStop gameCrushRestart allNotSkip addFriend noChain noSpeedupSkill stuckRestart randomTime intervalBF intervalAF scrollLimit checkStuckInterval dropStopNum intervalAFswipeAssist intervalBFchooseCard firstBattleSet afterTimesRefresh dropImage'.split(' ');
 return Object.fromEntries(keys.filter(k=>k in d).map(k=>[k,clone(d[k])]))
}
function sync(old){
 let values=selectShared(p),touched=[];
 for(let k in values)if(JSON.stringify(values[k])!==JSON.stringify(old[k])){shared[k]=values[k];touched.push(k);local55.add(k)}
 for(let g of groups)if(g)Object.assign(g.p,clone(shared));return touched
}
function compact(x,id){
 let caster=id>9?'御':Math.ceil(id/3),skill=(id-1)%3+1;
 let target=typeof x?.[0]==='number'?x.slice(1).join('⇄'):x?.[3];
 return '['+caster+'，'+skill+(target?'→'+target:'')+']'
}
async function requestShot51(q,active){
 for(let i=0;i<12&&active();i++){
  if(live?.token!==q.token||live.page!==q.page)throw Error('BBC 任务页已更改，请重新截图')
  const r=await fetch('link',{method:'POST',body:JSON.stringify(q)})
  if(r.status!==409)return r
  await new Promise(resolve=>setTimeout(resolve,180))
 }
 throw Error('BBC 正在处理上一条请求，请稍后重新截图')
}
function device51(){
 return !live?'BBC 未接入 · 模拟器未知':live.ready===false?'等待任务页 · 模拟器未知':!live.connected?'BBC 在线 · 模拟器未连接':(live.battle?'战斗中':live.running?'运行中':'BBC 在线')+' · 模拟器已连接'
}
function base52(value,update){
 const group=(arr,i)=>'<span class="part52">'+arr.map(c=>'<button type="button" data-part="'+i+'" data-code="'+c+'" aria-pressed="'+(value[i]===c)+'" title="'+(i?({A:'蓝卡',B:'红卡',Q:'绿卡'})[c]:c+' 号位')+'">'+c+'</button>').join('')+'</span>'
 return '<span class="base52" data-choice="'+bind(update)+'">'+group(['1','2','3'],0)+group(['A','B','Q'],1)+'</span>'
}
document.addEventListener('click',e=>{
 const b=eventClosest53(e,'.base52 button');if(!b)return
 const root=b.closest('.base52')
 for(const x of b.parentElement.children)x.setAttribute('aria-pressed',String(x===b))
 handlers.get(+root.dataset.choice)?.(Array.from(root.querySelectorAll('[aria-pressed=true]'),x=>x.dataset.code).join(''))
})
function maker51(back,done){
 modal('制作纹章','<div class="row"><small class="dev51">'+device51()+'</small>'+btn('重新截图',()=>capture(),'on')+btn('返回模板',back)+'</div><p id="hint51">在游戏中展开五张指令卡。</p><div id="picks51"></div><div id="area51" hidden><div><canvas id="card51"></canvas></div><div><h3>选区预览</h3><canvas id="crop51"></canvas><label>模板名称<input id="nm51" maxlength="36" placeholder="例如 红色三叉戟"></label><div>站位与卡色</div>'+base52('1A',v=>base=v)+'<label>置信度<input id="conf51" type="number" value="0.85" min="0.01" max="0.99" step="0.01"></label>'+btn('保存并添加',save,'gold','id="save51" disabled')+'</div></div>')
 const hint=$('#hint51'),picks=$('#picks51'),area=$('#area51'),card=$('#card51'),crop=$('#crop51'),saveBtn=$('#save51')
 const active=()=>hint.isConnected&&$('dialog').open
 let base='1A',frame,rects,index,box,start,busy=false
 function select(i){
  index=i;box=start=null;saveBtn.disabled=true;area.hidden=false
  Array.from(picks.children).forEach((b,j)=>b.classList.toggle('on',i===j))
  const [x,y,r,b]=rects[i];card.width=r-x;card.height=b-y;crop.width=crop.height=1
  card.getContext('2d').drawImage(frame,-x,-y)
  hint.textContent='第 '+(i+1)+' 张 · 拖框选取纹章内部，避开背景。下方站位按从者在前排的位置填写。'
 }
 function pt(e){
  const r=card.getBoundingClientRect()
  return [Math.max(0,Math.min(card.width,Math.round((e.clientX-r.left)*card.width/r.width))),Math.max(0,Math.min(card.height,Math.round((e.clientY-r.top)*card.height/r.height)))]
 }
 card.onpointerdown=e=>{if(!busy){start=pt(e);card.setPointerCapture(e.pointerId);saveBtn.disabled=true;box=null}}
 card.onpointermove=e=>{
  if(!start)return
  const [x,y]=pt(e),l=Math.min(start[0],x),t=Math.min(start[1],y),r=Math.max(start[0],x),b=Math.max(start[1],y)
  const [u,v]=rects[index],g=card.getContext('2d')
  g.drawImage(frame,-u,-v);g.strokeStyle='#72ffda';g.lineWidth=2;g.strokeRect(l,t,r-l,b-t)
  box=null;saveBtn.disabled=true
  if(r-l<5||b-t<5)return
  box={l,t,r,b};crop.width=r-l;crop.height=b-t;crop.getContext('2d').drawImage(frame,-u-l,-v-t)
 }
 card.onpointerup=e=>{if(start){card.onpointermove(e);start=null;saveBtn.disabled=!box}}
 card.onpointercancel=()=>{start=box=null;saveBtn.disabled=true}
 async function save(){
  if(!box||busy)return
  const name=$('#nm51').value.trim(),con=Math.round(Number($('#conf51').value)*100)
  if(!name||con<1||con>99)return plusAlert('请填写模板名称，并设置 0.01 至 0.99 的置信度')
  busy=true;saveBtn.disabled=true
  try{
   const res=await fetch('sigil-save',{method:'POST',body:JSON.stringify({...box,name,con,w:frame.width,h:frame.height,png:crop.toDataURL().split(',')[1]})}),v=await res.json()
   if(!res.ok||!v.file)throw Error(v.error||'未返回模板文件名')
   if(active())done(v.file,base)
  }catch(e){if(active())pluginFault('保存纹章失败',e)}
  finally{busy=false;saveBtn.disabled=!box}
 }
 async function capture(){
  if(busy)return
  if(!live?.connected||live.running||live.ready===false){hint.textContent='请在「功能 → 系统功能 → 设备连接」接入模拟器，停止当前任务后重新截图。';return}
  busy=true;area.hidden=true;picks.innerHTML='';hint.textContent='正在获取游戏画面…'
  const id=crypto.randomUUID().replaceAll('-',''),{token,page}=live
  try{
   const r=await requestShot51({token,page,action:'纹章截图',id},active)
   if(!r.ok)throw Error((await r.json()).error||'请求发送失败')
   for(let j=0;j<40&&active();j++){
    await new Promise(r=>setTimeout(r,250))
    if(!active())return
    if(live?.token!==token||live.page!==page)throw Error('连接或页面已改变，请重新截图')
    if(live.fault==='纹章截图失败'&&live.requestId===id){hint.textContent='获取画面失败，请检查设备后重试';return}
    if(live.requestId===id&&live.shot!==id){hint.textContent=live.msg;return}
    if(live.shot!==id)continue
    rects=live.cardRects
    const res=await fetch('ce-shot/'+id)
    if(!res.ok)throw Error('截图已失效，请重新截图')
    frame=await createImageBitmap(await res.blob())
    if(!active()){frame.close();return}
    if(rects?.length!==5||rects.some(([x,y,r,b])=>x<0||y<0||r>frame.width||b>frame.height||r<=x||b<=y))throw Error('当前画面与 BBC 卡位不匹配，请核对分辨率后重试')
    rects.forEach(([x,y,r,b],i)=>{
     const pick=document.createElement('button'),c=document.createElement('canvas')
     c.width=r-x;c.height=b-y;c.getContext('2d').drawImage(frame,-x,-y)
     pick.append(c,'第 '+(i+1)+' 张');pick.onclick=()=>select(i);picks.append(pick)
    })
    hint.textContent='选择下方一张指令卡，再框选纹章。若画面不对，请展开五张卡后重新截图。';return
   }
   throw Error('等待截图超时，请检查 BBC 是否有弹窗，再重新截图。')
  }catch(e){if(active()){hint.textContent=e.message;pluginFault('纹章截图失败',e)}}
  finally{busy=false}
 }
 capture()
}

function sigils(){
 let keys=clone(p.specialKeys||[]);
 let files=[]
 const valid=valid101
 const short=f=>f.split(/[\\/]/).pop().split(']')[0].replace(/^\[/,'')
 async function refresh(){
  try{const r=await fetch('sigil-list',{cache:'no-store'});files=(await r.json()).filter(valid);if($('#sigil45')&&$('dialog').open)paint()}
  catch(e){plusAlert('读取纹章模板失败 · '+e.message)}
 }
 function paint(){
  modal('纹章指令卡','<div class="row">'+btn('制作纹章',()=>maker51(paint,(file,base)=>{keys.push([file,base]);files.unshift(file);paint()}),'gold')+btn('刷新模板',refresh)+btn('管理模板',()=>manage101Templates(()=>{paint();refresh()},keys))+'</div><p data-note57>展开五张卡 → 制作纹章 → 选卡框取 → 保存并添加。点击「应用」写入当前配队。</p><small class="dev51">'+device51()+'</small><p data-note57>在纹章内部框选清晰图案。默认置信度 0.85，漏认调低，误认调高。选择带金色菱形的基础卡，再点模板名称即可指定纹章。保持与制作时相同的分辨率。</p><div class="row" id="sigil45">'+(files.map(f=>btn(esc(short(f)),()=>{keys.push([f,'1A']);paint()},'',keys.some(x=>x[0]===f)?'disabled':'')).join('')||'暂无模板')+'</div><section>'+keys.map(([file,base],i)=>'<div class="row"><b>◆</b><span class="grow name" title="'+esc(file)+'">'+esc(short(file))+'</span>'+base52(base,x=>keys[i][1]=x)+(i===keys.length-1?btn('解除绑定',()=>{keys.pop();paint()}):'')+'</div>').join('')+'</section><details><summary>从其他目录添加</summary><input id="sigil" class="wide" placeholder="纹章 PNG 完整路径">'+btn('添加键',()=>{let f=$('#sigil').value.trim().replaceAll('"','');if(!valid(f))return plusAlert('请选择制作纹章生成的 PNG');keys.push([f,'1A']);paint()})+'</details>'+btn('应用',()=>updateMarks100(keys),'gold'))
 }
 refresh()
 paint()
}
let live=null,toolIndex=0
let region104=null
function regionBusy104(){return !!(live?.running||live?.stopping||live?.editing55||live?.prompt||window.plusClosing)}
function chooseRegion104(v){
 if(regionBusy104()){render();return plusAlert('任务运行或编辑期间无法切换区服。')}
 bondResults=null;put('server',v)
}
function mergeRegion104(){
 if(!live?.server||!p||!D?.servants?.[live.server]||live.ready===false)return
 const key=live.token+'/'+live.page,remote=live.server
 if(region104?.key!==key){
  const switched=region104&&region104.token===live.token
  region104={key,token:live.token,seen:switched?p.server:remote}
 }
 if(regionBusy104())return
 if(remote!==region104.seen){
  const echo=remote===region104.sent
  region104.seen=remote;region104.sent=null;sent17=0;sig17=''
  if(!echo&&p.server!==remote){
   bondResults=null;p.server=remote;dirty=true;snapshot();saveDrafts();render()
  }
 }
}
function report104(stage,detail){
 const context={stage,detail:String(detail).slice(0,4200),page:tab,region:p?.server||'',bridge:live?.version||0,running:!!live?.running,time:new Date().toISOString()}
 fetch('diagnostic',{method:'POST',body:JSON.stringify(context)}).catch(()=>{})
}
async function reports104(){
 try{const r=await fetch('open-reports',{method:'POST'});if(!r.ok)throw Error((await r.json()).error)}
 catch(e){plusAlert('无法打开诊断目录 · '+e.message)}
}

const tools13=[
 ['连接','MuMu高速连接','雷电高速连接','搜索可选设备','手动输入端口','连接Win窗口','混合方式连接','固定ADB端口','测试连接状况','连接详情说明'],
 ['文件','打开队伍配置','保存队伍配置'],
 ['常用功能','素材掉落查询','记事本','搓丸子(友情池相关)','摸兔兔(无限池相关)','挖矿矿(漫画联动抽奖)','巧克力(情人节)'],
 ['系统','定时关机','取消关机','清除adb进程'],
 ['更新','最新补丁','安装更新包'],
 ['偏好','快捷键','提示音']]
async function startBridge54(){
 if(live)return plusAlert('Bridge 已在线，无需重复启动。')
 const r=await fetch('startBridge',{method:'POST'}),data=await r.json()
 if(!r.ok)return plusAlert(data.error||'启动 Bridge 失败，请检查原版 BBC 是否完整。')
 sig17=''
 modal('启动 Bridge','<p>正在接入，请先处理原版 BBC 的启动提示。接入成功后可关闭此提示。</p><p>若提示接入失败，在原版中选择「文件 → 运行测试代码」，粘贴以下路径并打开。</p><input readonly style="width:100%" value="'+esc(data.script)+'">')
 document.querySelector('input[readonly][value]')?.select()
}
async function showOriginal(show){let r=await fetch(show?'showBBC':'hideBBC',{method:'POST'});if(!r.ok)plusAlert((await r.json()).error)}
const toolHints58={
 '连接':'选择模拟器对应的连接方式，核对实例后点「测试连接状况」。Bridge 在线只表示 Plus 已接入 BBC，模拟器连接状态需单独确认。',
 '文件':'打开和保存的是 BBC 当前任务页的队伍配置。要导出 Plus 临时配队，请使用页眉的「导出配队」。',
 '常用功能':'可查询素材掉落、打开记事本或使用活动工具。',
 '系统':'可设置或取消定时关机。清除 ADB 进程会中断所有 ADB 连接，包括其他模拟器。',
 '更新':'「最新补丁」打开 BBC 作者的发布页面。「安装更新包」调用原版 BBC 的更新功能。「检查 BBCP 更新」只更新插件，可在其中开启自动检查。更新前请先停止战斗。',
 '偏好':'在这里设置 BBC 快捷键和提示音。助战筛选、战斗和停止条件请到左侧「运行设置」调整。'
}
function toolPage(){
 return '<div class="row">'+tools13.map(([title],i)=>btn(title,()=>{toolIndex=i;render()},i===toolIndex?'on':'')).join('')+'</div><section><h2>'+tools13[toolIndex][0]+'</h2><div class="row">'+tools13[toolIndex].slice(1).map(x=>btn(x,()=>x==='识别礼装'?scanCE():send13(x))).join('')+(toolIndex===4?btn('检查 BBCP 更新',()=>updates113(),'gold')+btn('版本更新内容',history114):'')+(toolIndex===3?btn('诊断文件夹',reports104):'')+'</div><p id="feedback"></p><p data-note57>'+esc(toolHints58[tools13[toolIndex][0]])+'</p></section><section><div class="row"><h2>接入 BBC 3.96</h2>'+btn('启动 Bridge',startBridge54,'on')+'</div><p data-note57>启动时自动加载 Bridge.py。若原版有弹窗，请先处理再重试。</p>'+btn('重新接入 BBC',()=>{sig17='';return fetch('retry',{method:'POST'})})+btn('诊断文件夹',reports104)+btn('异常报告',()=>modal('异常报告 · 最近 30 条','<textarea readonly style="width:100%;height:360px">'+esc(JSON.parse(localStorage.getItem('plus.errors')||'[]').join('\n\n')||'暂无异常')+'</textarea>'))+btn('显示原版',()=>showOriginal(true))+btn('隐藏原版',()=>showOriginal(false))+'<p data-note57>手动接入可用 BBC 的「文件 → 运行测试代码」选择 plugin 下的 Bridge.py。</p></section>'
}
let waiting=0,seenMsg='',polling=false
const labels16={ok:'确定',cancel:'取消',yes:'是',no:'否',retry:'重试',abort:'中止',ignore:'忽略'}
const choices16={ok:['ok'],okcancel:['cancel','ok'],yesno:['no','yes'],yesnocancel:['cancel','no','yes'],retrycancel:['cancel','retry'],abortretryignore:['abort','retry','ignore']}
const localQueue=[],faultTimes=new Map()
function localNotice(message,title='操作提示',icon='warning',kind='ok',detail=''){
 return new Promise(resolve=>{
  localQueue.push({id:'plus-'+crypto.randomUUID(),title,message:String(message),icon,kind,detail,resolve,source:'BBC Plus 插件'})
  sync16()
 })
}
function plusAlert(msg){localNotice(msg)}
function plusConfirm(msg){return localNotice(msg,'确认操作','question','okcancel')}
function reportBondCheck(e){pluginFault('检查羁绊更新失败',e,true)}
function pluginFault(stage,error,silent=false){
 const msg=String(error?.message||error||'未知错误').slice(0,1200),key=stage+msg
 if(Date.now()-(faultTimes.get(key)||0)<30000||localQueue.some(x=>x.message===msg))return
 if(faultTimes.size>80)faultTimes.clear()
 faultTimes.set(key,Date.now())
 report104(stage,msg+'\n'+String(error?.stack||''))
 try{
  const log=JSON.parse(localStorage.getItem('plus.errors')||'[]')
  log.unshift([new Date().toLocaleString(),stage,msg,String(error?.stack||'').slice(0,1000),'Bridge '+(live?.version||'离线')+' · 页面 '+tab+' · 执行中 '+!!live?.running].join('\n'))
  localStorage.setItem('plus.errors',JSON.stringify(log.slice(0,30)))
 }catch{}
 if(silent)return
 const technical=/Traceback|File "|^\w+Error[ ·:]|^_tkinter/.test(msg)
 if(msg.includes('specialKeyMaker'))return localNotice('旧版纹章窗口已关闭，请重启 Plus 载入新版插件，已保存的模板仍可使用。','纹章窗口已失效','warning','ok',msg)
 if(stage==='BBC 任务页尚未就绪'||/has no attribute 'pages'/.test(msg))
  return localNotice('Plus 暂时读不到 BBC 的任务页，无法确认战斗状态，已暂停发送指令。\n\n正在自动重试。若一直未恢复，请在「功能 → 设备连接 → 显示原版」检查是否有任务页，处理弹窗后再点「重新接入 BBC」。','BBC 任务页尚未就绪','warning','ok',msg)
 if(technical){
  const first=msg.split('\n')[0].replace(/^\w+Error[ ·:]+/,'')
  const why=/[一-龥]/.test(first)?first:stage==='后台状态读取失败'?'暂时无法确认 BBC 当前的任务状态。请先查看原版，避免重复执行。':'这次操作没有收到成功确认。请检查 BBC 的连接与当前任务，再决定是否重试。'
  return localNotice(why,stage,'error','ok',msg)
 }
 localNotice(msg,stage,'error')
}
window.addEventListener('error',e=>{if(e.message)pluginFault('界面异常',e.error||e.message)})
window.addEventListener('unhandledrejection',e=>pluginFault('插件操作失败',e.reason))
function sync16(){
 let go=$('#go'),d=$('#notice'),q=live?.prompt||localQueue[0]
 if(weekCompleted(q))q=null
 go.innerHTML=live?.stopping?'停止中…':live?.tool?'停止工具':live?.battle?'停止':waiting>Date.now()?'提交中…':glyph43(5)+'执行'
 go.classList.toggle('danger',!!(live?.battle||live?.tool||live?.stopping))
 go.disabled=(weekBusy&&!live?.battle)||live?.ready===false||!!(live?.stopping||q||waiting>Date.now()||live?.running&&!live.battle&&!live.tool)
 $('#apple').disabled=$('#runs').disabled=!!(live?.running||live?.stopping||q)
 const activeRun=!!(live?.battle||live?.stopping)
 $('#countTitle').textContent=activeRun?'剩余':'次数'
 $('#runs').hidden=activeRun
 $('#remaining').hidden=!activeRun
 $('#remaining').textContent=activeRun?String(live.remaining??'—'):''
 if(!q){if(d.open)d.close();delete d.dataset.id;return}
 if(d.dataset.id===q.id)return
 d.dataset.id=q.id
 if(!q.resolve&&(q.icon==='error'||/Traceback/.test(q.message)))report104(q.title,q.message)
 d.innerHTML='<small>'+esc(q.source||'BBC 原版')+'　/　'+({error:'错误',warning:'警告',question:'确认'}[q.icon]||'提示')+'</small><h2>'+esc(q.title)+'</h2><p>'+esc(q.message)+'</p><div class="row"></div>'
 if(q.detail){
  const more=document.createElement('details')
  more.innerHTML='<summary>技术详情</summary><pre style="white-space:pre-wrap;max-height:155px;overflow:auto;font-size:12px">'+esc(q.detail)+'</pre>'
  d.lastElementChild.before(more)
 }
 d.dataset.type=q.icon
 d.oncancel=e=>e.preventDefault()
 for(let a of choices16[q.kind]){
  let b=document.createElement('button');b.textContent=labels16[a];if(a==='yes'||a==='ok')b.className='gold'
  b.onclick=async()=>{
   if(q.resolve){
    if(localQueue[0]!==q)return
    localQueue.shift();q.resolve(a==='ok'||a==='yes');sync16();return
   }
   for(let x of d.querySelectorAll('button'))x.disabled=true
   try{let r=await fetch('link',{method:'POST',body:JSON.stringify({answer:a,id:q.id,token:live.token})});if(!r.ok)throw Error((await r.json()).error)}
   catch(e){
    if(d.dataset.id!==q.id)return
    for(let x of d.querySelectorAll('button'))x.disabled=false
    let err=d.querySelector('.replyFail')||d.appendChild(document.createElement('p'))
    err.className='replyFail';err.textContent='BBC Plus 插件 · 回传失败，请重试。'+e.message
   }
  }
  d.querySelector('.row').append(b)
 }
 if(!d.open)d.showModal()
}
let retries=0,offlineSince=0,wasOnline=false,failedRevision=''

const short55=x=>String(x).split(/[\\/]/).pop().replace(/\.png$/i,'')
let tagPaths55={},native55=null,last55=null,refresh55=false,local55=new Set(),submitted55=null
async function file55(tag){
 const owner=p
 try{
  const r=await fetch(tag==='list'?'tag-list':tag?'tag-file':'drop-file',{method:'POST'}),v=await r.json()
  if(!r.ok)throw Error(v.error)
  if(p!==owner)return
  if(tag==='list'){D.tags=v.icons;tagPaths55=v.paths;return equipPick(-1)}
  if(v.files?.length)put(tag?'assistTags':'dropImage',tag?[...new Set([...asList(p.assistTags),...v.files])]:v.files[0])
 }catch(e){pluginFault('读取图片失败',e)}
}
function extra55(){
 const ui=live?.prefsUI
 const count=Number(p.dropStopNum)||0
 return `<section><h2>停止条件</h2><div class="rules56">
 <div><h3>从者羁绊</h3><div class="row">${toggle('fullFriendshipStop','从者满羁绊时停止刷本')}</div>
 </div>
 <div><h3>指定礼装掉落</h3>
 <div class="row">${btn(p.dropImage?'更换礼装图':'选择要监测的礼装图',()=>file55(false))}${num('累计掉落',count,0,99999,v=>put('dropStopNum',v))} 张后停止${p.dropImage?btn('清除',()=>change(()=>{p.dropImage=null;p.dropStopNum=0})):''}</div>
 <small>${p.dropImage?'监测礼装 · '+esc(short55(p.dropImage))+(count?'':'（已关闭）'):'未开启'}</small></div>
 </div></section>`+'<section><h2>BBC 启动与操作</h2>'+(ui?'<div class="grid">'+Object.entries({eat2fullAP:'低级苹果补满体力',showAssistSettingBeforeStart:'出击前确认助战',autoConnect:'启动时自动连接上次设备'}).map(([k,n])=>check(n,ui[k],v=>setUI55(k,+v))).join('')+num('系统缩放',ui.SysScale,.5,5,v=>setUI55('SysScale',v),.01)+'</div>':'请接入新版 Bridge 后修改')+'</section>'
}
async function setUI55(key,value){
 if(!live?.prefsUI||live.running||live.editing55){render();return plusAlert('请在 BBC 空闲并关闭原版设置后修改')}
 try{
  const r=await fetch('link',{method:'POST',body:JSON.stringify({action:'修改偏好',key,value,before:live.prefsUI[key],page:live.page,token:live.token})})
  if(!r.ok)throw Error((await r.json()).error)
 }catch(e){pluginFault('修改 BBC 偏好失败',e)}
 finally{refresh55=true}
}
function merge55(){
 if(!live?.prefs55||!p||!D||live.editing55||live.running||live.stopping)return
 const remote=live.prefs55,id=live.token+'/'+live.page
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
 if(!eq(native55,live.prefsUI)){native55=live.prefsUI;refresh55=true}
 const prev=last55?.id===id?last55.remote:null
 for(const [k,v] of Object.entries(selectShared(remote))){
  if(eq(p[k],v)){if(local55.delete(k))saveDrafts();continue}
  if(prev&&eq(v,prev[k]))continue
  if(!prev&&local55.has(k))continue
  if(local55.has(k)&&submitted55?.id===id&&live.revision===submitted55.rev&&eq(v,submitted55.values[k]))continue
  local55.delete(k)
  shared[k]=clone(v);p[k]=clone(v)
  for(const g of groups)if(g)g.p[k]=clone(v)
  refresh55=true
 }
 last55={id,remote}
 if(refresh55&&!$('dialog').open&&!document.activeElement?.matches('input,textarea,select')){
  refresh55=false;saveDrafts()
  if(tab===3||tab===0){const y=$('main').scrollTop;render();$('main').scrollTop=y}
 }
}
let sig17='',rev17='',changed17=0,sent17=0,acked17=false
async function updateTeam17(){
 if(live?.editing55||!live?.prefs55||last55?.id!==live.token+'/'+live.page)return
 if(($('dialog').open&&$('#picks51'))||live?.ready===false||window.plusClosing||!live||!p||!D||live.running||live.stopping||live.prompt||waiting>Date.now())return
 const plan=output()
 if(live.server && (region104?.key!==live.token+'/'+live.page||live.server!==region104.seen))return
 const sig=JSON.stringify([live.token,live.page,plan])
 if(sig17!==sig){
  retries=0;sig17=sig;rev17=crypto.randomUUID();changed17=Date.now();sent17=0;acked17=false
 }
 if(live.revision===rev17){if(!acked17||$('#state').textContent.includes('临时编辑'))$('#state').textContent='● 配队已同步';acked17=true;return}
 if(acked17){acked17=false;sent17=0;retries=0}
 if(live.failedRevision===rev17||failedRevision===rev17)return
 if(issues(plan).some(x=>x.includes('纹章失效'))){$('#state').textContent='纹章失效 · 未同步';return}
 if(issues(plan).some(x=>x.includes('最多选择'))){$('#state').textContent='礼装超限 · 未同步';return}
 if(sent17&&Date.now()-sent17<4000)return

 if(++retries>3){
  failedRevision=rev17;$('#state').textContent='配队未同步'
  pluginFault('配队同步失败','三次尝试未收到确认。当前草稿仍保留，请检查连接后点「重新接入 BBC」。')
  return
 }
 $('#state').textContent='正在同步配队…'
 sent17=Date.now()
 try{
  if(region104)region104.sent=plan.server
  submitted55={id:live.token+'/'+live.page,rev:rev17,values:selectShared(plan)}
  const r=await fetch('link',{method:'POST',body:JSON.stringify({action:'同步',expectedServer:live.server,expected55:live.prefs55,plan,revision:rev17,token:live.token,page:live.page})})
  if(!r.ok&&retries>=3)throw Error((await r.json()).error||'未能提交配队')
 }catch(e){if(retries>=3){failedRevision=rev17;pluginFault('配队同步失败',e)}}
}
let missing49=false,warning49=false
async function poll13(){
 if(polling)return;polling=true
 try{
 let reason='BBC 离线';try{live=await (await fetch('link')).json();if(!live.token){reason=live.error||reason;live=null}}catch{live=null}
 if(live?.ready===false){
  missing49=true;wasOnline=true;offlineSince=0
  all('.dev51').forEach(x=>x.textContent=device51());$('#link').textContent='○ 等待 BBC 任务页'
  $('#link').title='正在自动重试，任务页恢复后继续同步'
  $('#link').style.color='#efc889'
  $('#state').textContent='等待同步'
  if($('#feedback'))$('#feedback').textContent=$('#link').title
  if(live.pageTimeout&&!warning49&&!window.plusClosing){warning49=true;pluginFault('BBC 任务页尚未就绪',live.detail)}
  sync16();return
 }
 if(missing49&&live){
  missing49=warning49=false;seenMsg='';sent17=0;retries=0
  for(let i=localQueue.length-1;i>=0;i--)if(localQueue[i].title==='BBC 任务页尚未就绪')localQueue.splice(i,1)[0].resolve(false)
 }
 quickMu.hidden=!live||live.ready===false||live.connected||live.running;$('#link').textContent=live?device51():'○ '+reason.slice(0,14)
 all('.dev51').forEach(x=>x.textContent=device51())
 $('#link').style.color=live?.connected?'#70dfcc':'#efc889'
 $('#link').title=live?.fault||live?.msg||'打开功能 → 连接'
 if($('#feedback'))$('#feedback').textContent=live?'BBC 页面 '+live.page+' · '+(live.fault||live.msg):reason
 if(live){wasOnline=true;offlineSince=0}
 else if(reason.includes('失败')||wasOnline){
  offlineSince=offlineSince||Date.now()
  if(Date.now()-offlineSince>3000&&!window.plusClosing){pluginFault('后台连接异常',reason+'。请在功能页重新接入 BBC。');wasOnline=false;offlineSince=0}
 }
 if(live&&!live.prompt&&live.msg!==seenMsg){
  seenMsg=live.msg
  if(seenMsg!=='已接入')$('#state').textContent=live.fault||seenMsg
  if(live.fault)pluginFault(live.fault,seenMsg);else if(seenMsg!=='继续当前周常战斗'&&!/^(已|正在)| · (已打开|已关闭|运行中|后台运行中|窗口已隐藏|菜单操作已返回|正在停止|已请求停止)/.test(seenMsg))plusAlert(seenMsg)
 }
 mergeRegion104();merge55();sync16();await updateTeam17()
 }finally{polling=false}
}
async function send13(action){
 if(action==='测试连接状况'&&!live?.connected)return plusAlert('请先使用 MuMu 高速连接，再测试连接状况。')
 if(live?.ready===false)return plusAlert('BBC 任务页正在加载，尚未发送操作。请等连接恢复后重试。')
 if(!live){enter101(0);return plusAlert('BBC 尚未接入，请检查原版提示并重新接入')}
 let q={action,token:live.token,page:live.page};if(action==='停止工具')q.tool=live.tool
 if(action==='执行'){
  if(weekBusy)return plusAlert('正在读取周常任务')
  q.apple=$('#apple').value; q.count=Number($('#runs').value);if(!Number.isInteger(q.count)||q.count<1||q.count>999)return plusAlert('请输入 1–999 次')
  const plan=output();let err=issues(plan);if(err.length)return plusAlert(err.join('\n'))
  if(live.running)return plusAlert('已有任务运行中')
  if(!rev17||live.revision!==rev17||sig17!==JSON.stringify([live.token,live.page,plan])){
   if(Date.now()-sent17>4000){sent17=0;sig17=''}
   return plusAlert('请等待当前配队同步完成。'+(live.msg||''))
  }
  q.revision=rev17
  q.fire=fireCounts(p)
  if(!live.connected){$('#link').click();return plusAlert('模拟器未接入，请先连接设备')}
 }
 
 const submitted=p
 if(q.fire?.some(Boolean)){
  const summary=q.fire.map((n,i)=>n?(i+1)+' 号 · '+name(i)+'，最多 '+n+' 次':'').filter(Boolean).join('\n')
  if(!await plusConfirm('连续出击时将允许 BBC 消耗梦火，请核对游戏内实际站位。\n'+summary+'\n确定执行吗？'))return
  if(p!==submitted||live?.revision!==q.revision||live.token!==q.token||live.running)return plusAlert('队伍或连接已变化，请重新确认')
 }
 waiting=Date.now()+900;sync16();try{let r=await fetch('link',{method:'POST',body:JSON.stringify(q)});if(!r.ok)throw Error((await r.json()).error);if(q.fire?.some(Boolean)){firePlans.delete(submitted);if(p===submitted)render()}$('#state').textContent='已发送 · '+action}catch(e){pluginFault('插件操作失败',e)}
}
$('#link').onclick=()=>enter101(0)
const quickMu=document.createElement('button')
quickMu.textContent='MuMu高速连接'
quickMu.hidden=true
quickMu.onclick=()=>send13('MuMu高速连接')
$('#link').after(quickMu)
$('#go').onclick=()=>weekBusy?stopWeek():send13(live?.tool?'停止工具':live?.battle?'停止':'执行')
poll13();setInterval(poll13,500)

function showApple(index){
 const choices=[['gold','金'],['silver','银'],['blue','蓝'],['copper','铜']]
 const button=$('#apple'), [key,name]=choices[index]
 button.value=key
 button.firstElementChild.src='apple/'+key+'.png'
 button.title=name+'苹果 · 点击切换为'+choices[(index+1)%4][1]+'苹果'
 button.setAttribute('aria-label',button.title)
 button.onclick=()=>showApple((index+1)%4)
}
showApple(0)

function alignStrip(px,x,y,range=18){
 const edge=t=>{
  let diff=0
  for(let i=x+3;i<x+145;i+=2){
   let k=(t*1202+i)*4
   for(let z=k;z<k+3;z++)diff+=Math.abs(px[z]-px[z-4808])
  }
  return diff/213
 }
 let best=y,score=0
 for(let t=Math.max(1,y-range);t<=Math.min(632,y+range);t++){
  let a=edge(t),b=Math.max(edge(t+42),edge(t+43))
  let s=Math.min(a,b)+.28*(a+b)-Math.abs(t-y)*.55
  if(a>28&&b>26&&s>score){score=s;best=t}
 }
 return best
}
function locateCE(src){
 const map=document.createElement('canvas');map.width=1202;map.height=676
 const ctx=map.getContext('2d');ctx.drawImage(src,0,0,1202,676)
 const px=ctx.getImageData(0,0,1202,676).data,rows=[]
 for(const [x,mask] of [[376,'221121122211222233333213414321136111133333315516411677775133333315516412357573133333315516414777776223333216727411267421133333216727513777773233333217667613663373233333146175741464473233333163262361476672233333121121131233331233333222222222222222333333222222222222223333333222222222222222233333222222222222222223333222222222222222233333221112222111112233333122742211333331233333477777511755471233233451114511776671233333377777411744471232333111721111755571233333167777311766671132233133746216766675223333122737113564653123333566767614751475133333111111112212122133333'],[235,'222222222222222222222222222222222222222222222222222222222222222222222222222222222222222222222222222222222222222222222211221211221551164122244754253221561164122244744651221561164121444756743221561165121444674443221671175121146775541221764377221665333651224616567311167777751226214622622165112551223125221342156666632222222222222211111122222222222222222222222222222222222222222222222222222222222222222222233332222222222222222232222222222222232222222122222222222222221114511122211111112226666766632256555563226322223632157555573214555556612156222274222226622212157444574']]){
  const vals=Array.from(mask,n=>32*Number(n)+16)
  for(let y=160;y<=618;y++)for(let dx=-3;dx<=3;dx++){
   let s=0,n=0
   for(let j=0;j<54;j+=2)for(let i=0;i<42;i+=2){
    let k=4*((y+j)*1202+x+dx+i)
    s+=Math.abs(.299*px[k]+.587*px[k+1]+.114*px[k+2]-vals[n++])
   }
   if(s/n<30)rows.push({y,grand:x===376,s})
  }
 }
 const best=[],out=[]
 for(let r of rows.sort((a,b)=>a.s-b.s))if(!best.some(t=>Math.abs(t.y-r.y)<100))best.push(r)
 for(let [i,r] of best.sort((a,b)=>a.y-b.y).entries()){
  for(let j of r.grand?[0,1,2]:[0]){
   const guess=r.y+(r.grand?-52+43*j:35)
   const top=alignStrip(px,r.grand?208:48,guess,r.grand?6:18)
   if(top>=163&&top+42<=665)out.push([r.grand?208:48,top,'第 '+(i+1)+' 行 · '+(r.grand?['普通','羁绊','报酬'][j]:'普通')])
  }
 }
 return out
}
async function scanCE(back=closeModal){
 modal('识别礼装','<div class="row">'+btn('返回',back)+btn('重新识别',()=>scanCE(back))+'<label class="ceFile">导入截图<input hidden type="file" accept="image/*"></label></div><p id="ceInfo">正在获取助战画面…</p><div id="ceHits"></div><div id="ceStore" hidden><input maxlength="40" placeholder="输入礼装名称"><button class="gold">存入礼装选择器</button></div><details id="ceManual"><summary>手动补选 · 点击截图中的礼装中心</summary><label><input type="checkbox" id="ceSnap" checked> 自动吸附 · 按住 Shift 自由定位</label><div id="ceStage"><canvas></canvas><i id="ceBox" hidden></i></div></details>')
 const info=$('#ceInfo'),grid=$('#ceHits'),form=$('#ceStore'),input=form.querySelector('input'),save=form.querySelector('button'),manual=$('#ceManual'),view=manual.querySelector('canvas')
 let local=false,selected
 function renderShot(src){
  grid.replaceChildren();form.hidden=true;selected=null
  view.width=src.width;view.height=src.height;view.getContext('2d').drawImage(src,0,0);src.close()
  function add(x,y,title){
   const b=document.createElement('button'),c=document.createElement('canvas')
   c.width=237;c.height=68
   c.getContext('2d').drawImage(view,x*view.width/1202,y*view.height/676,148*view.width/1202,42.5*view.height/676,0,0,237,68)
   b.append(c,title);grid.append(b)
   b.onclick=()=>{selected=c;for(let a of grid.children)a.classList.toggle('on',a===b);form.hidden=false;input.focus()}
   return b
  }
  const list=locateCE(view)
  list.forEach(a=>add(...a))
  info.textContent=list.length?'识别到 '+list.length+' 张礼装，选择一张并命名':'未识别到完整礼装，请点图补选或滚动列表后重新识别'
  manual.open=!list.length
  const map=document.createElement('canvas');map.width=1202;map.height=676
  const ctx=map.getContext('2d');ctx.drawImage(view,0,0,1202,676)
  const pixels=ctx.getImageData(0,0,1202,676).data,box=$('#ceBox')
  function position(e){
   const r=view.getBoundingClientRect()
   let x=Math.round(Math.max(0,Math.min(1054,(e.clientX-r.left)*1202/r.width-74)))
   let y=Math.round(Math.max(0,Math.min(633,(e.clientY-r.top)*676/r.height-21)))
   let snap=!e.shiftKey&&$('#ceSnap').checked
   if(snap){
    const col=[48,208].find(cx=>Math.abs(x-cx)<65)
    if(col!=null){
     x=col
     const near=list.find(([cx,cy])=>cx===x&&Math.abs(y-cy)<=20)
     y=near?near[1]:alignStrip(pixels,x,y,21)
    }else snap=false
   }
   box.hidden=false;box.classList.toggle('snap',snap)
   box.style.left=x/1202*100+'%';box.style.top=y/676*100+'%'
   return [x,y]
  }
  view.onpointermove=position
  view.onpointerleave=()=>box.hidden=true
  view.onclick=e=>{const [x,y]=position(e);manual.open=false;add(x,y,'手动补选').click()}

 }
 $('.ceFile input').onchange=async e=>{let f=e.target.files[0];if(f){local=true;try{renderShot(await createImageBitmap(f))}catch(e){pluginFault('礼装图片读取失败',e);info.textContent='图片读取失败，请换一张截图'}}}
 save.onclick=async()=>{
  if(!selected||!input.value.trim())return input.focus()
  save.disabled=true
  try{
   const r=await fetch('ce-save',{method:'POST',body:JSON.stringify({name:input.value.trim(),png:selected.toDataURL().split(',')[1]})}),a=await r.json()
   if(!r.ok)throw Error(a.error)
   D.equip=await (await fetch('equip-list')).json()
   if(info.isConnected)back()
   plusAlert('已加入礼装选择器 · '+a.name)
  }catch(e){pluginFault('礼装保存失败',e)}finally{save.disabled=false}
 }
 if(!live?.connected||live.running){info.textContent='请连接空闲设备后重新识别，或直接导入助战截图';return}
 try{
  const id=crypto.randomUUID().replaceAll('-','')
  const res=await requestShot51({token:live.token,page:live.page,action:'识别礼装',id},()=>info.isConnected&&$('dialog').open&&!local)
  if(!res.ok)throw Error((await res.json()).error)
  for(let i=0;i<40&&!local&&info.isConnected&&$("dialog").open;i++){
   await new Promise(r=>setTimeout(r,250))
   if(live?.shot===id){
    const r=await fetch('ce-shot/'+id)
    if(!r.ok)throw Error('截图已过期，请重新识别')
    const img=await createImageBitmap(await r.blob())
    if(!local&&info.isConnected)renderShot(img)
    return
   }
  }
  if(!local&&info.isConnected&&$('dialog').open)throw Error(live?.fault||'获取超时，请检查设备连接或导入截图')
 }catch(e){if(!local&&info.isConnected&&$('dialog').open){info.textContent=e.message;pluginFault('礼装识别失败',e)}}
}

let bondStatus='尚未检查',bondBusy=false,bondCatalog={},bondResults=null,bondJob=false
const bondServer=()=>p.server==='JP'?'JP':'CN'
const bondDate=n=>new Date(n*1000).toLocaleDateString()
async function bondAPI(kind,data){
 const r=await fetch('bond/'+kind,data==null?{}:{method:'POST',body:JSON.stringify(data)})
 const a=await r.json()
 if(!r.ok)throw Error(a.error||'羁绊模块请求失败')
 return a
}
function bondState(s){bondStatus=s;if($('#bondState'))$('#bondState').textContent=s}
async function bondCheck(){
 if(bondBusy)return
 bondBusy=true;bondState('正在检查数据版本…')
 try{
  const v=await bondAPI('check')
  if(v.remote>v.current){
   bondState('有新数据 · '+bondDate(v.remote))
   if(!await plusConfirm('发现羁绊数据更新（'+bondDate(v.current)+' → '+bondDate(v.remote)+'）。现在下载并更新吗？取消将继续使用本地数据。'))return
   bondState('正在下载并校验羁绊数据…')
   await bondAPI('update',v.remote)
   bondCatalog={};bondResults=null
   if(tab===5)render()
   bondState('已更新 · '+bondDate(v.remote))
  }else bondState('数据已是最新 · '+bondDate(v.current))
 }catch(e){
  const checking=bondStatus.startsWith('正在检查')
  bondState('更新检查或下载失败，继续使用本地数据')
  if(checking)reportBondCheck(e)
  else pluginFault('羁绊数据更新失败',e)
 }finally{bondBusy=false}
}
function bondCfg(){
 const key='bond.params.'+bondServer()
 return Object.assign({Cost:113,Bond:1000,CE:5,Crown:0,Support:1,lock:true,Must:[],NoFriends:[],PinnedForms:{},Friends:[],Event:[],Full:[],Exclude:[],Selected:[],Without:[]},JSON.parse(localStorage.getItem(key)||'{}'))
}
function bondLink(id,n){
 const aliases={9403520:'午茶',9407480:'nff'}
 const mapped=localStorage.getItem('bond.map.'+id)
 if(mapped==="-")return null
 return [mapped,n,aliases[id]].find(key=>key&&Object.hasOwn(D.equip,key))
}
function bondPage(){
 if(p.server==='CNTW')return '<section>上游只有国服和日服数据，暂不支持台服。</section>'
 const server=bondServer(),cfg=bondCfg(),cat=bondCatalog[server]
 const set=(k,x)=>{cfg[k]=x;localStorage.setItem('bond.params.'+server,JSON.stringify(cfg));bondResults=null;render()}
 const head='<div class="bar"><h2>羁绊计算 · '+(server==='CN'?'国服':'日服')+'</h2><div class="row"><small id="bondState">'+esc(bondStatus)+'</small>'+btn('检查更新',bondCheck)+'</div></div>'
 if(!cat){
  queueMicrotask(async()=>{
   try{bondCatalog[server]=await bondAPI('run',{Server:server});if(tab===5&&server===bondServer())render()}
   catch(e){pluginFault('读取羁绊数据失败',e);if($('#bondLoad'))$('#bondLoad').textContent='未加载数据，请检查 Bond 文件夹'}
  })
  return head+'<section id="bondLoad">正在读取本地数据…</section>'
 }
 const byId=new Map(Object.entries(db()).map(([k,v])=>[+v.SN,k]))
 const owned=slots.filter(i=>i!==+p.assistIdx&&p[sk(i)])
 const formState=groups[active].forms
 const sn=i=>+db()[p[sk(i)]]?.SN
 const base=i=>[800101,800102].includes(sn(i))?800100:sn(i)
 const formKey=i=>server+'/'+sn(i)
 function choices(i){
  const id=base(i),options=cat.forms[id]||{}
  if(sn(i)===800101)return [['default','奥特瑙斯 · 0 Cost']]
  return Object.entries(options).filter(([k])=>id!==800100||(sn(i)===800102?['800190','800210'].includes(k):!['800190','800210'].includes(k))).map(([k,n])=>[k,id===4000100?(k==='default'?'一、二破':k==='asc3'?'三破':n):n+(id===800100?(sn(i)===800102?' · 16 Cost':' · 0 Cost'):'')]).sort(([a],[b])=>a==='default'?-1:b==='default'?1:a.localeCompare(b))
 }
 function form(i){
  const options=choices(i),saved=formState[formKey(i)]
  return options.some(([k])=>k===saved)?saved:sn(i)===800102?'800190':'default'
 }
 function bondPortrait(i){
  const options=choices(i)
  let extra=options.length>1&&cfg.lock?sel(options,form(i),v=>{formState[formKey(i)]=v;bondResults=null;render()}):options.length&&cfg.lock?'<small>'+esc(options[0][1])+'</small>':''
  return '<div class="bondPortrait" title="' +esc(name(i))+'">'+pic(db()[p[sk(i)]]?.pic)+'<div><strong>'+esc(p[sk(i)])+'</strong>'+extra+'</div></div>'
 }
 function bbcName(id,k){
  if(id!==800100)return byId.get(id)
  if(['800190','800210'].includes(k))return byId.get(800102)
  if(k==='default'&&owned.some(i=>sn(i)===800101))return byId.get(800101)
  return byId.get(800100)
 }
 function describeForm(id,k){
  if(id===4000100)return k==='asc3'?' · 三破':' · 一、二破'
  return k==='default'?'':' · '+(cat.forms[id]?.[k]||k)
 }
 const key=JSON.stringify([server,active,slots.map(i=>p[sk(i)]),p.assistIdx,cfg,owned.map(form)])
 function choose(k,title,dict,max){
  const ids=new Set(cfg[k])
  function draw(){
   modal(title,'<div class="row"><input id="bondFind" placeholder="搜索名称或编号">'+btn('清空',()=>{ids.clear();draw()})+btn('确定',()=>{closeModal();set(k,[...ids])},'gold')+'</div><div class="bondChoices">'+Object.entries(dict).map(([id,n])=>'<label><input type="checkbox" value="'+id+'" '+(ids.has(+id)?'checked':'')+'>'+esc(n)+'</label>').join('')+'</div>')
   $('#bondFind').oninput=e=>all('.bondChoices label').forEach(l=>l.hidden=!(l.textContent+l.firstChild.value).toLowerCase().includes(e.target.value.trim().toLowerCase()))
   $('.bondChoices').onchange=e=>{let x=e.target;if(x.checked&&ids.size>=max){x.checked=false;return plusAlert('最多选择 '+max+' 项')}x.checked?ids.add(+x.value):ids.delete(+x.value)}
  }
  draw()
 }
 const selectors=[['Must','必选从者',cat.names,5],['NoFriends','排除助战礼装',cat.equips,50],['Exclude','排除从者',cat.names,500],['Full','已满绊',cat.names,20],['Selected','必带礼装',cat.equips,10],['Without','排除礼装',cat.equips,50],['Friends','锁定助战礼装',cat.equips,1],['Event','活动',cat.events,5]]
 async function calculate(){
  if(bondJob)return
  const locked=cfg.lock?owned.filter(i=>!cfg.Exclude.includes(base(i))):[]
  const Include=locked.map(base),Forms=locked.map(form)
  for(const id of cfg.Must)if(!Include.includes(id)){Include.push(id);Forms.push(cfg.PinnedForms[id]||'default')}
  if(Include.length>5)return plusAlert('锁定和必选从者合计最多 5 位')
  if(cfg.Friends.some(id=>cfg.NoFriends.includes(id)))return plusAlert('助战礼装同时设置了必选和排除')
  if(new Set(Include).size!==Include.length)return plusAlert('同一从者的不同形态只能选择一个，助战除外')
  if(Include.some(id=>!cat.names[id]))return plusAlert('有从者未收录，请核对区服或取消锁定')
  if(Include.some(id=>cfg.Exclude.includes(id))||cfg.Selected.some(id=>cfg.Without.includes(id)))return plusAlert('必选与排除条件重复，请检查')
  if(cfg.CE>5+cfg.Crown)return plusAlert('5 名己方从者与 '+cfg.Crown+' 个冠位最多可带 '+(5+cfg.Crown)+' 张羁绊礼装')
  if(cfg.Friends.length>cfg.Support||cfg.Selected.length>cfg.CE)return plusAlert('锁定的礼装数超过可用数量')
  bondJob=true;bondResults=null;render()
  try{
   const result=await bondAPI('run',{...cfg,Include,Forms,Server:server})
   bondResults={...result,key}
  }catch(e){pluginFault('本地羁绊计算失败',e)}
  finally{bondJob=false;if(tab===5)render()}
 }
 async function apply(team,mode){
  if(live?.running||live?.stopping)return plusAlert('请停止任务后再更改配队')
  const ids=team.Servants.slice(),next=clone(p),idx=+p.assistIdx,prior=p,slot=groups.findIndex(g=>!g)
  if(mode===1&&slot<0)return plusAlert('临时配队已满，请先腾出一个位置')
  const variant=id=>team.DiffChoice[team.Servants.indexOf(id)]
  const resolved=id=>bbcName(id,variant(id))
  if(ids.some(id=>!resolved(id)))return plusAlert('BBC 未收录推荐角色或形态，请先更新角色库')
  if(mode===0&&owned.some(i=>!ids.includes(base(i))||resolved(base(i))!==p[sk(i)]||variant(base(i))!==form(i)))return plusAlert('推荐结果缺少当前成员，请锁定现有从者重新计算')
  if(mode!==0){clearTeam(next);next.assistIdx=idx;next[sk(idx)]=p[sk(idx)];next.assistEquip=clone(p.assistEquip||[null,null,null]);next.assistTags=clone(p.assistTags||[])}
  for(const i of owned){
   let n=ids.indexOf(base(i))
   if(n>=0){next[sk(i)]=resolved(ids[n]);ids.splice(n,1)}
  }
  if(ids.some(id=>!byId.has(id)))return plusAlert('BBC 未收录 '+ids.filter(id=>!byId.has(id)).map(id=>cat.names[id]).join('、')+'，未更改配队')
  for(const i of slots)if(i!==idx&&!next[sk(i)]&&ids.length)next[sk(i)]=resolved(ids.shift())
  let ce=team.SupportCraftEssences?.[0]?.id,match=ce&&bondLink(ce,cat.equips[ce])
  if(match){
   if(grand30(next))next.assistEquip[0]=[match]
   else next.assistEquip=[match,null,null]
   if(next.assistMode==='不识别')next.assistMode='仅礼装'
   if(next.assistMode==='仅从者')next.assistMode='从者礼装'
  }
  if(mode===2&&!await plusConfirm('替换当前配队将清空原战斗操作，保留助战位。确认替换？'))return
  if(p!==prior||live?.running||live?.stopping)return
  const forms=mode===0?{...formState}:{}
  for(const id of team.Servants)forms[server+'/'+db()[resolved(id)].SN]=variant(id)
  tab=0
  if(mode===1){snapshot();groups[slot]={forms,title:'羁绊方案 '+(slot+1),source,p:next,w:1,t:0,hist:[],dirty:true};restore(slot)}
  else{groups[active].forms=forms;if(mode===2){cdCuts={};w=1;firePlans.delete(p)}change(()=>{Object.keys(p).forEach(k=>delete p[k]);Object.assign(p,next)})}
  if(ce&&!match)plusAlert('已应用从者。助战礼装未匹配，保留原设置。')
 }
 function quick47(id,yes,no,variant){
  function pick(k,other){
   if(bondJob)return
   const on=cfg[k].includes(id)
   if(!on&&k==='Must'&&new Set([...(cfg.lock?owned.map(base).filter(x=>!cfg.Exclude.includes(x)):[]),...cfg.Must,id]).size>5)return plusAlert('已锁定 5 名从者，请先取消一个锁定')
   if(!on&&k==='Selected'&&cfg.Selected.length>=cfg.CE)return plusAlert('必带礼装数量已满')
   cfg[other]=cfg[other].filter(x=>x!==id)
   cfg[k]=on?cfg[k].filter(x=>x!==id):k==='Friends'?[id]:[...cfg[k],id]
   if(k==='Must'&&variant)cfg.PinnedForms[id]=variant
   set(k,cfg[k]);$('#bondStart47')?.click()
  }
  return '<span class="quick47">'+[[yes,no,'＋','必选'],[no,yes,'−','排除']].map(([k,o,n,l])=>btn(n,()=>pick(k,o),cfg[k].includes(id)?'on':'','title="'+(cfg[k].includes(id)?'取消':'')+l+'"')).join('')+'</span>'
 }
 function result(team,i){
  const ce=team.SupportCraftEssences?.[0]?.id,n=cat.equips[ce],match=ce&&bondLink(ce,n)
  const roster=slots.map(j=>j===+p.assistIdx?{support:true,name:p[sk(j)]}:null)
  const left=[]
  team.Servants.forEach((id,j)=>{
   const variant=team.DiffChoice[j],obj={id,variant,name:bbcName(id,variant)||cat.names[id],detail:describeForm(id,variant)}
   const keep=owned.find(pos=>base(pos)===id)
   if(keep!=null)roster[keep]=obj;else left.push(obj)
  })
  const portraits=roster.map(x=>{
   const r=x||left.shift()
   if(!r)return ''
   const txt=(r.name||'助战')+(r.detail||'')
   return '<span class="member43" title="'+esc(txt)+'">'+(pic(db()[r.name]?.pic)||'<small>'+esc((r.name||'助战').slice(0,3))+'</small>')+(r.support?'':quick47(r.id,'Must','Exclude',r.variant))+(r.support?'<img class="mark43" src="fp.png" alt="助战">':'')+(r.detail?'<b>'+esc(r.detail.slice(3))+'</b>':'')+'</span>'
  }).join('')
  const items=team.CraftEssences||[]
  const strip=items.map(o=>{const txt=cat.equips[o.id]||String(o.id);return '<span tabindex="0" class="strip43" aria-label="'+esc(txt)+'"><b>'+esc(txt)+'</b>'+pic('bond-icon/'+o.id,'ceImg43')+quick47(o.id,'Selected','Without')+'</span>'}).join('')
  const support=ce?'<span class="sup47" title="'+esc(n)+'">'+pic(D.equip[match]||'bond-icon/'+ce,'ceImg43')+quick47(ce,'Friends','NoFriends')+'</span><b class="name" title="'+esc(n)+'">'+esc(n)+'</b>'+sel([['','未匹配 · 保留原设置'],...Object.keys(D.equip)],match||'',x=>{localStorage.setItem('bond.map.'+ce,x||'-');render()}):'保留助战礼装'
  return '<section class="bondTeam"><div class="row top43"><h2>方案 0'+(i+1)+'</h2><em>+'+team.TotalBond.toLocaleString()+' 羁绊</em><small>COST '+team.TotalCost+' / '+cfg.Cost+'</small><i></i>'+['追加至当前配队','创建新配队','替换当前配队'].map((s,m)=>btn(s,()=>apply(team,m),m===0?'on':'')).join('')+'</div><div class="result43"><div class="roster43">'+portraits+'</div><div class="resultCE43"><div><small>己方</small><div class="strips43" style="--n:'+Math.max(1,items.length)+'">'+(strip||'无羁绊礼装')+'</div></div><div><small>助战</small>'+support+'</div></div></div></section>'
 }
 const more=selectors.map(([k,t,d,m])=>btn(t+(cfg[k].length?' · '+cfg[k].length:''),()=>choose(k,t,d,m),cfg[k].length?'on':'')).join('')

 return head+'<section class="opts43"><div class="row">'+num('可用 Cost',cfg.Cost,1,200,x=>set('Cost',x))+num('基础羁绊',cfg.Bond,1,99999,x=>set('Bond',x))+num('礼装数量',cfg.CE,0,10,x=>set('CE',x))+num('冠位数量',cfg.Crown,0,5,x=>set('Crown',x))+check('计入助战礼装',cfg.Support,x=>set('Support',+x))+btn(bondJob?'计算中…':'开始计算',calculate,'gold','id="bondStart47" '+(bondJob?'disabled':''))+'</div><div class="row">'+check('锁定当前己方从者',cfg.lock,x=>set('lock',x))+'<small>'+owned.length+' / 5</small>'+'</div><div class="bondLine" style="--members:'+Math.max(1,owned.length)+'">'+owned.map(i=>cfg.lock&&cfg.Exclude.includes(base(i))?'<span class="sub">已排除 · '+esc(name(i))+'</span>':bondPortrait(i)).join('')+'</div>'+'<div class="row">'+more+'</div>'+'<small data-note57>固定输出礼装请预扣 Cost 和槽位，游戏内需自行装备。</small></section>'+(bondResults?.key===key?(bondResults.teams?.length?'<div class="bar"><h2>推荐方案</h2>'+tip57('方案按总羁绊从高到低排序')+'</div>'+bondResults.teams.map(result).join(''):'<section>没有可用方案，请放宽条件。</section>'):'')
}

document.addEventListener('error',e=>{if(e.target.classList?.contains('ceImg43'))e.target.hidden=true},true)



