using System;
using System.IO;
using System.Diagnostics;
using System.Windows.Forms;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;
using Obj=System.Collections.Generic.Dictionary<string,object>;
partial class Studio {
 static string local113{get{return Path.Combine(ReportDir(),"LocalData");}}
 static string ReportDir(){
  var file=Path.Combine(root,"cache-path.txt");
  return File.Exists(file)?File.ReadAllText(file).Trim():Path.Combine(root,"Cache");
 }
 bool cacheTask, moving113;
 System.Windows.Forms.Timer dayTimer;
 DateTime cacheDay=DateTime.Today;
 string RunStorage(string input){
  var python=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),@".cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe");
  var info=new ProcessStartInfo(python,"-B -X utf8 retention.py"){
   WorkingDirectory=Path.Combine(root,"weekly","maps104"),UseShellExecute=false,CreateNoWindow=true,
   RedirectStandardInput=true,RedirectStandardOutput=true,StandardOutputEncoding=utf};
  using(var p=Process.Start(info)){
   var bytes=utf.GetBytes(input);
   p.StandardInput.BaseStream.Write(bytes,0,bytes.Length);p.StandardInput.Close();
   string s=p.StandardOutput.ReadToEnd();p.WaitForExit();
   if(p.ExitCode!=0||s.Length==0)throw new Exception("缓存服务未完成");
   return s;
  }
 }
 bool Busy113(){
  if(cacheTask||weeklyBusy||replayFolder!=null||capturing104||(recorder!=null&&!recorder.HasExited))return true;
  var f=Path.Combine(local113,"link","status");
  if(File.Exists(f)&&(DateTime.UtcNow-File.GetLastWriteTimeUtc(f)).TotalSeconds<8){
   var s=(Obj)Read(f);
   return Convert.ToBoolean(Get(s,"running"))||Convert.ToBoolean(Get(s,"stopping"));
  }
  return false;
 }
 async Task Sweep113(string action){
  try{
   var request=json.Serialize(new {action=action});
   var result=await Task.Run(()=>RunStorage(request));
   var obj=json.Deserialize<Obj>(result);
   if(Get(obj,"error")!=null)Debug.WriteLine(Get(obj,"error"));
  }catch(Exception ex){Debug.WriteLine(ex);}
 }
 async Task CacheClock(){
  var init=await Task.Run(()=>RunStorage("{\"action\":\"startup\"}"));
  var status=json.Deserialize<Obj>(init);
  if(Get(status,"error")!=null)throw new IOException("本地资源初始化失败，未启动 WebView。"+Get(status,"error"));
  dayTimer=new System.Windows.Forms.Timer{Interval=1000};
  dayTimer.Tick+=async(o,e)=>{
   try{
    if(moving113)return;
    string flag=Path.Combine(local113,"link","cache-finish");
    if(File.Exists(flag)&&replayFolder==null){File.Delete(flag);await Sweep113("finish");}
    if(DateTime.Today>cacheDay&&!Busy113()){cacheDay=DateTime.Today;await Sweep113("daily");}
   }catch{}
  };
  dayTimer.Start();
 }
 async void StorageRequest(CoreWebView2WebResourceRequestedEventArgs e){
  var def=e.GetDeferral();
  bool owner=false;
  try{
   if(moving113)throw new Exception("缓存正在迁移");
   Obj q;
   using(var rd=new StreamReader(e.Request.Content??Stream.Null,utf))q=json.Deserialize<Obj>(rd.ReadToEnd());
   string a=Convert.ToString(Get(q,"action"));
   if(a=="open"){
    Directory.CreateDirectory(ReportDir());
    Process.Start(new ProcessStartInfo("explorer.exe","\""+ReportDir()+"\""){UseShellExecute=false});
    Reply(e,new {ok=true});return;
   }
   if(a=="move"||a=="reset"||a=="clear"){
    if(Busy113())throw new Exception("请在作战和录制结束后操作");
    if(a=="move"){
     using(var picker=new FolderBrowserDialog{Description="选择存放 BBCPlusCache 的文件夹"}){
      if(picker.ShowDialog(this)!=DialogResult.OK){Reply(e,new {cancel=true});return;}
      q["path"]=picker.SelectedPath;
     }
    }
    if(Busy113())throw new Exception("请在作战和录制结束后操作");
    moving113=owner=true;
   }
   var request=json.Serialize(q);
   var result=await Task.Run(()=>RunStorage(request));
   Reply(e,json.Deserialize<Obj>(result));
  }catch(Exception ex){Reply(e,new {error=ex.Message});}
  finally{if(owner)moving113=false;def.Complete();}
 }
}
