from weekly import *
import maptest as m
import daily
def gate(a):
 if not m.closed(a):return False
 score=n.at(a,'gate-list',950,6,240,59)
 return score>.8 or (score>.52 and n.match(a[86:554,610:1140],n.pic('gate-list')[334:381,850:1030])[0]>.90)
daily_title=n.read(d/'daily-title.png',1)
def daily_page(a):
 return m.closed(a) and (n.at(a,'daily0',1004,6,185,57)>.8 or n.match(a[:70,975:],daily_title)[0]>.85)
def daily_hits(a,wanted,price):
 return daily.find_rows(a[80:654,718:1070],wanted,price)
def home():
 a=snap(.1)
 for _ in range(4):
  if n.terminal(a) and not n.menu(a):return a
  if board(a) or daily_page(a) or gate(a):
   live.tap(80,38,stop);a=snap(.9);continue
  return n.finish_terminal(a,stop)
 raise ValueError('请返回终端')
def main_spot(c,s):
 home()
 views=[m.picture(u) for u in dict.fromkeys(v[0] for t in c['spots'] for v in t['refs']) if m.path(u).exists()]
 def verify(im):return not n.menu(im) and any(m.same_map(im,r) for r in views)
 class Found(Exception):pass
 def scan(im,seen):
  hits=m.candidates(im,c,target=s['id'])
  if not hits:hits=m.candidates(im,c)
  seen.update(t['id'] for t in c['spots'] if t!=s)
  if s['id'] not in hits and hits and c['id']!=311:
   plan=n.plan_drag(c,hits,seen)
   if plan and plan[2]<0 and m.bottom_block(600-plan[1],305-plan[2]):
    x,y=m.clear_spot(im,c,s['id'],600-plan[1],305-plan[2],stop,verify)
    live.tap(x,y,stop)
    raise Found
  if s['id'] in hits:
   _,x,y,_=hits[s['id']]
   for _ in range(24):
    new=snap(.24)
    h=m.candidates(new,c,target=s['id']).get(s['id']) if verify(new) else None
    if not h:continue
    if abs(x-h[1])+abs(y-h[2])<=4:break
    x,y=h[1:3]
   else:raise ValueError('等待地图地点稳定超时')
   x,y=m.clear_spot(new,c,s['id'],h[1],h[2],stop,verify)
   live.tap(x,y,stop)
   raise Found
  return hits
 try:n.explore(c,stop,lambda *args:None,verify,m.closed,scan)
 except Found:return n.wait_state(stop,m.closed,'地点未打开')
 raise ValueError('未找到地点')


def settled_list(page,delay=.45):
 fast=page in (daily_page,gate,n.terminal)
 if fast:delay=min(delay,.08)
 deadline=time.monotonic()+9
 last=None
 since=None
 while fast or time.monotonic()<deadline:
  if stop.is_set():raise InterruptedError('已停止')
  a=snap(delay)
  delay=.04 if fast else max(.1,n.poll_interval)
  if not page(a):
   last=None
   continue
  # Ignore the animated servant and use the list text and scrollbar.
  region=a[98:545,725:1060]
  bar=a[95:550,1174:1192]
  if last is None or cv.absdiff(last[0],region).mean()>3 or cv.absdiff(last[1],bar).mean()>4:
   last=(region,bar)
   since=time.monotonic()
  elif time.monotonic()-since>=(.08 if fast else .32):return a
 raise ValueError('等待列表动画结束超时，未点击')

def open_daily():
 a=snap(.07)
 if daily_page(a):return settled_list(daily_page)
 if not gate(a):a=home()
 for page,templ,xy,check_page in [(n.terminal,'gate-home',(735,303,179,59),gate),(gate,'gate-list',(850,334,180,47),daily_page)]:
  if check_page(a):continue
  x,y,w,h=xy
  def find(b):return n.match(b[86:554,610:1140],n.pic(templ)[y:y+h,x:x+w])
  for _ in range(7):
   a=settled_list(page)
   score,u,v=find(a)
   if score>.78:
    b=snap(.055)
    if not page(b):continue
    score2,u2,v2=find(b)
    if score2<=.78 or abs(u2-u)+abs(v2-v)>3:continue
    live.tap(610+u2,86+v2,stop)
    a=settled_list(check_page,.65)
    break
   n.drag((860,162),(860,493),stop)
  else:raise ValueError('未找到稳定的迦勒底之门或每日任务入口')
 return a

