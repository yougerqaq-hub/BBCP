using Microsoft.Web.WebView2.Core;using System;
using System.IO;
using System.Diagnostics;
using System.Text;
using System.Threading.Tasks;
using System.Net;
using System.Web.Script.Serialization;
partial class Studio {
 static string bondRoot{get{return Path.Combine(root,"Bond");}}
 static readonly object bondLock=new object();
 static readonly string[] bondFiles={"servants.json","cn.json","ces.json","names/traits.json","announcement.txt","cn_unavailable.txt","update.txt"};
 static byte[] RemoteBond(string file){
  ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
  var req=(HttpWebRequest)WebRequest.Create("https://raw.githubusercontent.com/pikaball/fgo-calc/master/data/"+file);
  req.Timeout=9000;req.ReadWriteTimeout=9000;req.AllowAutoRedirect=false;req.UserAgent="BBCPlus-Bond";
  using(var response=req.GetResponse())using(var input=response.GetResponseStream())using(var ms=new MemoryStream()){
   var buf=new byte[16384];int n;
   while((n=input.Read(buf,0,buf.Length))>0){ms.Write(buf,0,n);if(ms.Length>5000000)throw new Exception("数据文件超过限制");}
   return ms.ToArray();
  }
 }
 static long BondStamp(string dir){return long.Parse(File.ReadAllText(Path.Combine(dir,"update.txt")).Trim());}
 static string RunBond(string input,bool validate){
  var si=new ProcessStartInfo(Path.Combine(bondRoot,"Calculator.exe"),validate?"validate":""){
   WorkingDirectory=bondRoot,UseShellExecute=false,CreateNoWindow=true,RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true,StandardOutputEncoding=utf,StandardErrorEncoding=utf};
  using(var p=Process.Start(si)){
   var stdout=p.StandardOutput.ReadToEndAsync();var stderr=p.StandardError.ReadToEndAsync();
   var bytes=utf.GetBytes(input);p.StandardInput.BaseStream.Write(bytes,0,bytes.Length);p.StandardInput.Close();
   if(!p.WaitForExit(validate?10000:60000)){p.Kill();throw new Exception("计算超时，请缩小搜索范围");}
   if(p.ExitCode!=0)throw new Exception("计算器异常 "+stderr.Result);
   return stdout.Result;
  }
 }
 static string BondWork(string path,string body){
  string data=Path.Combine(bondRoot,"data"),backup=Path.Combine(bondRoot,"previous"),next=Path.Combine(bondRoot,"incoming");
  lock(bondLock){if(!Directory.Exists(data)&&Directory.Exists(backup))Directory.Move(backup,data);}
  if(path=="bond/run"){lock(bondLock)return RunBond(body,false);}
  if(path!="bond/check"&&path!="bond/update")throw new Exception("未知请求");
  long current=BondStamp(data);
#if TEST
  long remote=current+86400;
#else
  long remote=long.Parse(utf.GetString(RemoteBond("update.txt")).Trim());
#endif
  if(path=="bond/update"&&remote>current){
   if(body!=remote.ToString())throw new Exception("数据版本已变动，请重新检查");
   lock(bondLock){
    Directory.CreateDirectory(Path.Combine(next,"names"));
    #if TEST
    foreach(string file in bondFiles)File.Copy(Path.Combine(data,file),Path.Combine(next,file),true);
    File.WriteAllText(Path.Combine(next,"update.txt"),remote.ToString());
#else
    foreach(string file in bondFiles)File.WriteAllBytes(Path.Combine(next,file),RemoteBond(file));
#endif
    if(BondStamp(next)!=remote)throw new Exception("版本不一致，已保留原数据");
    foreach(var server in new[]{"CN","JP"})RunBond("{\"Server\":\""+server+"\"}",true);
    if(Directory.Exists(backup)){
     foreach(string file in bondFiles)File.Delete(Path.Combine(backup,file));
     Directory.Delete(Path.Combine(backup,"names"));Directory.Delete(backup);
    }
    Directory.Move(data,backup);
    try{Directory.Move(next,data);}catch{Directory.Move(backup,data);throw;}
    current=remote;
   }
  }
  return new JavaScriptSerializer().Serialize(new {current=current,remote=remote});
 }
 async void BondRequest(CoreWebView2WebResourceRequestedEventArgs e,string path){
  var d=e.GetDeferral();
  try{
   string body="";
   if(e.Request.Content!=null)using(var r=new StreamReader(e.Request.Content,utf))body=r.ReadToEnd();
   string result=await Task.Run(()=>BondWork(path,body));
   Reply(e,new MemoryStream(utf.GetBytes(result)));
  }catch(Exception ex){Reply(e,new {error=ex.Message},"application/json",400);}
  finally{d.Complete();}
 }
}


