using System;
using System.IO;
using System.Net;
using System.Diagnostics;
using System.Threading.Tasks;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Obj=System.Collections.Generic.Dictionary<string,object>;
partial class Studio {
 const string Repo113="yougerqaq-hub/BBCP";
#if ISOLATED
 const string Channel113="isolated";
#else
 const string Channel113="stable";
#endif
 static string Current113{get{return typeof(Studio).Assembly.GetName().Version.ToString(3);}}
 static string UpdateHome{get{return Path.Combine(root,".bbcp-update");}}
 static string UpdateFlag{get{return Path.Combine(local113,"automatic-update");}}
 bool Auto113{get{return File.Exists(UpdateFlag);}}
 string latest113="",error113="",digest113="";
 bool checking113=false;
 bool restart115=false;
 volatile int received116,total116;
 bool downloading116;
 static byte[] Fetch113(string url,int limit,Action<int> progress=null){
  ServicePointManager.SecurityProtocol|=SecurityProtocolType.Tls12;
  for(int i=0;i<5;i++){
   var r=(HttpWebRequest)WebRequest.Create(url);
   r.CachePolicy=new System.Net.Cache.RequestCachePolicy(System.Net.Cache.RequestCacheLevel.NoCacheNoStore);
   r.UserAgent="BBCP/"+Current113;if(url.StartsWith("https://api.github.com/"))r.Accept="application/vnd.github+json";r.Timeout=40000;r.ReadWriteTimeout=30000;r.AllowAutoRedirect=false;
   using(var resp=(HttpWebResponse)r.GetResponse()){
    if((int)resp.StatusCode>=300&&(int)resp.StatusCode<400){
     var u=new Uri(resp.Headers["Location"]);
     bool manifest=u.Host=="github.com"&&Regex.IsMatch(u.AbsolutePath,@"\A/"+Repo113+@"/releases/download/v\d+\.\d+\.\d+/BBCP-update\.json\z");
     if(u.Scheme!="https"||(!manifest&&u.Host!="release-assets.githubusercontent.com")||!u.IsDefaultPort)throw new Exception("非 GitHub 发布文件");
     url=u.AbsoluteUri;continue;
    }
    if(resp.StatusCode!=HttpStatusCode.OK||resp.ContentLength>limit)throw new Exception("发布文件异常");
    using(var stream=resp.GetResponseStream())using(var ms=new MemoryStream()){
     byte[] block=new byte[65536];int n;
     while((n=stream.Read(block,0,block.Length))>0){
      if(ms.Length+n>limit)throw new Exception("文件过大");
      ms.Write(block,0,n);if(progress!=null)progress((int)ms.Length);
     }
     return ms.ToArray();
    }
   }
  }
  throw new Exception("请求重定向过多");
 }
 string[] Check113(string approved){
  var api="https://api.github.com/repos/"+Repo113+"/releases/latest";
  byte[] data;
  try{data=Fetch113(api,1048576);}
  catch(WebException){
   data=Fetch113("https://github.com/"+Repo113+"/releases/latest/download/BBCP-update.json",65536);
  }
  var obj=new JavaScriptSerializer().Deserialize<Obj>(utf.GetString(data));
  var tag=(string)obj["tag_name"];
  if(!Regex.IsMatch(tag,@"\Av[0-9]{1,5}\.[0-9]{1,5}\.[0-9]{1,5}\z")||(bool)obj["draft"]||(bool)obj["prerelease"]||
    (string)obj["html_url"]!="https://github.com/"+Repo113+"/releases/tag/"+tag)throw new Exception("无效的 BBCP 正式发布");
  var version=tag.Substring(1);
  if(approved!=null&&version!=approved)throw new Exception("可用版本已变更，请重新检查并确认。");
  if(new Version(version)<=new Version(Current113)||approved==null)return new[]{version,""};
  var name="BBCP-"+Channel113+"-"+version+"-win64.zip";
  foreach(Obj asset in (System.Collections.IEnumerable)obj["assets"]){
   if((string)asset["name"]!=name)continue;
   string digest=Convert.ToString(Get(asset,"digest"));
   if(!Regex.IsMatch(digest,@"\Asha256:[0-9a-f]{64}\z"))throw new Exception("发布包没有有效的 SHA-256");
   var url="https://github.com/"+Repo113+"/releases/download/"+tag+"/"+name;
   if((string)asset["browser_download_url"]!=url)throw new Exception("来源不符");
   total116=Convert.ToInt32(asset["size"]);
   if(total116<=0||total116>16777216)throw new Exception("更新包大小异常");
   var bytes=Fetch113(url,total116,n=>received116=n);
   if(bytes.Length!=Convert.ToInt32(asset["size"]))throw new Exception("下载不完整");
   Directory.CreateDirectory(UpdateHome);
   if((File.GetAttributes(UpdateHome)&FileAttributes.ReparsePoint)!=0)throw new Exception("更新目录异常");
   string file=Path.Combine(UpdateHome,"package.zip");
   if(File.Exists(file))File.Delete(file);
   using(var stream=new FileStream(file,FileMode.CreateNew))stream.Write(bytes,0,bytes.Length);
   if(Install.Hash(file)!=digest.Substring(7))throw new Exception("下载校验失败");
   return new[]{version,digest.Substring(7)};
  }
  throw new Exception("该版本没有当前通道的更新包");
 }
 async Task CheckUpdate113(string approved){
  if(checking113||digest113!="")return;
  checking113=true;error113="";received116=total116=0;downloading116=approved!=null;
  try{
   var values=await Task.Run(()=>Check113(approved));
   latest113=values[0];digest113=values[1];
  }catch(Exception ex){error113=ex.Message;}
  finally{checking113=false;downloading116=false;}
 }
 async void BeginDownload116(string version){await CheckUpdate113(version);}
 void Updates113(){
  var log=Path.Combine(UpdateHome,"result.txt");
  try{if(File.Exists(log)){
   string result=File.ReadAllText(log);
   if(result.StartsWith("更新失败"))error113=result;
  }}catch(IOException){}

  FormClosed+=(o,e)=>{
   if(!restart115||digest113=="")return;
   try{
    var worker=Path.Combine(UpdateHome,"apply-"+Guid.NewGuid().ToString("N")+".exe");
    using(var s=typeof(Studio).Assembly.GetManifestResourceStream("apply.exe"))
    using(var f=new FileStream(worker,FileMode.CreateNew))s.CopyTo(f);
    Process.Start(new ProcessStartInfo(worker,Process.GetCurrentProcess().Id+" "+digest113+" "+latest113+" "+Channel113+(restart115?" restart":"")){UseShellExecute=false,CreateNoWindow=true});
   }catch(Exception ex){Debug.WriteLine(ex);}
  };
 }
 async void UpdateRequest113(CoreWebView2WebResourceRequestedEventArgs e){
  var d=e.GetDeferral();
  try{
   string op;
   using(var rd=new StreamReader(e.Request.Content??Stream.Null,utf))op=rd.ReadToEnd();
   if(op=="history"){
    var url="https://raw.githubusercontent.com/"+Repo113+"/changelog/CHANGELOG.md";
    var notes=await Task.Run(()=>utf.GetString(Fetch113(url,262144)));
    Reply(e,new {current=Current113,notes=notes});
    return;
   }
   if(op=="on"){Directory.CreateDirectory(local113);File.WriteAllText(UpdateFlag,"1");}
   if(op=="off")File.Delete(UpdateFlag);
   if(op=="check"||op=="on"||(op=="poll"&&Auto113))await CheckUpdate113(null);
   if(op.StartsWith("install:")){
    string approved=op.Substring(8);
    if(checking113||digest113!=""||approved==""||approved!=latest113||new Version(approved)<=new Version(Current113))
     throw new Exception("请重新检查更新。");
    BeginDownload116(approved);
   }
   if(op=="restart"){
    if(digest113==""||closing||moving113||Busy113())throw new Exception("请在作战、录制和迁移结束后重启。");
    restart115=true;
    Reply(e,new {ok=true});
    BeginInvoke(new Action(Close));return;
   }
   Reply(e,new {current=Current113,latest=latest113,enabled=Auto113,pending=digest113!="",checking=checking113,downloading=downloading116,received=received116,total=total116,error=error113,channel=Channel113,available=latest113!=""&&new Version(latest113)>new Version(Current113)});
  }catch(Exception ex){Reply(e,new {error=ex.Message});}
  finally{d.Complete();}
 }
}
