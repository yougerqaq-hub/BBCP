using System;
using System.IO;
using System.Text;
using System.Diagnostics;
using System.Threading;
using System.Threading.Tasks;
using System.Runtime.InteropServices;
partial class Studio {
 volatile string linkStatus="BBC 未接入";
 int linking;
 volatile bool assist54;
 static IntPtr AssistedWindow54(int id){
  IntPtr found=IntPtr.Zero;
  EnumWindows(delegate(IntPtr h,IntPtr l){
   int pid;GetWindowThreadProcessId(h,out pid);if(pid!=id)return true;
   var menu=GetMenu(h);if(menu==IntPtr.Zero)return true;
   for(int i=0;i<GetMenuItemCount(menu);i++){
    var sub=GetSubMenu(menu,i);
    if(sub!=IntPtr.Zero&&FindItem(sub,"打开队伍配置")>=0&&FindItem(sub,"保存队伍配置")>=0&&FindItem(sub,"运行测试代码")>=0){found=h;return false;}
   }
   return true;
  },IntPtr.Zero);return found;
 }
 delegate bool Win(IntPtr h,IntPtr l);
 [DllImport("user32")]static extern bool EnumWindows(Win cb,IntPtr p);
 [DllImport("user32")]static extern uint GetWindowThreadProcessId(IntPtr h,out int pid);
 [DllImport("user32")]static extern IntPtr GetMenu(IntPtr h);
 [DllImport("user32")]static extern IntPtr GetSubMenu(IntPtr h,int n);
 [DllImport("user32")]static extern int GetMenuItemCount(IntPtr h);
 [DllImport("user32")]static extern int GetMenuItemID(IntPtr h,int n);
 [DllImport("user32",CharSet=CharSet.Unicode)]static extern int GetMenuString(IntPtr h,int i,StringBuilder b,int len,int flags);
 [DllImport("user32",CharSet=CharSet.Unicode)]static extern int GetWindowText(IntPtr h,StringBuilder b,int len);
 [DllImport("user32",CharSet=CharSet.Unicode)]static extern IntPtr FindWindowEx(IntPtr h,IntPtr prev,string c,string t);
 [DllImport("user32")]static extern IntPtr GetDlgItem(IntPtr h,int id);
 [DllImport("user32")]static extern bool PostMessage(IntPtr h,int m,int w,IntPtr l);
 [DllImport("user32",CharSet=CharSet.Unicode)]static extern IntPtr SendMessageTimeout(IntPtr h,int m,IntPtr w,string s,int flags,int ms,out IntPtr ret);
 [DllImport("user32")]static extern bool ShowWindowAsync(IntPtr h,int n);
 [DllImport("user32",EntryPoint="SendMessageTimeoutW",CharSet=CharSet.Unicode,ExactSpelling=true)]
 static extern IntPtr ReadText25(IntPtr h,int m,IntPtr w,StringBuilder b,int flags,int ms,out IntPtr ret);
 [DllImport("user32",CharSet=CharSet.Unicode)]static extern int GetClassName(IntPtr h,StringBuilder b,int len);
 static bool FillScript(IntPtr d,string script,bool verifyOnly=false){
  var combo=GetDlgItem(d,1148);
  if(combo==IntPtr.Zero)return false;
  var type=new StringBuilder(64);GetClassName(combo,type,64);
  var edit=type.ToString()=="Edit"?combo:FindWindowEx(combo,IntPtr.Zero,"Edit",null);
  if(edit==IntPtr.Zero){
   var inner=FindWindowEx(combo,IntPtr.Zero,"ComboBox",null);
   if(inner!=IntPtr.Zero)edit=FindWindowEx(inner,IntPtr.Zero,"Edit",null);
  }
  if(edit==IntPtr.Zero||GetDlgItem(d,1)==IntPtr.Zero)return false;
  IntPtr result;
  if(verifyOnly)return ScriptMatches(edit,script);
  if(SendMessageTimeout(edit,12,IntPtr.Zero,script,2,500,out result)==IntPtr.Zero)return false;
  return ScriptMatches(edit,script);
 }
 static bool ScriptMatches(IntPtr edit,string script){
  IntPtr result;var text=new StringBuilder(script.Length+8);
  return ReadText25(edit,13,(IntPtr)text.Capacity,text,2,500,out result)!=IntPtr.Zero&&text.ToString()==script;
 }
 static int FindItem(IntPtr m,string label){
  for(int i=0;i<GetMenuItemCount(m);i++){var b=new StringBuilder(128);GetMenuString(m,i,b,128,1024);if(b.ToString().Replace("&","")==label)return i;}return -1;
 }
 static IntPtr Window(int id,bool dialog){
  IntPtr found=IntPtr.Zero;
  EnumWindows(delegate(IntPtr h,IntPtr l){int pid;GetWindowThreadProcessId(h,out pid);if(pid!=id)return true;
   var b=new StringBuilder(256);GetWindowText(h,b,256);
   if(dialog?b.ToString()=="选择要打开的配置文件":b.ToString().StartsWith("BBchannel",StringComparison.OrdinalIgnoreCase)&&GetMenu(h)!=IntPtr.Zero){found=h;return false;}return true;
  },IntPtr.Zero);return found;
 }

