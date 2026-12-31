"""Only manage known BBC Plus diagnostic files. Never follow reparse points."""
from pathlib import Path
import os,re,time,json,sys,shutil,hashlib,tempfile,contextlib,msvcrt,datetime
MB=1024**2
PLUGIN=Path(__file__).resolve().parents[2]
BASE=Path(os.environ['LOCALAPPDATA'])/'BBCPlus'
PTR=BASE/'cache-path.txt'
CFG=BASE/'retention.json'
DEFAULT=PLUGIN/'Cache'
SESSION=re.compile(r'\d{8}-\d{6}-\d{3}')
REPORT=re.compile(r'(?:BBC-\d{8}-\d{6}-[0-9a-f]{8}|Plus-\d{8}-\d{6}-\d{3}-(?:[0-9a-f]{6}|fatal))\.(?:log|png)')
LIMITS=dict(reportHigh=(50,1,10240),reportLow=(30,0,10240),high=(1024,10,102400),low=(700,0,102400),ops=(50,1,10240),opsLow=(30,0,10240),minutes=(10,1,180),movie=(600,1,102400),files=(3,1,1000))
DAY=['dayLog','dayVideo','dayOps']
def safe(p):
 return not (p.lstat().st_file_attributes&0x400)
def check(p):
 if not p.is_absolute() or '..' in p.parts or not re.fullmatch('[A-Za-z]:',p.drive) or p==Path(p.anchor):raise ValueError('请选择本地文件夹')
 for q in (p,*p.parents):
  if os.path.lexists(q) and not safe(q):raise ValueError('不支持链接或目录联接')
 return p
def directory():
 path=check(Path(PTR.read_text('utf-8-sig').strip()) if PTR.exists() else DEFAULT)
 if path!=DEFAULT and path.name!='BBCPlusCache':raise ValueError('缓存目录无效')
 return path
def validated(c,strict=False):
 result={}
 for k,(v,a,b) in LIMITS.items():
  x=c.get(k)
  if type(x)!=int or not a<=x<=b:
   if strict:raise ValueError('数值超出范围 '+k)
   x=v
  result[k]=x
 for k,h in [('reportLow','reportHigh'),('low','high'),('opsLow','ops'),('movie','high')]:
  if result[k]>result[h]:
   if strict:raise ValueError('清理目标或单次录像不能超过上限')
   result[k]=result[h]
 for k in DAY:result[k]=c.get(k,c.get('daily',False)) is True
 result['daily']=any(result[k] for k in DAY)
 return result
def settings():
 try:
  c=json.loads(CFG.read_text('utf-8-sig'))
  if 'interval' in c and c.get('minutes')==120:c.pop('minutes')
  return validated(c)
 except (OSError,ValueError,AttributeError):return validated({})
def store(p,data):
 with tempfile.NamedTemporaryFile(dir=p.parent,delete=False) as f:
  f.write(data.encode());f.flush();os.fsync(f.fileno())
 os.replace(f.name,p)
@contextlib.contextmanager
def lock():
 BASE.mkdir(parents=True,exist_ok=True)
 with (BASE/'storage.lock').open('a+b') as f:
  f.seek(0);msvcrt.locking(f.fileno(),msvcrt.LK_LOCK,1)
  try:yield
  finally:f.seek(0);msvcrt.locking(f.fileno(),msvcrt.LK_UNLCK,1)
def groups(d):
 result=[[],[],[]]
 logs={}
 for p in d.iterdir():
  if not safe(p):continue
  if p.is_file():
   if REPORT.fullmatch(p.name):logs.setdefault(p.stem,[]).append(p)
   elif p.name in ('settle-timing.log','settle-timing.previous.log'):result[2].append([p])
  elif p.name=='Replay' and p.is_dir():
   for folder in p.iterdir():
    if not SESSION.fullmatch(folder.name) or not safe(folder) or not folder.is_dir():continue
    ops=[]
    for file in folder.iterdir():
     if not safe(file) or not file.is_file():continue
     if re.fullmatch(r'game-\d{3,}\.mp4',file.name):result[1].append([file])
     elif file.name in ('bbc.jsonl','nav.jsonl','ui.jsonl','timeline.jsonl'):ops.append(file)
     elif re.fullmatch(r'(?:bbc|nav|ui|timeline)-[0-9]{3,}\.jsonl',file.name):result[2].append([file])
    if ops:result[2].append(ops)
 result[0]=list(logs.values())
 return result
def active_folder():
 flag=BASE/'link/replay-active'
 if flag.exists():return Path(flag.read_text('utf-8-sig').strip())
def sweep(d,c,clear=-1,daily=False,active=None,closed=False):
 now=datetime.date.today()
 active=active or active_folder()
 for i,(items,h,l) in enumerate(zip(groups(d),['reportHigh','high','ops'],['reportLow','low','opsLow'])):
  if clear!=-1 and clear not in (i,3):continue
  entries=sorted((max(p.stat().st_mtime_ns for p in g),g,sum(p.stat().st_size for p in g)) for g in items)
  size=sum(e[2] for e in entries)
  count=len(entries)
  target=c[l]*MB if size>c[h]*MB else size
  for stamp,g,n in entries:
   if g[0].parent==active and not (closed and (i==1 or i==2 and '-' in g[0].name)):continue
   if not (clear in (i,3) or daily and c[DAY[i]] and datetime.date.fromtimestamp(stamp/1e9)<now or size>target or i==1 and count>c['files']):continue
   if max(p.stat().st_mtime_ns for p in g)!=stamp:continue
   for p in g:
    if safe(p):p.unlink()
   size-=n;count-=1
 root=d/'Replay'
 if root.is_dir() and safe(root):
  for folder in root.iterdir():
   if folder==active or not SESSION.fullmatch(folder.name) or not safe(folder) or not folder.is_dir():continue
   if all(p.name=='stop' and safe(p) and p.is_file() for p in folder.iterdir()):
    (folder/'stop').unlink(missing_ok=True)
    with contextlib.suppress(OSError):folder.rmdir()
