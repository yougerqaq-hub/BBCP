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
 time.sleep(t);live.focus();return live.snap()
def enter():
 live.adb('connect');a=snap(.05)
 if not board(a):
  if not n.terminal(a) or n.menu(a):
   if not n.menu(a):
    require(n.at(a,'terminal',1047,589,132,42)>.78,'请回到有菜单的游戏页面或御主任务')
    live.tap(1110,611,stop)
   a=n.wait_state(stop,n.selected,'未确认菜单')
   live.tap(*((1110,443) if n.selected(a)=='终端' else (125,559)),stop)
   a=n.wait_state(stop,lambda f:n.terminal(f) and not n.menu(f),'未返回终端')
  require(n.at(a,'terminal',464,606,56,48)>.62,'未确认任务板')
  live.tap(496,626,stop)
  a=n.wait_state(stop,board,'未确认御主任务')
 if not weekly(a):
  live.tap(728,134,stop);a=n.wait_state(stop,weekly,'未确认周常页签')
 if a[490:519,556:583].mean()<130:
  live.tap(185,153,stop);a=n.wait_state(stop,lambda im:weekly(im) and check(im,ref,924,187,75,26)>.8,'未确认全部任务')
 require(weekly(a) and check(a,ref,924,187,75,26)>.8,'请在周常页选择全部')
 return a
def scroll(a,dy):
 require(weekly(a),'已离开周常页')
 y=275 if dy>0 else 610
 n.drag((796,y),(796,y+dy),stop)
 last=snap(.15)
 for _ in range(40):
  b=snap(min(.1,n.poll_interval))
  if weekly(b) and weekly(last) and cv.absdiff(last[220:596,608:1050],b[220:596,608:1050]).mean()<2:break
  last=b
 else:raise ValueError('周常列表未稳定，请重新读取')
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


def calculate(frames):
 import moonplan
 tasks=read_tasks(frames)
 groups=[t for t in tasks if '御主任务' in t['name']]
 require(len(groups)==1 and groups[0]['total']==len(tasks)-1 and len(tasks)>=7,'读取不完整，请确认全部任务可见后重试')
 require(groups[0]['now']==sum(t['done'] for t in tasks if t is not groups[0]),'完成标签与任务进度不一致，请重新读取')
 rows,status=moonplan.load()
 import secrets
 plans={k:moonplan.plan(tasks,rows,k) for k in ('ap','runs')}
 data=dict(tasks=tasks,status=status,plans=plans,stamp=secrets.token_hex(12),created=time.time())
 cache=d/'week-current.json'
 temp=cache.with_suffix('.tmp');temp.write_text(json.dumps(data),'utf8');temp.replace(cache)
 return data
def dispatch():
 if len(sys.argv)==1:return calculate(capture())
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
