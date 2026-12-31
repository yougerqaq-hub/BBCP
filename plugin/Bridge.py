# BBC 3.96: 文件 -> 运行测试代码
def attach_plus(menu,ct):
    import os,json,time,uuid,webbrowser
    from tkinter import messagebox
    from types import SimpleNamespace
    import sys
    from pathlib import Path
    folder_name='plugin'
    origins=[Path.cwd(),*Path(sys.executable).resolve().parents]
    pointers=[p/folder_name/'cache-path.txt' for p in origins]
    script=Path(globals().get('__file__') or '')
    if script.name.lower()=='bridge.py':pointers.insert(0,script.parent/'cache-path.txt')
    pointer=next((p for p in pointers if p.is_file()),None)
    if not pointer:raise RuntimeError('请先启动 BBCP 1.1.4 初始化本地目录')
    cache_root=pointer.read_text('utf-8-sig').strip()
    root=os.path.join(cache_root,'LocalData','link')
    os.makedirs(root,exist_ok=True)
    import sys,copy
    class SafeLog:
        def __init__(self,out):
            self.out=out
        def __getattr__(self,k):return getattr(self.out,k)
        def write(self,text):
            try:return self.out.write(text)
            except (OSError,ValueError,UnicodeError,AttributeError):
                self.out=None
                try:
                    dest=os.path.join(root,'battle.log')
                    with open(dest,'w' if os.path.exists(dest) and os.path.getsize(dest)>1048576 else 'a',encoding='utf8') as f:f.write(text)
                except (OSError,UnicodeError):pass
                return len(text)
        def flush(self):
            try:self.out.flush()
            except (OSError,ValueError,AttributeError):pass
    for k in ('stdout','stderr'):
        if type(getattr(sys,k)).__name__!='SafeLog':setattr(sys,k,SafeLog(getattr(sys,k)))
    synced={}
    shared55='onlyFriendAssist fullEquip noGrandRefresh NPlevel servantLevel skillsLevel randomTouch clearAP allowOtherApple fullFriendshipStop gameCrushRestart allNotSkip addFriend noChain noSpeedupSkill stuckRestart randomTime intervalBF intervalAF scrollLimit checkStuckInterval dropStopNum intervalAFswipeAssist intervalBFchooseCard firstBattleSet afterTimesRefresh dropImage'.split()
    def prefs55(p):return {k:p.SS[k] for k in shared55 if k in p.SS}
    def ui55():return {k:ct.UI.get(k,1 if k=='SysScale' else 0) for k in ('eat2fullAP','showAssistSettingBeforeStart','autoConnect','SysScale')}
    maker55=[SimpleNamespace(bb=menu.bb,tagMaker=None)]
    def clean(d):return {k:v for k,v in d.items() if k not in ('connectMode','snapshotDevice','operateDevice')}
    token=uuid.uuid4().hex
    bb=menu.bb
    bb.plus_session=token
    state=['已接入',None]
    fault=['',None]
    def cache113():
        return cache_root
    def diagnostic104(stage,detail,screen=False):
        try:
            folder=cache113()
            os.makedirs(folder,exist_ok=True)
            path=os.path.join(folder,'BBC-'+time.strftime('%Y%m%d-%H%M%S')+'-'+uuid.uuid4().hex[:8])
            with open(path+'.log','w',encoding='utf8') as out:
                out.write(time.strftime('%Y-%m-%d %H:%M:%S')+' '+stage+'\n'+str(detail)[:6000])
                if not screen:return
                try:
                    page=current_page()
                    if not page or not page.device.available:raise ValueError('设备未连接')
                    from PIL import Image
                    frame=page.device.screen
                    if callable(frame):frame=frame()
                    Image.fromarray(frame[:,:,:3][:,:,::-1].copy()).save(path+'.png')
                except Exception as e:out.write('\n游戏截图不可用 '+str(e)[:200])
        except Exception:pass
    def fail(stage,exc,revision=None):
        import traceback
        state[0]=('%s · %s'%(type(exc).__name__,exc))[:1000]+'\n'+''.join(traceback.format_tb(exc.__traceback__))[-800:]
        diagnostic104(stage,state[0],stage not in ('后台状态读取失败','通知转发异常'))
        fault[:]=[stage,revision]

    import threading,tkinter
    prompts=[]
    original=getattr(messagebox,'plus_original',messagebox._show)
    messagebox.plus_original=original
    def online():
        try:return time.time()-os.path.getmtime(os.path.join(root,'plus-live'))<5
        except OSError:return False
    def show(title=None,message=None,_icon=None,_type=None,**kwargs):
        kind=kwargs.get('type',_type) or 'ok'
        if kind=='ok' and str(title)=='脚本停止！':
            page=current_page()
            ticket=getattr(page,'plusNext',None)
            if (ticket and not getattr(page,'stopping',False) and bb.plus_session==token
                    and ''.join(str(message).split())=='页面%s任务结束！已完成设定次数刷本任务！'%bb.showingPage):
                page.plusNext=None
                page.plusCompleted=ticket
                return 'ok'
            if page and getattr(page,'stopping',False) and str(message).strip()=='页面%s任务结束！\n用户退出'%bb.showingPage:
                return 'ok'
        if kwargs.get('icon',_icon)=='error' or 'Traceback' in str(message) or '脚本停止' in str(title):
            diagnostic104(str(title),message,True)
        if kind not in ('ok','okcancel','yesno','yesnocancel','retrycancel','abortretryignore') or not online():
            return original(title,message,_icon,_type,**kwargs)
        source='BBC Plus 插件' if title=='BBC Plus' else 'BBC 原版'
        item=dict(source=source,id=uuid.uuid4().hex,title=str(title or 'BBC'),message=str(message or ''),icon=str(kwargs.get('icon',_icon) or 'info'),kind=kind)
        prompts.append(item)
        target=os.path.join(root,item['id']+'.reply')
        main=threading.current_thread() is threading.main_thread()
        try:
            while online() and bb.plus_session==token:
                if os.path.isfile(target):
                    try:
                        with open(target,encoding='utf8') as f:answer=json.load(f)['answer']
                        os.remove(target)
                    except PermissionError:
                        time.sleep(.05)
                        continue
                    except (ValueError,KeyError,TypeError) as exc:
                        fail('通知回传异常',exc)
                        try:os.remove(target)
                        except OSError:pass
                        break
                    if answer in dict(ok=['ok'],okcancel=['ok','cancel'],yesno=['yes','no'],yesnocancel=['yes','no','cancel'],retrycancel=['retry','cancel'],abortretryignore=['abort','retry','ignore'])[kind]:return answer
                if main:
                    publish()
                    flag=tkinter.BooleanVar(master=bb)
                    bb.after(250,flag.set,True)
                    bb.wait_variable(flag)
                else:time.sleep(.2)
        except Exception as exc:
            fail('通知转发异常',exc)
        finally:prompts.remove(item)
        return original(title,message,_icon,_type,**kwargs)
    messagebox._show=show
    if hasattr(bb,'report_callback_exception'):
        def callback_error(cls,exc,tb):
            trace=tb
            while trace and trace.tb_next:trace=trace.tb_next
            code=trace.tb_frame.f_code if trace else None
            if code and code.co_filename=='<string>':
                fail('插件回调异常',exc)
            else:
                where=(' · %s 第 %s 行'%(code.co_name,trace.tb_lineno)) if code else ''
                show('窗口回调异常'+where,str(exc),'error','ok')
        bb.report_callback_exception=callback_error
    visibility=os.path.join(root,token+'.visible')
    def visibility_check(event=None):
        if bb.plus_session!=token or (event is not None and event.widget is not bb):return
        visible=os.path.exists(visibility)
        if visible!=bb.plus_visible:
            bb.plus_visible=visible
            if visible:
                bb.attributes('-alpha',bb.plus_alpha)
                bb.deiconify()
                bb.lift()
                return
        if not visible:
            if float(bb.attributes('-alpha'))!=0:bb.attributes('-alpha',0)
            if bb.state()!='withdrawn':bb.withdraw()
    if hasattr(bb,'attributes'):
        if not hasattr(bb,'plus_alpha'):bb.plus_alpha=float(bb.attributes('-alpha')) or 1
        bb.plus_visible=False
        if not hasattr(bb,'plus_show'):bb.plus_show=bb.show
        def request_show(*args,**kwargs):
            if os.path.exists(visibility):return bb.plus_show(*args,**kwargs)
        bb.show=request_show
        wm=tkinter.Wm
        if not hasattr(wm,'plus_transient'):wm.plus_transient=wm.wm_transient
        def attach_dialog(child,master=None):
            if master is bb and not bb.plus_visible:
                return wm.plus_transient(child,'')
            return wm.plus_transient(child,master)
        wm.transient=wm.wm_transient=attach_dialog
        bb.bind('<Map>',visibility_check,add='+')
        visibility_check()
    def invoke(m,label):
        for i in range((m.index('end') or 0)+1):
            if m.type(i)=='cascade':
                if invoke(m.nametowidget(m.entrycget(i,'menu')),label):return True
            elif m.type(i)=='command' and m.entrycget(i,'label')==label:
                m.invoke(i)
                return True
        return False
    shot=[None,0]
    cardRects=[]
    requestId=[None]
    def clearshot():
        if shot[0]:
            try:os.remove(os.path.join(root,shot[0]+'.png'))
            except FileNotFoundError:pass
            shot[0]=None
    activities={
        '搓丸子(友情池相关)':('expballHandler','Expball'),
        '摸兔兔(无限池相关)':('unlimitedPoolHandler','UnlimitedPool'),
        '挖矿矿(漫画联动抽奖)':('digger','DigDig'),
        '巧克力(情人节)':('chocolateHandler','Choco')}
    windows={'素材掉落查询':'materialWin','记事本':'noteBookWin','MuMu高速连接':'mumuConnectWin','雷电高速连接':'ldConnectWin','手动输入端口':'inputWin','连接Win窗口':'winConnectWin','定时关机':'setShutdownWin','快捷键':'shortcutKeyWnd','提示音':'audioWnd','测试连接状况':'testConnectionWin','固定ADB端口':'addDeviceWin','搜索可选设备':'adbConnectWin'}
    tracked={}
    def current_tool(p):
        return next((a for a,(_,task) in activities.items() if getattr(p.device,'taskName','')==task and (p.device.running or getattr(p,'stopping',False))),'')
    def alive(w):
        try:return w is not None and bool(w.winfo_exists())
        except Exception:return False
    def toolwin(p,a):
        if a in activities:return getattr(p,activities[a][0],None)
        if a=='制作标签':return getattr(maker55[0].tagMaker,'win',None)
        if a in windows:
            for owner in (menu,p,bb):
                win=getattr(owner,windows[a],None)
                if alive(win):return win
        return tracked.get((id(p),a))
    def children():
        try:return [w for w in bb.winfo_children() if isinstance(w,tkinter.Toplevel)]
        except Exception:return []
    def visible(w):
        try:return alive(w) and w.state() not in ('withdrawn','iconic')
        except Exception:return False
    def raise_tool(p,a,w):
        w.deiconify()
        w.lift()
        try:w.focus_force()
        except Exception:pass
        tracked[id(p),a]=w
        return a+' · 已打开'
    def monitor(p):
        active=current_tool(p)
        for key,w in list(tracked.items()):
            if key[0]!=id(p):continue
            a=key[1]
            if not alive(w):
                del tracked[key]
                if state[0].startswith(a+' · '):state[0]=a+' · 已关闭'
            elif state[0].startswith(a+' · ') and a!=active:
                state[0]=a+(' · 已打开' if visible(w) else ' · 窗口已隐藏，点击可恢复')
        if active:
            w=toolwin(p,active)
            if alive(w):tracked[id(p),active]=w
            state[0]=active+(' · 正在停止' if getattr(p,'stopping',False) else ' · 运行中' if visible(w) else ' · 后台运行中，点击工具可恢复窗口')
        return active
    def stop_tool(p,a):
        if not a or current_tool(p)!=a or not p.device.running or getattr(p,'stopping',False):return '任务已变化，未重复停止'
        w=toolwin(p,a)
        if not alive(w) or getattr(w,'page',None) is not p or not getattr(w,'running',False):raise RuntimeError('未找到对应的运行窗口，请显示原版检查任务')
        if a=='巧克力(情人节)':w.run()
        else:w.run(False)
        return a+' · 已请求停止'
    def handle(q,p):
        a=q['action']
        if a=='周常继续':
            pending=getattr(p,'plusSwitch',None)
            if not pending or q.get('ticket')!=pending['id'] or not p.device.running or p.stopping:raise RuntimeError('换关已过期')
            if not pending.get('revision') or pending['revision']!=q.get('revision') or synced.get(id(p),(None,None))[0]!=pending['revision']:raise RuntimeError('周常配队版本已切换')
            p.plusApple=bool(q.get('applePanel'))
            p.plusResume=pending['id']
            return '继续当前周常战斗'
        if a=='停止工具':return stop_tool(p,q.get('tool'))
        if a in activities or a in windows or a=='制作标签' or (id(p),a) in tracked:
            w=toolwin(p,a)
            if alive(w):return raise_tool(p,a,w)
        if a=='停止':
            if not p.device.running or p.device.taskName!='FGObattle':return '当前页没有运行中的战斗'
            p.plusNext=None
            p.stopping=True
            p.device.running=False
            return '已请求停止'
        if getattr(p,'stopping',False):return '正在停止，请稍候'
        if p.device.running:return '正在运行 '+(current_tool(p) or str(getattr(p.device,'taskName','任务')))+'，请先停止'
        if ct.LongEffectOn or ct.SettingOn:return '请先关闭原版操作编辑或设置窗口'
        if a=='制作标签':
            holder=maker55[0]
            win=getattr(holder.tagMaker,'win',None)
            if win is None or not win.winfo_exists():
                menu.showSettings.__func__.__globals__['SettingUI'].makeTag(holder)
                win=holder.tagMaker.win
            win.deiconify()
            win.lift()
            return raise_tool(p,a,win)
        if a=='修改偏好':
            key=q['key']
            value=q['value']
            if key not in ui55() or not isinstance(value,(float,int)) or not (0.5<=value<=5 if key=='SysScale' else value in (0,1)):raise ValueError('偏好值无效')
            if ui55()[key]!=q['before']:raise ValueError('BBC 设置已更新，请核对后再改')
            previous=ct.UI.copy()
            ct.UI[key]=value
            try:
                path=os.path.abspath('UIsettings.json')
                with open(path,encoding='utf-8-sig') as src:ui=json.load(src)
                ui[key]=value
                tmp=path+'.'+uuid.uuid4().hex+'.tmp'
                try:
                    with open(tmp,'x',encoding='utf8') as out:json.dump(ui,out,ensure_ascii=False,indent=4)
                    os.replace(tmp,path)
                finally:
                    if os.path.exists(tmp):os.remove(tmp)
            except Exception:
                ct.UI.update(previous)
                raise
            return '已保存 BBC 偏好'
        if a=='同步':
            if 'expected55' in q and q['expected55']!=prefs55(p):return 'BBC 设置已更新，正在重新核对'
            d=q['plan']
            eq=d.get('assistEquip') or []
            if d.get('assistMode') in ('冠位助战','冠位助战仅礼装'):
                if any(isinstance(v,list) and len(v)>4 for v in eq):return '冠位每槽最多选择4个礼装'
            elif isinstance(eq,list) and (len(eq)>3 or any(isinstance(v,list) for v in eq)):return '普通助战最多选择3个礼装'
            expected=copy.deepcopy(eq)
            if q.get('expectedServer',p.SS.get('server'))!=p.SS.get('server'):return '区服已变化，正在重新核对'
            if d.get('server') not in ('CH','JP','CNTW'):raise ValueError('不支持该区服')
            changed_region=d.get('server')!=p.SS.get('server')
            old=p.SS
            if clean(old)!=clean(d):
                for k in ('connectMode','snapshotDevice','operateDevice'):d[k]=old.get(k)
                original=copy.deepcopy(d)
                qmode=d.get("assistMode")
                p.SS=d
                try:
                    p.reset()
                    mode=qmode
                    if mode in ('从者礼装','仅礼装','冠位助战','冠位助战仅礼装'):
                        def names(x):
                            if isinstance(x,(tuple,list)):return [n for v in x for n in names(v)]
                            return [str(x)] if x else []
                        def slots(x):
                            if not mode.startswith('冠位'):return [sorted(names(x))]
                            row=list(x) if isinstance(x,(list,tuple)) else [x]
                            return [sorted(names(v)) for v in (row+[None]*3)[:3]]
                        wanted=slots(expected)
                        actual=slots(p.SS.get('assistEquip'))
                        if actual!=wanted:
                            retry=copy.deepcopy(original)
                            if mode.startswith('冠位'):
                                retry['assistEquip']=[names(v) or None for v in (list(expected)+[None]*3)[:3]]
                            elif len(wanted[0])==1:
                                retry['assistEquip']=wanted[0][0]
                            if retry.get('assistEquip')!=expected:
                                p.SS=retry
                                p.reset()
                                actual=slots(p.SS.get('assistEquip'))
                            if actual!=wanted:
                                diff='；'.join('槽位%d 应为 %s，读回 %s'%(i+1,'、'.join(x) or '空','、'.join(y) or '空') for i,(x,y) in enumerate(zip(wanted,actual)) if x!=y)
                                raise ValueError('礼装同步未通过，'+diff+'。请核对区服和礼装库')
                    if changed_region:
                        if p.SS.get('server')!=original['server']:raise ValueError('原版未接受区服')
                        bb.pagebar.tags[bb.showingPage].createText(True)
                except Exception:
                    p.SS=old
                    p.reset()
                    raise
            synced[id(p)]=(q['revision'],copy.deepcopy(clean(p.SS)))
            return '已同步当前配队'
        if a=='执行':
            if not all(p.SS.get('servant_%d_name'%i) for i in range(3)):return '请检查前排'
            n=int(q['count'])
            if not 1<=n<=999:return '请检查次数'
            if not p.operateDevice or not p.snapshotDevice:return '请先连接模拟器'
            if synced.get(id(p))!=(q.get('revision'),clean(p.SS)):return '配队尚未同步，请稍后重试'
            fire=q.get('fire',[0]*6)
            if not isinstance(fire,list) or len(fire)!=6 or any(type(v)!=int or not 0<=v<=6 for v in fire):return '梦火次数必须为 0 至 6'
            if any(fire):
                if not hasattr(p,'feedMHnums') or len(p.feedMHnums)!=6:return '当前 BBC 不支持设置梦火次数'
                blocked=p.dealIgnoreFriendShip()
                for i,v in enumerate(fire):
                    if v and (i==p.SS.get('assistIdx') or i+1 in blocked or not p.SS.get('servant_%d_name'%i)):return '梦火位置无效，请检查助战、空位或忽略设置'
            if hasattr(p,'feedMHnums'):
                for var,v in zip(p.feedMHnums,fire):var.set(v)
            apple=q.get('apple','gold')
            if apple not in ('gold','silver','blue','copper'):return '苹果类型无效'
            p.appleSet.appleType=apple
            counts=q.get('weekCounts')
            if counts is not None and (type(counts)!=list or not counts or any(type(v)!=int or v<1 for v in counts) or counts[0]!=n or sum(counts)>999):raise ValueError('周常次数无效')
            p.plusApple=bool(counts and q.get('applePanel'))
            p.plusRouteRevision=q.get('revision') if counts else None
            p.plusCounts=counts
            p.plusResume=p.plusSwitch=None
            p.plusNext=None
            p.plusCompleted=None
            p.plusPhase=None
            p.plusStallSaved=False
            p.appleSet.runTimes.set(n)
            state[1]=p
            launch_tracked(p,SimpleNamespace(x=int(50*ct.Scale),y=int(50*ct.Scale)))
            return '已提交，请查看 BBC 提示'
        if a in ('纹章截图','识别礼装'):
            import re
            from PIL import Image
            key=q.get('id','')
            if not re.fullmatch('[0-9a-f]{32}',key):raise ValueError('无效截图编号')
            device=p.device
            if not device.available:raise ValueError('设备未连接')
            cardRects.clear()
            device.taskName='shortcut' if a=='纹章截图' else 'EquipMaker'
            try:
                frame=device.screen
                if callable(frame):frame=frame()
                if frame is None:raise ValueError('未取得游戏画面')
                image=Image.fromarray(frame[:,:,:3][:,:,::-1].copy())
                if a=='纹章截图':
                    for x in (60,444,826,1212,1601):
                        r=device.rectTransform((x,530,x+290,920),'cmdCard')[0]
                        cardRects.append([int(round(z)) for z in r])
            finally:device.stop()
            clearshot()
            shot[:]=[key,time.time()]
            image.save(os.path.join(root,key+'.png'))
            return '已获取指令卡画面' if a=='纹章截图' else '已获取助战画面'
        before=children()
        if a=='最新补丁':webbrowser.open('https://space.bilibili.com/36142005/article')
        elif a in ('取消关机','清除adb进程','安装更新包') and not messagebox.askyesno('BBC Plus','清除 adb 将中断所有 ADB 连接，继续吗？' if a=='清除adb进程' else '确认'+a+'？',default='no'):return '已取消'
        elif a=="安装更新包":menu.callUpdate(None)
        elif a not in allowed or not invoke(menu,a):return '当前版本未找到此菜单'
        w=toolwin(p,a)
        if alive(w):return raise_tool(p,a,w)
        created=[w for w in children() if w not in before and alive(w) and visible(w)]
        if len(created)==1:return raise_tool(p,a,created[0])
        if a in activities or a in windows:
            return a+' · 未检测到打开的窗口或窗口已关闭'
        return a+' · 菜单操作已返回'
    allowed='打开队伍配置 保存队伍配置 搜索可选设备 连接Win窗口 混合方式连接 MuMu高速连接 雷电高速连接 手动输入端口 连接详情说明 固定ADB端口 测试连接状况 设置 素材掉落查询 记事本 搓丸子(友情池相关) 摸兔兔(无限池相关) 挖矿矿(漫画联动抽奖) 巧克力(情人节) 定时关机 取消关机 清除adb进程 快捷键 提示音'.split()
    missing=[None]
    def current_page():
        pages=getattr(bb,'pages',None)
        index=getattr(bb,'showingPage',None)
        if pages is None or index is None:return None
        if isinstance(pages,dict):page=pages.get(index)
        elif isinstance(index,int) and 0<=index<len(pages):page=pages[index]
        else:return None
        if not all(hasattr(page,k) for k in ('SS','device','snapshotDevice','operateDevice')):return None
        return page if hasattr(page.device,'running') else None
    def weekly_worker(fn,p,counts):
        def trace_inputs(device):
            restorers=[]
            def wrap(name,original):
                def record(*args,**kw):
                    try:
                        with open(os.path.join(root,'replay-active'),encoding='utf-8-sig') as f:folder=f.read()
                        if os.path.normcase(os.path.dirname(os.path.abspath(folder)))!=os.path.normcase(os.path.abspath(os.path.join(cache113(),'Replay'))):raise ValueError()
                        frame=sys._getframe(1)
                        chain=[]
                        while frame and len(chain)<10:
                            if 'fgobattle' in frame.f_code.co_filename.lower():
                                chain.append('%s:%s'%(frame.f_code.co_name,frame.f_lineno))
                            frame=frame.f_back
                        def point(x):return [round(float(i),1) for i in x[:2]]
                        event=dict(time=time.time(),source='BBC '+name+' '+' > '.join(chain),pos=point(args[0] if args else kw['pos']))
                        if name=='swipe':event['vector']=point(args[1] if len(args)>1 else kw['vector'])
                        with open(os.path.join(folder,'bbc.jsonl'),'a',encoding='utf8') as f:f.write(json.dumps(event)+'\n')
                    except Exception:pass
                    return original(*args,**kw)
                return record
            for name in ('touch','swipe'):
                try:
                    prev=vars(device).get(name)
                    handler=wrap(name,getattr(device,name))
                    setattr(device,name,handler)
                    restorers.append((name,prev,handler))
                except (AttributeError,TypeError):pass
            def restore():
                for name,prev,handler in restorers:
                    if getattr(device,name,None) is handler:
                        if prev is None:delattr(device,name)
                        else:setattr(device,name,prev)
            return restore
        cells=dict(zip(fn.__code__.co_freevars,fn.__closure__ or ()))
        battle=cells['self'].cell_contents
        if battle.page is not p:raise RuntimeError('战斗页面不符')
        old=battle.finishBattle
        awaiting_team=[False]
        check_team=getattr(battle,'checkTeam',None)
        def checked_team(*args,**kw):
            if awaiting_team[0]:
                if getattr(battle,'stage',None)!=1:
                    raise RuntimeError('换关后未进入队伍确认阶段，已阻止加载页点击')
                awaiting_team[0]=False
            return check_team(*args,**kw)
        def user_stop():
            raise fn.__globals__['UserStop']('用户退出')
        left=sum(counts)
        boundaries={}
        for index,count in enumerate(counts[:-1]):
            left-=count
            boundaries[left]=index+1
        def recover_ap():
            if not getattr(p,'plusApple',False):return
            p.plusApple=False
            native=battle.waitAssist.__func__.__globals__
            def visible(button):
                if p.stopping or p.device.taskName!='FGObattle':user_stop()
                if not p.device.prepared and not p.device.running:
                    p.device.prepare()
                if p.stopping or not p.device.running:user_stop()
                battle.device.updateScreen()
                return native['exist'](button,battle.screen,battle.device)
            if not visible(battle.appleClose):
                if visible(battle.listUpdateBtn):return
                raise RuntimeError('BBC 未确认体力恢复窗口')
            if p.stopping or not p.device.running:user_stop()
            battle.eatApple(retry=True)
            for _ in range(80):
                if visible(battle.listUpdateBtn):return
                time.sleep(.2)
            raise RuntimeError('恢复体力后未进入助战页，已暂停')
        original_stage=getattr(battle,'checkStage',None)
        def first_stage(*args,**kwargs):
            recover_ap()
            return original_stage(*args,**kwargs)

        finished113=set()
        def switch(*args,**kwargs):
            if args or kwargs or sys._getframe(1).f_code.co_name!='deal':
                return old(*args,**kwargs)
            if battle.times not in finished113:
                finished113.add(battle.times)
                try:
                    flag=os.path.join(root,'replay-active')
                    if os.path.isfile(flag):
                        with open(flag,encoding='utf-8-sig') as f:session=f.read()
                        if os.path.dirname(session)==os.path.join(cache113(),'Replay') and battle.times>0:
                            with open(os.path.join(session,'round'),'w') as f:f.write(str(battle.times))
                    else:
                        with open(os.path.join(root,'cache-finish'),'w') as f:f.write('1')
                except Exception:pass
            index=boundaries.pop(battle.times,None)
            if index is None:return old()
            ticket=uuid.uuid4().hex
            p.plusSwitch=dict(id=ticket,index=index,revision=getattr(p,'plusRouteRevision',None))
            deadline=time.monotonic()+270
            try:
                while p.device.running and not p.stopping and time.monotonic()<deadline:
                    if p.plusResume==ticket:
                        p.plusResume=None
                        # A new quest always needs team confirmation, even after repeats.
                        battle.continueAttack=False
                        awaiting_team[0]=True
                        recover_ap()
                        return False
                    time.sleep(.08)
                if p.stopping or not p.device.running:user_stop()
                raise RuntimeError('等待下一关助战页超过270秒')
            finally:p.plusSwitch=None
        def run():
            battle.checkStage=first_stage
            battle.finishBattle=switch
            if check_team is not None:battle.checkTeam=checked_team
            dev=getattr(battle.device if hasattr(battle,'device') else p.device,'operateDevice',None)
            restore=trace_inputs(dev) if dev is not None else None
            try:return fn()
            finally:
                if restore:restore()
                battle.checkStage=original_stage
                battle.finishBattle=old
                if check_team is not None:battle.checkTeam=check_team
                p.plusSwitch=None
        return run

    def launch_tracked(p,event):
        pool=getattr(ct,'Pool',None)
        submit=getattr(pool,'submit',None)
        if not submit:return p.start.startScript(event)
        def observe(fn,*args,**kw):
            if p.plusCounts and getattr(fn,'__name__','')=='task' and 'fgobattle' in fn.__code__.co_filename.lower():
                fn2=weekly_worker(fn,p,p.plusCounts)
                p.appleSet.runTimes.set(sum(p.plusCounts))
                future=submit(fn2,*args,**kw)
            else:future=submit(fn,*args,**kw)
            if getattr(fn,'__name__','')=='task' and 'fgobattle' in getattr(getattr(fn,'__code__',None),'co_filename','').lower():
                p.plusFuture=future
            return future
        previous=vars(pool).get('submit') if hasattr(pool,'__dict__') else None
        try:pool.submit=observe
        except (AttributeError,TypeError):return p.start.startScript(event)
        try:return p.start.startScript(event)
        finally:
            if previous is None:del pool.submit
            else:pool.submit=previous

    def reap_battle(p):
        f=getattr(p,'plusFuture',None)
        if f is None or not f.done() or prompts:return
        p.plusFuture=None
        error=None if f.cancelled() else f.exception()
        if error is not None:
            import traceback
            diagnostic104('战斗线程异常',''.join(traceback.format_exception(type(error),error,error.__traceback__)),True)
        if getattr(p.device,'taskName','')!='FGObattle' and p.device.running:return
        if error is None and not p.device.running and not getattr(p,'stopping',False):return
        stopped=getattr(p,'stopping',False)
        p.device.running=False
        p.stopping=False
        reason=('战斗异常 '+type(error).__name__+' '+str(error)[:160]) if error is not None else ('已停止' if stopped else '战斗线程提前结束')
        state[0]=reason
        if error is not None or not stopped:fault[:]=[reason,None]
        p.start.changeState('start')
        p.topLabel.config(text='脚本已停止')

    def publish():
        p=current_page()
        if p is None:
            if missing[0] is None:missing[0]=time.monotonic()
            elapsed=time.monotonic()-missing[0]
            write_status(dict(version=38,pid=os.getpid(),token=token,ready=False,page=None,
                running=False,battle=False,stopping=False,connected=False,revision=None,
                prompt=prompts[-1] if prompts else None,msg='正在等待 BBC 任务页',fault='',
                pageTimeout=elapsed>=12,detail='pages=' + type(getattr(bb,'pages',None)).__name__+
                ', showingPage='+str(getattr(bb,'showingPage',None))))
            return
        reap_battle(p)
        revision,plan=synced.get(id(p),(None,None))
        if plan!=clean(p.SS):revision=None
        remaining=None
        if hasattr(p,'appleSet') and (not p.device.running or p.device.taskName=='FGObattle'):
            try:remaining=max(0,int(p.appleSet.runTimes.get()))
            except Exception as err:
                if not getattr(p,'plus_count_error',False):
                    p.plus_count_error=True
                    fail('读取剩余次数失败',err)
        available=getattr(p.device,'available',None)
        if callable(available):available=None
        connected=bool(p.snapshotDevice and p.operateDevice) and (available is None or bool(available))
        info=dict(server=p.SS.get('server'),tool=monitor(p),prefs55=prefs55(p),prefsUI=ui55(),editing55=bool(ct.SettingOn),requestId=requestId[0],cardRects=cardRects,deviceKnown=available is not None,version=38,weekSwitch=getattr(p,"plusSwitch",None),weekCompletedId=getattr(p,'plusCompleted',None),remaining=remaining,shot=shot[0],fault=fault[0],failedRevision=fault[1],revision=revision,pid=os.getpid(),token=token,msg=state[0],running=bool(p.device.running),battle=bool(p.device.running and p.device.taskName=='FGObattle'),stopping=bool(getattr(p,'stopping',False)),page=bb.showingPage,connected=connected,prompt=prompts[-1] if prompts else None)
        track104(p,info)
        write_status(info)
    battleStages={'eatApple':'按设置恢复体力','chooseAssist':'选择助战','waitAssist':'等待助战','checkTeam':'等待队伍确认','firstTimeCheck':'核对队伍','firstTimeCheck_':'核对队伍','waitLoading':'等待战斗加载','fight':'战斗中','finishBattle':'战斗结算','checkStage':'识别游戏阶段'}
    def stage104(p):
        for frame in sys._current_frames().values():
            stage=''
            while frame:
                code=frame.f_code
                if 'fgobattle' in code.co_filename.lower():
                    if code.co_name=='checkTeam' and frame.f_lineno==1927:stage='等待出击'
                    stage=stage or battleStages.get(code.co_name,'')
                    owner=frame.f_locals.get('self')
                    if getattr(owner,'page',None) is p:return stage or '战斗线程运行中'
                frame=frame.f_back
        return ''
    def track104(p,info):
        if not (info['battle'] or info['stopping']):return
        try:stage=stage104(p)
        except Exception:stage='无法读取阶段'
        info['phase']=stage
        key=(stage,info['stopping'],bool(info['prompt']))
        if getattr(p,'plusPhase',None)!=key:
            p.plusPhase=key
            p.plusPhaseTime=time.monotonic()
            diagnostic104('战斗阶段',str(key))
        elapsed=time.monotonic()-p.plusPhaseTime
        info['phaseSeconds']=int(elapsed)
        if elapsed>18 and not getattr(p,'plusStallSaved',False) and stage in ('等待出击','等待队伍确认','核对队伍','等待战斗加载','选择助战','等待助战'):
            p.plusStallSaved=True
            diagnostic104('等待战斗阶段超时',stage,True)

    def write_status(info):
        path=os.path.join(root,'status')
        try:
            with open(path+token,'w',encoding='utf8') as f:json.dump(info,f)
            os.replace(path+token,path)
        except PermissionError:pass
    def tick():
        if bb.plus_session!=token:return
        # Nested Tk loops clear dispatching on return. This timer proves the GUI is servicing events.
        bb.tk.willdispatch()
        stage='后台状态读取失败'
        q={}
        try:
            p=current_page()
            if p is None:
                publish()
                return
            if missing[0] is not None:
                missing[0]=None
                fault[:]=['',None]
                state[0]='已恢复 BBC 任务页'
                pending=os.path.join(root,token+'.json')
                if os.path.isfile(pending):
                    os.remove(pending)
                    state[0]='页面切换期间的待处理指令已取消，请核对任务状态后重试'
            elif fault[0]=='后台状态读取失败':
                state[0]='已恢复后台状态读取'
                fault[:]=['',None]
            if hasattr(bb,'attributes'):visibility_check()
            exitfile=os.path.join(root,token+'.exit')
            if time.time()-shot[1]>15 or os.path.exists(exitfile):clearshot()
            if os.path.exists(exitfile) and not prompts:
                os.remove(exitfile)
                if not any(x.device.running or getattr(x,'stopping',False) for x in (bb.pages.values() if isinstance(bb.pages,dict) else bb.pages)):
                    bb.plus_session=None
                    bb.exitBB()
                    return
                state[0]='还有任务运行中，请先停止'
            path=os.path.join(root,token+'.json')
            if os.path.isfile(path) and not prompts:
                stage='插件指令读取失败'
                stamp=os.path.getmtime(path)
                try:
                    with open(path,encoding='utf8') as f:q=json.load(f)
                    if not isinstance(q,dict):raise ValueError('指令格式错误')
                finally:os.remove(path)
                stage='配队同步异常' if q.get('action')=='同步' else '插件调用失败'
                fault[:]=['',None]
                requestId[0]=q.get('id')
                label=str(q.get('action','操作'))[:24]
                if q.get('page',bb.showingPage)!=bb.showingPage:
                    state[0]=label+'未执行：BBC 已切换任务页，请核对当前页面后重试。'
                elif abs(time.time()-stamp)>=6:
                    state[0]=label+'未执行：BBC 超过 6 秒未处理请求。请先关闭未处理的弹窗，等待后台空闲后重试。'
                else:
                    stage='配队同步异常' if label=='同步' else label+'失败'
                    state[0]=handle(q,p)
            publish()
        except Exception as e:
            fail(stage,e,q.get('revision') if isinstance(q,dict) else None)
            try:publish()
            except Exception:pass
        finally:
            if getattr(bb,'plus_session',None)==token:
                try:bb.after(200,tick)
                except tkinter.TclError:pass
    tick()
attach_plus(self,CT)
