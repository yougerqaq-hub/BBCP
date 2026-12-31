import os,sys,time,json,traceback,shutil
from pathlib import Path
import cv2 as cv
import numpy as np
import live
from datetime import datetime

def run(folder,parent,source=None):
 folder=Path(folder)
 from retention import BASE,maintain,settings
 link=BASE/'link'
 offsets={}
 log=(folder/'timeline.jsonl').open('a',encoding='utf8',buffering=1)
 def emit(kind,**data):
  log.write(json.dumps(dict(time=round(time.time(),3),kind=kind,**data),ensure_ascii=False)+'\n')
 writer=None
 prev=None
 count=0
 missed=0
 part=0
 lastmove=None
 try:
  cfg=settings()
  paused=False
  marker=folder/'round'
  start=time.monotonic()
  emit('start')
  if source is None:
   import ctypes
   kernel=ctypes.WinDLL('kernel32')
   kernel.OpenProcess.restype=ctypes.c_void_p
   handle=ctypes.c_void_p(kernel.OpenProcess(0x100000,0,parent))
   if not handle.value:raise RuntimeError('host unavailable')
  while True:
   now=time.time()
   if source is None and kernel.WaitForSingleObject(handle,0)!=258:break
   if (folder/'stop').exists():break
   if marker.exists():
    try:marker.unlink()
    except OSError:continue
    if writer is not None:writer.release();writer=None
    emit('round-end',frames=count)
    log.close()
    for channel in ('timeline','nav','bbc','ui'):
     current=folder/(channel+'.jsonl')
     try:
      current.rename(folder/('%s-%03d.jsonl'%(channel,part)))
      offsets[channel]=0
     except OSError:pass
    log=(folder/'timeline.jsonl').open('a',encoding='utf8',buffering=1)
    lastmove=None
    maintain(folder,True)
    cfg=settings()
    start=time.monotonic()
    count=0
    paused=False
   if paused:
    time.sleep(.25);continue
   if time.monotonic()-start>=cfg['minutes']*60 or (writer is not None and movie.stat().st_size>=cfg['movie']*1024**2) or shutil.disk_usage(folder).free<600*1024**2:
    if writer is not None:writer.release();writer=None
    emit('limit',part=part)
    paused=True
    maintain(folder,True)
    continue
   try:
    info=json.loads((link/'status').read_text('utf8'))
    state={k:info.get(k) for k in ('phase','running','remaining','fault','msg','weekSwitch','prompt','connected')}
    state['randomTouch']=info.get('prefs55',{}).get('randomTouch')
    if state!=prev:emit('status',state=state);prev=state
   except (OSError,ValueError):pass
   for file in ('bbc','nav','ui'):
    path=folder/(file+'.jsonl')
    if not path.exists():continue
    with path.open('r',encoding='utf8') as f:
     f.seek(offsets.get(file,0))
     while True:
      line=f.readline()
      if not line.endswith('\n'):break
      offsets[file]=f.tell()
      try:
       event=json.loads(line)
       if 'pos' in event:lastmove=event
       emit(file,event=event)
      except ValueError:pass
   if (folder/'stop').exists():break
   try:
    if source is None:
     live.focus()
     data=live.adb('exec-out','screencap')
     live.focus()
     w,h,fmt=map(int,np.frombuffer(data,np.uint32,3))
     off=len(data)-4*w*h
     if off not in (12,16) or fmt not in (1,2) or abs(w/h-16/9)>.04:raise ValueError('invalid frame')
     im=cv.cvtColor(np.frombuffer(data,np.uint8,offset=off).reshape(h,w,4),cv.COLOR_RGBA2BGR)
    else:
     im=source()
     if im is None:break
    iw,ih=im.shape[1],im.shape[0]
    im=cv.resize(im,(960,540),interpolation=cv.INTER_AREA)
    if missed:emit('resumed',missed=missed);missed=0
   except Exception as e:
    if not missed:emit('paused',reason=str(e)[:180])
    missed+=1
    time.sleep(.6);continue
   if writer is None:
    part+=1
    movie=folder/('game-%03d.mp4'%part)
    writer=cv.VideoWriter(str(movie),cv.VideoWriter_fourcc(*'mp4v'),3,(960,540))
    if not writer.isOpened():raise RuntimeError('mp4v unavailable')
   label=datetime.now().strftime('%H:%M:%S.%f')[:-3]
   if lastmove and time.time()-lastmove['time']<.85:
    try:
     x,y=lastmove['pos'][:2]
     bw,bh=lastmove.get('base',(iw,ih))
     cv.circle(im,(int(x*960/bw),int(y*540/bh)),14,(0,50,255),3)
     label+=' '+lastmove['source'][:66]
    except Exception:pass
   cv.putText(im,label,(12,24),0,.52,(0,0,0),4)
   cv.putText(im,label,(12,24),0,.52,(255,255,255),1)
   writer.write(im)
   emit('frame',part=part,frame=count)
   count+=1
   time.sleep(max(0,now+1/3-time.time()))
 except Exception:
  emit('error',error=traceback.format_exc())
 finally:
  if writer is not None:writer.release()
  if not log.closed:emit('end',frames=count)
  log.close()
  (folder/'round').unlink(missing_ok=True)
  flag=link/'replay-active'
  try:
   if flag.read_text('utf-8-sig')==str(folder):flag.unlink()
  except OSError:pass
  maintain()
if __name__=='__main__':run(sys.argv[1],int(sys.argv[2]))
