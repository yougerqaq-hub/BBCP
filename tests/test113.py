import os,sys,tempfile,types,json,time
from pathlib import Path
from unittest.mock import patch
here=Path.cwd()
m=here/'plugin/weekly/maps104'
sys.path[:0]=[str(m),str(here.parent/'plugin/weekly/vision48')]
for p in (here/'plugin').rglob('*.py'):compile(p.read_bytes(),str(p),'exec')
sys.modules['live']=types.ModuleType('live')
import replay,retention as r
with tempfile.TemporaryDirectory(dir=here) as temp:
 t=Path(temp)
 r.PLUGIN=t/'BBC/plugin';r.DEFAULT=r.PLUGIN/'Cache';r.OLD=t/'profile';r.PTR=r.PLUGIN/'cache-path.txt';r.paths()
 legacy=r.OLD/'Diagnostics'
 legacy.mkdir(parents=True)
 (legacy/'BBC-20261231-121212-abcdefff.log').write_text('exception')
 (legacy/'user.json').write_text('user')
 (r.OLD/'link').mkdir()
 (r.OLD/'WebView').mkdir()
 (r.OLD/'WebView/draft').write_text('team')
 (r.OLD/'automatic-update').write_text('1')
 r.command(dict(action='startup'))
 assert (legacy/'user.json').exists()
 assert (r.BASE/'WebView/draft').read_text()=='team'
 assert (r.BASE/'automatic-update').exists()
 assert not (r.OLD/'WebView/draft').exists()
 d=r.directory()
 assert len(r.groups(d)[0])==1
 c=r.settings()
 assert c['minutes']==10 and c['files']==3
 for k,x in [('files',0),('files',1001),('low',1025),('opsLow',-1),('minutes',False),('movie',1025)]:
  try:r.validated(dict(c,**{k:x}),True)
  except ValueError:pass
  else:raise AssertionError(k)
 print('settings and migration OK')
 folder=d/'Replay/20261231-121212-123'
 folder.mkdir(parents=True)
 flag=r.BASE/'link/replay-active'
 flag.write_text(str(folder))
 im=replay.np.zeros((540,960,3),dtype='uint8')
 def frame():
  frame.i+=1
  if frame.i>8:return None
  if frame.i in [2,4,6]:(folder/'round').touch()
  return im.copy()
 frame.i=0
 with patch.object(time,'sleep',lambda n:None):replay.run(folder,0,frame)
 files=sorted(folder.glob('*.mp4'))
 print([p.name for p in files])
 assert [p.name for p in files]==['game-%03d.mp4'%i for i in (2,3,4)],(folder/'timeline.jsonl').read_text()
 for p in files:
  video=replay.cv.VideoCapture(str(p));assert video.read()[0];video.release()
 r.command(dict(action='clear',kind=1))
 assert not list(folder.glob('*.mp4')) and (folder/'timeline.jsonl').exists()
 (folder/'game-005.mp4').write_bytes(b'v'*11*r.MB)
 r.sweep(d,dict(c,high=10,low=0))
 assert not list(folder.glob('*.mp4'))
 (folder/'game-006.mp4').write_bytes(b'v')
 r.command(dict(action='clear',kind=2))
 assert (folder/'game-006.mp4').exists() and not list(folder.glob('*.jsonl'))
 (d/'keep.json').write_text('safe')
 r.command(dict(action='move',path=str(t/'other')))
 assert d.exists() and (r.PLUGIN/'cache-next.txt').exists()
 r.command(dict(action='startup'))
 assert (r.BASE/'WebView/draft').read_text()=='team'
 assert not d.exists() and (r.directory()/'keep.json').is_file()
 occupied=t/'occupied'/'BBCPlusCache'
 occupied.mkdir(parents=True)
 try:r.command(dict(action='move',path=str(occupied.parent)))
 except ValueError:pass
 else:raise AssertionError()
 assert (r.directory()/'keep.json').read_text()=='safe'
 r.command(dict(action='reset'))
 r.command(dict(action='startup'))
 assert d==r.directory()
 r.command(dict(action='clear',kind=3))
 assert (r.BASE/'WebView/draft').read_text()=='team'
 assert (d/'keep.json').read_text()=='safe' and not any(r.groups(d))
 print('video decoding, selective clearing, zero, move and reset OK')
 folder.mkdir(exist_ok=True)
 def timeout():
  timeout.i+=1
  if timeout.i==1:clock[0]+=601
  if timeout.i>2:return None
  return im.copy()
 def sleep(n):
  if n==.25:(folder/'round').touch()
 clock=[0];timeout.i=0
 with patch.object(time,'sleep',sleep),patch.object(time,'monotonic',lambda:clock[0]):
  replay.run(folder,0,timeout)
 log=''.join(f.read_text() for f in folder.glob('timeline*.jsonl'))
 assert '"limit"' in log and len(list(folder.glob('*.mp4')))==2,log
 print('timeout, wait and resume OK')
