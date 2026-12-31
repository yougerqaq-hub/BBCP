from real import *
import time,subprocess,os
def adb(*args):
 exe=os.path.join(os.environ.get('MUMU_HOME','E:/App2/MuMuPlayer'),'nx_main','adb.exe')
 device='127.0.0.1:16384'
 prefix=['connect',device] if args==('connect',) else ['-s',device,*map(str,args)]
 return subprocess.check_output([exe,*prefix],timeout=12,creationflags=subprocess.CREATE_NO_WINDOW)
def focus():
 if not any(b'mCurrentFocus=Window' in v and b'com.bilibili.fatego/' in v for v in adb('shell','dumpsys','window').splitlines()):raise RuntimeError('MuMu 当前前台不是国服 FGO')
import ctypes as ct,atexit
_ipc=None
def fast_frame():
 global _ipc
 if _ipc is False:return
 try:
  if _ipc is None:
   root=os.environ.get('MUMU_HOME','E:/App2/MuMuPlayer')
   lib=ct.CDLL(root+'/nx_main/sdk/external_renderer_ipc.dll')
   handle=lib.nemu_connect(ct.c_wchar_p(root),0)
   if handle<=0:raise RuntimeError()
   atexit.register(lib.nemu_disconnect,handle)
   _ipc=lib,handle
  lib,handle=_ipc
  display=lib.nemu_get_display_id(handle,b'com.bilibili.fatego',0)
  if display<0:return
  w,h=ct.c_int(),ct.c_int()
  cap=lib.nemu_capture_display
  args=(handle,display,0,ct.byref(w),ct.byref(h),None)
  if cap(*args)!=0 or not (640<=w.value<=7680 and h.value>0 and abs(h.value*1203/w.value-676)<4):return
  buf=np.empty((h.value,w.value,4),np.uint8)
  if cap(handle,display,buf.nbytes,ct.byref(w),ct.byref(h),ct.c_void_p(buf.ctypes.data))!=0 or buf.shape[:2]!=(h.value,w.value):return
  return cv.flip(buf[:,:,:3],0)
 except (OSError,AttributeError,RuntimeError,ct.ArgumentError):
  _ipc=False

preview=None
raw=True
def snap():
 global scale
 global raw
 im=fast_frame()
 if im is None and raw:
  data=adb('exec-out','screencap')
  if len(data)>=12:
   w,h,fmt=map(int,np.frombuffer(data,np.dtype('<u4'),3))
   offset=len(data)-w*h*4
   if fmt in (1,2) and offset in (12,16) and w and h:
    im=cv.cvtColor(np.frombuffer(data,np.uint8,offset=offset).reshape(h,w,4),cv.COLOR_RGBA2BGR)
  if im is None:raw=False
 if im is None:im=cv.imdecode(np.frombuffer(adb('exec-out','screencap','-p'),np.uint8),1)
 scale=im.shape[1]/1203
 assert abs(im.shape[0]/scale-676)<4
 a=scaled(im)
 if preview:preview(a)
 return a
def trace_action(kind,x,y,end=None):
 import os,sys,json
 from pathlib import Path
 try:
  root=Path(os.environ['LOCALAPPDATA'])/'BBCPlus'
  folder=Path((root/'link/replay-active').read_text('utf-8-sig'))
  from retention import directory
  if folder.parent!=directory()/'Replay' or (folder/'stop').exists():return
  caller=sys._getframe(2)
  data=dict(time=time.time(),source='Plus '+kind+' '+caller.f_code.co_name+':'+str(caller.f_lineno),pos=[int(x),int(y)],base=[1203,677],end=end)
  with (folder/'nav.jsonl').open('a',encoding='utf8') as f:f.write(json.dumps(data)+'\n')
 except Exception:pass
def tap(x,y,stop):
 focus()
 if stop.is_set():raise RuntimeError('用户停止')
 trace_action('tap',x,y)
 adb('shell','input','tap',round(x*scale),round(y*scale))
if __name__=='__main__':snap()