def maintain(active=None,closed=False):
 try:
  with lock():sweep(directory(),settings(),active=active,closed=closed)
 except (OSError,ValueError):pass
def files(root):
 if not root.exists():return
 check(root)
 for p in root.iterdir():
  if not safe(p):raise ValueError('目录包含链接，已停止迁移')
  if p.is_dir():yield from files(p)
  else:yield p
def digest(path):
 with path.open('rb') as f:return hashlib.file_digest(f,'sha256').digest()
def move(src,dst):
 check(src);check(dst)
 if src==dst:return
 if src in dst.parents or dst in src.parents or os.path.lexists(dst):raise ValueError('目标目录已存在或与原目录重叠，请选择其他位置')
 before={p.relative_to(src):digest(p) for p in files(src)}
 dst.parent.mkdir(parents=True,exist_ok=True)
 same=src.drive==dst.drive
 if same:src.rename(dst)
 else:
  shutil.copytree(src,dst)
  if any(digest(dst/k)!=v for k,v in before.items()) or {p.relative_to(src):digest(p) for p in files(src)}!=before:raise ValueError('迁移校验失败，原目录已保留')
 try:store(PTR,str(dst))
 except Exception:
  if same:dst.rename(src)
  raise
 if not same:
  for k,v in before.items():
   if digest(src/k)==v:(src/k).unlink()
  for sub in sorted(src.rglob('*'),reverse=True):
   if sub.is_dir() and safe(sub):
    with contextlib.suppress(OSError):sub.rmdir()
  src.rmdir()
def usage(root):
 if not root.exists() or not safe(root):return 0
 if root.is_file():return root.stat().st_size
 return sum(usage(p) for p in root.iterdir())
def command(q):
 with lock():
  d=directory()
  if q.get('action')=='startup':
   flag=BASE/'link/replay-active'
   if flag.exists():
    prior=active_folder()
    if prior.parent==d/'Replay' and SESSION.fullmatch(prior.name) and prior.is_dir() and safe(prior):
     (prior/'stop').touch(exist_ok=True)
    flag.unlink()
  legacy=BASE/'Diagnostics'
  if not PTR.exists() and legacy.exists() and safe(legacy) and not active_folder():
   d.mkdir(parents=True,exist_ok=True)
   for group in groups(legacy):
    for item in group:
     for src in item:
      dst=d/src.relative_to(legacy)
      check(dst)
      dst.parent.mkdir(parents=True,exist_ok=True)
      if not dst.exists():shutil.copy2(src,dst)
      if digest(src)!=digest(dst):raise ValueError('旧缓存校验失败')
   for group in groups(legacy):
    for item in group:
     for src in item:
      dst=d/src.relative_to(legacy)
      if dst.is_file() and digest(src)==digest(dst):src.unlink()
  d.mkdir(parents=True,exist_ok=True)
  if not PTR.exists():store(PTR,str(d))
  if q.get('action')=='startup':
   for name in ('settle-timing.log','settle-timing.previous.log'):
    src=Path(__file__).parent/name
    if src.is_file() and safe(src) and not (d/name).exists():shutil.move(src,d/name)
  action=q.get('action','read')
  if action=='save':store(CFG,json.dumps(validated(q['cfg'],True)))
  c=settings()
  if action in ('move','reset','clear'):
   if active_folder():raise ValueError('录制尚未结束')
   if action=='clear':
    if q['kind'] not in range(4):raise ValueError('分类无效')
    sweep(d,c,q['kind'])
   else:
    dst=DEFAULT if action=='reset' else check(Path(q['path']))/'BBCPlusCache'
    for protected in [PLUGIN,BASE,PLUGIN.parent/'assets',PLUGIN.parent/'settings',PLUGIN.parent/'strategy']:
     if (protected==dst or protected in dst.parents) and dst!=DEFAULT:raise ValueError('请选择独立的数据目录')
    move(d,dst);d=dst
  if action in ('startup','daily','finish'):
   sweep(d,c,daily=action!='finish')
   return {}
  sizes=[sum(p.stat().st_size for g in items for p in g) for items in groups(d)]
  required=sum(usage(p) for p in [PLUGIN.parent/'assets',PLUGIN.parent/'settings',PLUGIN.parent/'strategy',PLUGIN/'Bond',PLUGIN/'weekly',CFG,BASE/'WebView'/'EBWebView'/'Default'/'Local Storage',*PLUGIN.parent.glob('*.json')])
  return dict(cfg=c,sizes=[required]+sizes,path=str(d))
if __name__=='__main__':
 try:print(json.dumps(command(json.load(sys.stdin))))
 except Exception as e:print(json.dumps(dict(error=str(e))))