 [DllImport("user32.dll")]static extern bool AllowSetForegroundWindow(int pid);
 volatile Process engine;
 volatile bool revealBBC;
 [DllImport("user32")]static extern bool IsWindowVisible(IntPtr h);
 volatile int launched47;
 volatile bool pending47;

 static IntPtr StartupBox47(int id,string title){
  var found=IntPtr.Zero;
  EnumWindows(delegate(IntPtr h,IntPtr l){
   int pid;GetWindowThreadProcessId(h,out pid);if(pid!=id)return true;
   var text=new StringBuilder(128);GetWindowText(h,text,128);if(text.ToString().TrimEnd('！','!',' ')!=title.TrimEnd('！','!',' '))return true;
   GetClassName(h,text,128);if(text.ToString()!="#32770"||GetDlgItem(h,1)==IntPtr.Zero)return true;
   found=h;return false;
  },IntPtr.Zero);return found;
 }
 async void Relay47(int id){
  if(pending47||id!=launched47)return;
  var notice=StartupBox47(id,"免责声明！");
  var error=StartupBox47(id,"自动连接失败");
  if(notice==IntPtr.Zero&&error==IntPtr.Zero)return;
  pending47=true;
  try{
   if(notice!=IntPtr.Zero){
    ShowWindowAsync(notice,0);
    if(StartupBox47(id,"免责声明！")==notice)
     PostMessage(notice,273,1,GetDlgItem(notice,1));
    return;
   }
   if(GetDlgItem(error,2)==IntPtr.Zero)return;
   var text=new StringBuilder(2048);IntPtr ret;var label=GetDlgItem(error,65535);if(label!=IntPtr.Zero)ReadText25(label,13,new IntPtr(2048),text,2,200,out ret);
   ShowWindowAsync(error,0);
   if(await view.ExecuteScriptAsync("typeof localNotice==='function'")!="true")return;
   var message=text.Length>5?text.ToString():"请确认模拟器和游戏已启动，并检查连接方式。";
   var key="reply"+Guid.NewGuid().ToString("N");
   if(await view.ExecuteScriptAsync("localNotice("+json.Serialize(message+"\n确定重试，取消则停止自动连接。")+",'自动连接失败','warning','okcancel').then(x=>window."+key+"=x);true")!="true")throw new Exception();
   while(!closing&&StartupBox47(id,"自动连接失败")==error){
    await Task.Delay(180);var ans=await view.ExecuteScriptAsync("window."+key);
    if(ans!="true"&&ans!="false")continue;
    int result=ans=="true"?1:2;
    if(StartupBox47(id,"自动连接失败")==error)PostMessage(error,273,result,GetDlgItem(error,result));
    break;
   }
  }catch{if(error!=IntPtr.Zero&&StartupBox47(id,"自动连接失败")==error)ShowWindowAsync(error,9);if(notice!=IntPtr.Zero&&StartupBox47(id,"免责声明！")==notice)ShowWindowAsync(notice,9);}
  finally{pending47=false;}
 }
 delegate void WinEvent48(IntPtr hook,uint evt,IntPtr hwnd,int obj,int child,uint thread,uint time);
 [DllImport("user32")] static extern IntPtr SetWinEventHook(uint first,uint last,IntPtr module,WinEvent48 cb,uint pid,uint thread,uint flags);
 [DllImport("user32")] static extern bool UnhookWinEvent(IntPtr hook);
 WinEvent48 handler48;
 IntPtr hook48;
 void Observe48(int id){
  if(InvokeRequired){BeginInvoke(new Action(()=>Observe48(id)));return;}
  if(hook48!=IntPtr.Zero)UnhookWinEvent(hook48);
  handler48=delegate(IntPtr h,uint evt,IntPtr hwnd,int obj,int child,uint thread,uint time){
   if(obj!=0||child!=0||revealBBC||closing||launched47!=id||hwnd==IntPtr.Zero)return;
   var b=new StringBuilder(128);GetWindowText(hwnd,b,128);
   if(b.ToString().TrimEnd('！','!',' ')!="免责声明")return;
   GetClassName(hwnd,b,128);
   if(b.ToString()=="#32770"){ShowWindowAsync(hwnd,0);Relay47(id);}
  };
  hook48=SetWinEventHook(0x8000,0x8002,IntPtr.Zero,handler48,(uint)id,0,0);
 }
 void WatchOriginal(){
  FormClosed+=delegate{if(hook48!=IntPtr.Zero)UnhookWinEvent(hook48);};
  var timer=new System.Windows.Forms.Timer{Interval=180};
  timer.Tick+=delegate{
   var proc=engine;
   if(revealBBC||proc==null||closing)return;
   try{
    if(proc.HasExited)return;Relay47(proc.Id);
    var h=Window(proc.Id,false);
    if(h!=IntPtr.Zero&&IsWindowVisible(h)&&!revealBBC)ShowWindowAsync(h,0);
   }catch(InvalidOperationException){}
  };
  FormClosed+=delegate{timer.Dispose();};
  timer.Start();
 }
 void SetOriginal(bool visible){
 var p=engine;
 if(p==null||p.HasExited)throw new Exception("原版 BBC 尚未启动");
 var h=Window(p.Id,false);if(h==IntPtr.Zero)h=AssistedWindow54(p.Id);
 if(h==IntPtr.Zero)throw new Exception("未找到 BBC 主窗口");
 revealBBC=visible;
 var folder=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"BBCPlus","link");
 var path=Path.Combine(folder,"status");
 if(File.Exists(path)){
  var state=(System.Collections.Generic.Dictionary<string,object>)new System.Web.Script.Serialization.JavaScriptSerializer().DeserializeObject(File.ReadAllText(path));
  if(state.ContainsKey("pid")&&Convert.ToInt32(state["pid"])==p.Id&&Convert.ToInt32(state["version"])==38){
   var token=(string)state["token"];
   if(System.Text.RegularExpressions.Regex.IsMatch(token,"^[a-f0-9]{32}$")){
    var flag=Path.Combine(folder,token+".visible");
    if(visible){File.WriteAllText(flag,"1");return;}
    if(File.Exists(flag))File.Delete(flag);
   }
  }
 }
 ShowWindowAsync(h,visible?9:0);if(visible){var d=Window(p.Id,true);if(d!=IntPtr.Zero)ShowWindowAsync(d,9);}
 }
 async void BeginLink(){
#if !TEST
 if(Interlocked.Exchange(ref linking,1)!=0)return;
 try{await Task.Run(()=>Link());}catch(Exception ex){linkStatus="接入失败 · "+ex.Message+"，可在功能页显示原版";}finally{assist54=false;linking=0;}
#endif
 }
 void Link(){
 var file=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"BBCPlus","link","status");
 var exe=Path.Combine(bbc,@"dist\BBchannel64\BBchannel.exe");
 var script=Path.Combine(root,"Bridge.py");
 if(!File.Exists(script))throw new Exception("缺少 Bridge.py");
 using(var sha=System.Security.Cryptography.SHA256.Create())
 if(BitConverter.ToString(sha.ComputeHash(File.ReadAllBytes(script))).Replace("-","")!=BridgeDigest.Value)throw new Exception("Bridge.py 版本不符");
 Process proc=null;bool own=false;
 foreach(var x in Process.GetProcessesByName("BBchannel")){
 if(!String.Equals(x.MainModule.FileName,exe,StringComparison.OrdinalIgnoreCase))continue;
 if(proc!=null)throw new Exception("多个 BBC 实例，请手动接入");proc=x;}
 if(proc==null){linkStatus="正在启动 BBC";proc=Process.Start(new ProcessStartInfo(exe){WorkingDirectory=bbc,UseShellExecute=false,WindowStyle=ProcessWindowStyle.Hidden});own=true;launched47=proc.Id;Observe48(proc.Id);}
 revealBBC=false;engine=proc;IntPtr main=IntPtr.Zero,opened=IntPtr.Zero;int step=0,attempts=0;bool shown54=false;
 for(int i=0;i<120;i++){
 if(step!=1||opened!=IntPtr.Zero)Thread.Sleep(400);
 if(proc.HasExited)throw new Exception("BBC 已退出");
 if(File.Exists(file)&&(DateTime.UtcNow-File.GetLastWriteTimeUtc(file)).TotalSeconds<4&&File.ReadAllText(file).Contains("\"version\": 38")&&File.ReadAllText(file).Contains("\"pid\": "+proc.Id+",")){
 SetOriginal(false);linkStatus="BBC 已断开";return;}
 if(pending47||own&&(StartupBox47(proc.Id,"免责声明！")!=IntPtr.Zero||StartupBox47(proc.Id,"自动连接失败")!=IntPtr.Zero)){i--;Thread.Sleep(120);continue;}
 if(step==0){
 main=Window(proc.Id,false);
 if(assist54){
  var alt=AssistedWindow54(proc.Id);if(alt!=IntPtr.Zero)main=alt;
  if(main!=IntPtr.Zero&&!shown54){revealBBC=true;ShowWindowAsync(main,9);shown54=true;i=0;}
 }
 if(main==IntPtr.Zero)continue;
 if(own&&!revealBBC)ShowWindowAsync(main,0);
 var m=GetMenu(main);int f=FindItem(m,"文件");
 if(f<0&&assist54)for(int j=0;j<GetMenuItemCount(m);j++){var sm=GetSubMenu(m,j);if(sm!=IntPtr.Zero&&FindItem(sm,"运行测试代码")>=0&&FindItem(sm,"打开队伍配置")>=0){f=j;break;}}
 if(f<0)continue;
 var sub=GetSubMenu(m,f);int k=FindItem(sub,"运行测试代码");if(k<0&&GetMenuItemCount(sub)==3){using(var sha=System.Security.Cryptography.SHA256.Create())if(BitConverter.ToString(sha.ComputeHash(File.ReadAllBytes(exe))).Replace("-","")=="7B0664DD3213CB761B16F0E87D798229A45125367D21478B25F497AD4D67A736")k=2;}if(k<0)continue;
 int id=GetMenuItemID(sub,k);if(id<0)throw new Exception("无法定位运行测试代码菜单");
 var other=Window(proc.Id,true);
 if(other!=IntPtr.Zero){ShowWindowAsync(other,9);throw new Exception("请关闭已打开的文件框，再点重新接入 BBC");}
 linkStatus="正在接入 BBC";
 if(!PostMessage(main,273,id,IntPtr.Zero))throw new Exception("请检查权限");step=1;
 }else if(step==1){
 var d=Window(proc.Id,true);
 if(opened==IntPtr.Zero){
  for(int n=0;d==IntPtr.Zero&&n<40;n++){Thread.Sleep(10);d=Window(proc.Id,true);}
 }
 if(d==IntPtr.Zero)continue;
 if(opened==IntPtr.Zero||opened==d)ShowWindowAsync(d,0);
 if(opened==IntPtr.Zero){opened=d;linkStatus="等待文件框就绪";for(int n=0;n<35;n++){Thread.Sleep(20);if(IsWindowVisible(d)&&Window(proc.Id,true)==d)ShowWindowAsync(d,0);}continue;}
 if(opened!=d)throw new Exception("文件框已切换，请重新接入");
 if(!FillScript(d,script)){
  if(++attempts<12)continue;
  PostMessage(d,273,2,GetDlgItem(d,2));
  throw new Exception("文件名输入框未就绪，已取消，请重新接入");
 }
 Thread.Sleep(500);
 if(Window(proc.Id,true)!=opened||!FillScript(d,script,true)){
  if(++attempts<12)continue;
  if(Window(proc.Id,true)==opened)PostMessage(opened,273,2,GetDlgItem(opened,2));throw new Exception("插件路径未能保持，请重新接入");
 }
 if(!PostMessage(d,273,1,GetDlgItem(d,1)))throw new Exception("文件框无法确认，请检查权限");
 step=2;attempts=0;linkStatus="等待 Bridge";
 }else if(step==2&&Window(proc.Id,true)==opened&&++attempts>=6){
  if(FillScript(opened,script,true))PostMessage(opened,273,2,GetDlgItem(opened,2));
  throw new Exception("文件框没有确认加载，请重新接入");
 }
 }
 throw new Exception(step==0?(main==IntPtr.Zero?"未检测到 BBC 主窗口，请检查原版启动提示":"未找到文件菜单中的运行测试代码"):step==1?"BBC 未打开插件选择窗口":"已提交 Bridge.py，但未收到在线确认");
 }
}




