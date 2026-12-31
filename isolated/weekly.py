import sys,threading,time,re,json
from pathlib import Path
d=Path(__file__).resolve().parent
sys.path.append(str(d.parent/'ocrweek'))
import navigation as n,live
import cv2 as cv,numpy as np
ref=n.read(d/'weekly-ref.jpg',1)
stop=threading.Event()
def check(a,r,x,y,w,h):
 return n.match(a[y-5:y+h+5,x-5:x+w+5],r[y:y+h,x:x+w])[0]
def board(a):return check(a,ref,1001,8,185,53)>.82 and check(a,ref,566,108,78,43)>.53
def weekly(a):return board(a) and check(a,ref,683,115,88,37)>.8 and a[123,691,0]>210 and int(a[123,691,0])-int(a[123,691,2])>48
def require(ok,msg):
 if not ok:raise ValueError(msg)
def snap(t=.6):
 time.sleep(t);return live.snap()
def enter():
 live.adb('connect');a=snap(.05)
 if not board(a):
  if not n.terminal(a) or n.menu(a):
   a=n.finish_terminal(a,stop)
  require(n.at(a,'terminal',464,606,56,48)>.62,'未确认任务板')
  live.tap(496,626,stop)
  a=n.wait_state(stop,board,'未确认御主任务')
 if not weekly(a):
  live.tap(728,134,stop);a=n.wait_state(stop,weekly,'未确认周常页签')
 if a[490:519,556:583].mean()<130:
  live.tap(185,153,stop);a=snap()
 require(weekly(a) and check(a,ref,924,187,75,26)>.8,'请在周常页选择全部')
 return a
def scroll(a,dy):
 require(weekly(a),'已离开周常页')
 y=275 if dy>0 else 610
 n.drag((796,y),(796,y+dy),stop)
 b=snap(.8)
 require(weekly(b),'未确认周常列表')
 return b
def capture():
 a=enter()
 for _ in range(4):
  if a[255:278,1179:1191].mean()>200:break
  a=scroll(a,320)
 require(a[255:278,1179:1191].mean()>200,'未到列表顶部')
 frames=[a]
 for i in range(7):
  if a[585:598,1179:1191].mean()>200:break
  a=scroll(a,-205);frames.append(a)
 require(a[585:598,1179:1191].mean()>200,'未到列表底部')
 return frames
def read_tasks(frames):
 from rapidocr_onnxruntime import RapidOCR
 ocr=RapidOCR(intra_op_num_threads=2,inter_op_num_threads=1)
 tasks=[]
 for a in frames:
  results=ocr(cv.resize(a[229:673,565:1020],None,fx=2,fy=2),use_cls=False)[0] or []
  words=[(np.mean(box,axis=0)/2,t.replace(' ','')) for box,t,_ in results]
  rows=[]
  for (x,y),text in words:
   if x>90 or '进行度' not in text or not 65<y<411:continue
   label=''.join(t for (u,v),t in words if y-60<v<y-13 and '已完成' not in t and u<335)
   done=any('完成' in t and (abs(v-y+75)<9 or abs(v-y-25)<10) for (u,v),t in words)
   nums=next((re.search(r'(\d+)/(\d+)',t) for (u,v),t in words if u<85 and abs(v-y-25)<11 and '/' in t),None)
   if not label or not nums:continue
   now,total=map(int,nums.groups())
   require(0<=now<=total and total>0,'任务数字异常')
   label=label.replace('「','【').replace('」','】')
   rows.append(dict(name=label,now=total if done else now,total=total,done=done or now==total))
  from difflib import SequenceMatcher
  def same(a,b):return a['total']==b['total'] and SequenceMatcher(None,a['name'],b['name']).ratio()>.8
  overlap=max([0]+[k for k in range(1,min(len(rows),len(tasks))+1) if all(same(i,j) for i,j in zip(tasks[-k:],rows[:k]))])
  tasks.extend(rows[overlap:])
 return tasks


def practice():
 import moonplan,secrets
 rows=moonplan.parse((d/'moon.raw').read_text('utf8'))
 chapters=json.loads((d/'chapters.json').read_text('utf8'))
 daily=secrets.choice([r for r in rows if r[0]=='每日任务' and '宝物库' in r[4] and '初级' in r[4] and r[6]==10])
 c=chapters[0]
 spots={t['name'] for t in c['spots'] if t['refs']}
 options=[r for r in rows if r[0]==c['name'] and r[2] in spots and 0<r[6]<=5 and r[4]]
 require(options,'低 AP 关卡不足')
 row=secrets.choice(options)
 routes=[dict(chapter=row[0],spot=row[2],quest=row[4],ap=row[6],runs=1,gains='第一关出击 1 次后换关'),
         dict(chapter='每日任务',spot='迦勒底之门',quest=daily[4],ap=10,runs=1,gains='每日任务出击一次')]
 def quest(name,count):
  hits=[r for r in rows if r[4]==name]
  require(len(hits)==1,'关卡库缺失或重名：'+name)
  h=hits[0]
  return dict(chapter=h[0],spot=h[2],quest=h[4],runs=count,ap=h[6],gains='每日任务' if h[0]=='每日任务' else '自由关卡')
 def plan(label,items):
  return dict(label=label,routes=items,runs=sum(q['runs'] for q in items),ap=sum(q['runs']*q['ap'] for q in items))
 seed='每日替换 搜集种火<杀·枪篇> 初级'
 plans={'ap':plan('图一 · 三关',[quest(x,1) for x in ('太古之森','美酒，干杯','阵地建造')]),
        'runs':plan('图二 · 种火与自由本',[quest(seed,4),quest('大桥',2),quest('毗邻地中海',2),quest('鲜红港口',1)]),
        'qp':plan('原路线 · 冬木与 QP',routes)}
 for i,cls in enumerate('剑弓枪骑术杀狂'):
  plans['train'+str(i)]=plan('冬木 + 初级种火 + '+cls+'之修炼场初级',[dict(routes[0]),quest(seed,1),quest('每日替换 '+cls+'之修炼场 初级',1)])
 tasks=[]
 status='随机跨章实战测试'
 data=dict(tasks=tasks,status=status,plans=plans,stamp=secrets.token_hex(12),created=time.time())
 cache=d/'week-current.json'
 temp=cache.with_suffix('.tmp');temp.write_text(json.dumps(data),'utf8');temp.replace(cache)
 return data
def dispatch():
 if len(sys.argv)==1:return practice()
 import route
 if sys.argv[1]=='retry':return dict(retried=route.retry_start(sys.argv[2],sys.argv[3]))
 data=json.loads((d/'week-current.json').read_text('utf8'))
 interval=int(sys.argv.pop())
 require(interval in (50,75,100,150,200,300,500),'截图间隔无效')
 n.poll_interval=interval/1000
 stamp,mode,index=sys.argv[1:4]
 require(stamp==data['stamp'] and 0<=time.time()-data['created']<3600,'方案已过期，请重读')
 q=data['plans'][mode]['routes'][int(index)]
 if sys.argv[4:]==['settle']:
  route.settle()
  return dict(settled=True)
 apple=bool(route.select_quest(q))
 return dict(ready=True,runs=q['runs'],applePanel=apple)
if __name__=='__main__':
 try:
  result=dispatch()
 except Exception as e:
  result=dict(error=str(e) or type(e).__name__)
 print('WEEK_RESULT='+json.dumps(result,ensure_ascii=True),flush=True)