GROUPS=['种火'+v for v in ('剑骑','弓术','枪杀','骑剑','术弓','杀枪','随机')]+[v+'修炼' for v in '剑弓枪骑术杀狂']+['QP']
def rank_daily(k):
 if not k or k[:-2] not in GROUPS:return None
 return GROUPS.index(k[:-2])*5+['初级','中级','上级','超级','极级'].index(k[-2:])

def color_direction(a,wanted):
 if not wanted:return 0
 target=0 if wanted.startswith('种火') else 2 if wanted.startswith('QP') else 1
 # Count colored rows on the left edge of the cards, away from text and event badges.
 b,g,r=cv.split(a[92:575,705:720].astype(np.int16))
 masks=((r>95)&(r-g>48)&(g-b<55),(g>85)&(g-r>4)&(g-b>42),(r>145)&(r-g>23)&(g-b>65))
 counts=[int(((mask.sum(axis=1))>=8).sum()) for mask in masks]
 if counts[target]>=6 or max(counts)<55:return 0
 visible=[i for i,v in enumerate(counts) if v>=15]
 if min(visible)>target:return 1
 if max(visible)<target:return -1
 return 0

def scroll_thumb(a):
 # White scrollbar grip, independent of moving card banners.
 mask=(a[88:552,1179:1186].mean(axis=(1,2))>207).astype(np.int8)
 edges=np.diff(np.r_[0,mask,0])
 spans=[(x,y) for x,y in zip(np.where(edges==1)[0],np.where(edges==-1)[0]) if y-x>=15]
 if len(spans)!=1:return None
 x,y=spans[0]
 return (int(x),int(y))

def daily_direction(target,levels,fast,bar):
 if fast:return fast
 if target is not None and levels:
  same=[x for x in levels if x[0]//5==target//5]
  nearest=min(same or levels,key=lambda x:abs(x[0]-target))
  if target!=nearest[0]:return 1 if target<nearest[0] else -1
  return 1 if nearest[1]<250 else -1
 if bar:return 1 if sum(bar)>464 else -1
 return -1

def seek_daily(wanted=None,price=None,full=False):
 import daily_cards
 a=open_daily()
 target=rank_daily(wanted)
 found=set()
 direction=None
 visited=set()
 # Use order only for the first decision. Sweep steadily even if groups are absent.
 for _ in range(130):
  bar=scroll_thumb(a)
  fast=color_direction(a,wanted)
  levels=[]
  if fast:items=[]
  elif target is None:items=list(daily.title_rows(a[80:654,718:1070]))
  else:
   items,levels=daily_cards.scan(a,target,GROUPS)
   if not items and not levels:
    items=list(daily.title_rows(a[80:654,718:1070]))
  retry=False
  for title,y in items:
   k=daily.key(title)
   if not k:continue
   found.add(k)
   rank=rank_daily(k)
   if rank is not None:levels.append((rank,y))
   if not wanted or k!=wanted:continue
   if not any(55<=j-y<=84 and re.fullmatch(r'AP[0-9]+',line) and int(line[2:]) in (price,price//2) for line,j in items):continue
   pos=y+80
   b=settled_list(daily_page,.05)
   if all(cv.absdiff(a[cy-10:cy+11,720:right],b[cy-10:cy+11,720:right]).mean()<2 for cy,right in ((pos,1065),(pos+69,816))):return 840,pos
   a=b
   retry=True
   break
  if retry:continue
  if direction is None:direction=daily_direction(target,levels,fast,bar)
  if bar and (bar[0]<=7 if direction>0 else bar[1]>=457):
   visited.add(direction)
   if len(visited)==2:break
   direction=-direction
  step=385 if fast else 300
  same=[v for v,_ in levels if target is not None and v//5==target//5]
  if same:
   gap=min(abs(v-target) for v in same)
   step=min(410,max(125,176*gap))
  for attempt in range(2):
   y=125 if direction>0 else 540
   n.drag((875,y),(875,y+direction*step),stop,duration=350 if fast else 480)
   b=settled_list(daily_page,.18)
   after=scroll_thumb(b)
   if bar and after:
    if abs(sum(bar)-sum(after))>=4:break
   elif cv.absdiff(a[110:545,729:1040],b[110:545,729:1040]).mean()>4:break
  else:
   visited.add(direction)
   if len(visited)==2:break
   direction=-direction
  a=b
 if wanted:raise ValueError('未确认 '+wanted+' 的名称、难度和 AP，请检查今日开放情况。未选择其他关卡')
 require(found,'未识别到每日任务')
 return found
def words(a):
 return [(str(t).replace(' ',''),int(np.mean(b,axis=0)[1]/2)) for b,t,v in daily.engine()(cv.resize(a,None,fx=2,fy=2),use_cls=False)[0] or [] if v>.72]
def quest_y(a,q):
 require(m.closed(a),'关卡列表未打开')
 # Confirm one Free Quest row and a full-height scrollbar after location verification.
 if n.at(a,'quest',621,142,77,78)>.80 and n.at(a,'quest',1165,92,31,460)>.84:
  return 185
 items=words(a[85:620,721:1030])
 for title,y in items:
  if title==q['quest'].replace(' ','') and any(53<j-y<87 and re.fullmatch(r'AP(\d+)',t) and daily.matches_ap(a,j+40,int(t[2:]),q['ap']) for t,j in items):
   return y+85
 raise ValueError('未确认关卡名及 AP：'+q['quest'])
def prepare(q):
 live.adb('connect')
 if q['chapter']=='每日任务':
  target=daily.key(q['quest'])
  require(target,'无法确认每日任务名称或难度')
  return seek_daily(target,q['ap'])
 for c in m.maps:
  if not(q['chapter'] in c['name'] or '下总国' in c['name'] and '下总国' in q['chapter']):continue
  for s in c['spots']:
   if s['name']==q['spot']:
    a=main_spot(c,s)
    for _ in range(4):
     a=settled_list(m.closed)
     y=quest_y(a,q)
     fresh=snap(max(.15,n.poll_interval))
     if m.closed(fresh) and m.corr(fresh[y-28:y+29,707:1045],a[y-24:y+25,711:1041])>.94:return 830,y
    raise ValueError('等待关卡列表稳定超时')
 raise ValueError('本机关卡库缺少该地点')
def apple_panel(a):
 gray=cv.cvtColor(a,cv.COLOR_BGR2GRAY)
 def found(name,area):
  raw=n.read(d.parents[2]/'assets'/'battle'/'CH'/(name+'.png'))
  return any(n.match(area,cv.resize(raw,None,fx=z,fy=z,interpolation=cv.INTER_AREA))[0]>.79 for z in (.626,.60,.65))
 return found('apple_close',gray[490:665,330:870]) and (any(found(k,gray[90:550,130:900]) for k in ('gold','silver','copper')) or any(re.search('体力恢复|恢复体力|黄金果实|白银果实|青铜果实|赤铜果实|体力不足',t) for t,_ in words(a[40:550,150:1060])))

def select_quest(q):
 x,y=prepare(q)
 live.tap(x,y,stop)
 for _ in range(8):
  a=snap(.65)
  if apple_panel(a) and apple_panel(snap(.12)):return True
  if any('选择助战' in t or '助战选择' in t for t,_ in words(a[:86,710:])):return
 raise ValueError('未确认助战选择页，未启动战斗')


def loot_fast(a):
 return n.at(a,'loot-ref',982,579,108,42)>.86 and any(n.at(a,f,114,31,211,36)>.82 for f in ('loot-device','loot-ref'))
def loot_page(a):
 if loot_fast(a):return True
 return (any('获得的战利' in t for t,_ in words(a[15:85,60:480]))
         and any(t in ('下一步','下步') and 30<y<75 for t,y in words(a[550:650,860:])))

def repeat_dialog(a):
 if not all(n.at(a,'settle-sample',*box)>.88 for box in ((370,523,93,46),(700,523,181,46))):return False
 if n.at(a,'settle-sample',435,88,320,35)>.88:return True
 return any('连续进行同一关卡' in t for t,_ in words(a[60:140,290:910]))

def settle():
 started=time.monotonic()
 def mark(stage):
  try:
   from retention import directory
   timing=directory()/'settle-timing.log'
   if timing.is_file() and timing.stat().st_size>=1024*1024:
    timing.replace(timing.with_name('settle-timing.previous.log'))
   with timing.open('a',encoding='utf8') as f:f.write('%s %.2fs %s\n'%(time.strftime('%H:%M:%S'),time.monotonic()-started,stage))
  except OSError:pass
 mark('开始结算')
 try:live.focus()
 except Exception:live.adb('connect')
 mark('设备检查完成')
 first=True
 declined=False
 attempts=0
 deadline=time.monotonic()+60
 next_ocr=time.monotonic()+1.5
 retry=0
 while time.monotonic()<deadline:
  a=snap(min(.05,n.poll_interval))
  if first:mark('收到首帧');first=False
  now=time.monotonic()
  if a[::12,::12].mean()<6:continue
  if not declined and (loot_fast(a) or (now>=next_ocr and n.at(a,'loot-ref',982,579,108,42)>.72 and loot_page(a))):
   if now>=retry and attempts<3:
    mark('已识别下一步')
    fresh=snap(.09)
    if loot_fast(fresh) or (n.at(fresh,'loot-ref',982,579,108,42)>.72 and loot_page(fresh)):
     mark('下一步复核通过，发送点击')
     live.tap(1040,600,stop)
     mark('已点下一步')
     attempts+=1
     retry=time.monotonic()+1.6
   continue
  if not declined and repeat_dialog(a):
   mark('已识别连续出击弹窗')
   fresh=snap(.12)
   if any(cv.absdiff(fresh[y,x],a[y,x]).mean()>=3 for y,x in ((slice(88,123),slice(435,755)),(slice(523,569),slice(370,463)),(slice(523,569),slice(700,881)))):continue
   mark('弹窗复核通过，发送点击')
   live.tap(414,546,stop)
   mark('已关闭连续出击')
   declined=True
   deadline=time.monotonic()+60
   continue
  if n.terminal(a) or daily_page(a) or gate(a):mark('返回地图或每日');return
  if m.closed(a):
   mark('返回关卡页')
   if n.at(a,'quest',621,142,77,78)>.76:return
   live.tap(80,38,stop)
   n.wait_state(stop,lambda b:not m.closed(b),'关卡列表未关闭')
   return
  if n.at(a,'terminal',1047,589,132,42)>.78:return
  if not declined and time.monotonic()>next_ocr and a[150:530,300:900].mean()>45:
   next_ocr=time.monotonic()+1.5
   items=words(a[60:160,270:930])
   if any(re.search('连续进行同一关卡|连续出击|继续挑战|再次挑战|再次出击|继续出击|连续战斗',t) for t,_ in items):
    result=daily.engine()(a[310:600,210:595],use_cls=False)[0] or []
    cancel=[np.mean(box,axis=0) for box,t,v in result if v>.85 and t.strip() in ('取消','否','不继续','结束')]
    if len(cancel)==1:
     x,y=cancel[0]
     live.tap(int(x)+210,int(y)+310,stop)
     declined=True
     deadline=time.monotonic()+60
 if attempts:raise ValueError(f'已点击下一步 {attempts} 次，未确认返回地图')
 raise ValueError('结算后未识别到地图或关卡列表，已暂停，未重复出击')


def start_button(im):
 gray=cv.cvtColor(im[470:665,855:1195],cv.COLOR_BGR2GRAY)
 best=(0,0,0)
 for name in ('start_battle','start_task'):
  raw=n.read(d.parents[2]/'assets'/'battle'/'CH'/(name+'.png'))
  for scale in (.625,.94,1,.75,.8,1.12):
   t=cv.resize(raw,None,fx=scale,fy=scale,interpolation=cv.INTER_AREA)
   best=max(best,n.match(gray,t))
 return (855+best[1],470+best[2]) if best[0]>.86 else None

def retry_start(token,page):
 import os
 status=Path(os.environ['LOCALAPPDATA'])/'BBCPlus/link/status'
 def valid():
  info=json.loads(status.read_text('utf8'))
  return (time.time()-status.stat().st_mtime<2 and info['token']==token and str(info['page'])==page
   and info['battle'] and not info['stopping'] and not info['prompt'] and info.get('phase')=='等待出击'
   and info.get('phaseSeconds',0)>=8 and info.get('remaining',0)>0)
 if not valid():return False
 live.adb('connect')
 first=start_button(snap(.05))
 if first and first==start_button(snap(.2)) and valid():
  live.tap(*first,stop)
  return True
 return False
