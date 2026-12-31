using System;
using System.IO;
using System.IO.Compression;
using System.Diagnostics;
using System.Collections.Generic;
using System.Security.Cryptography;
using System.Linq;

internal class Install {
 public static string Hash(string path){
  using(var f=File.OpenRead(path))using(var sha=SHA256.Create())
   return BitConverter.ToString(sha.ComputeHash(f)).Replace("-","").ToLowerInvariant();
 }
 static void Guard(string p){
  if((File.GetAttributes(p)&FileAttributes.ReparsePoint)!=0)throw new IOException("不支持链接目录");
 }
 public static void Apply(string root,string zip,string expected,string version,string channel){
  if(Hash(zip)!=expected)throw new IOException("更新包摘要不匹配");
  Guard(root);Guard(Path.Combine(root,"weekly"));Guard(Path.Combine(root,"weekly","maps104"));
  var allowed=new HashSet<string>{"BBCPlus.exe","Bridge.py","weekly/maps104/live.py","weekly/maps104/replay.py","weekly/maps104/retention.py","weekly/maps104/route.py","weekly/maps104/weekly.py"};
  string tmp=Path.Combine(root,".bbcp-"+Guid.NewGuid().ToString("N"));
  Directory.CreateDirectory(tmp);
  var todo=new List<string>();
  using(var archive=ZipFile.OpenRead(zip)){
   foreach(var file in archive.Entries){
    if(!allowed.Remove(file.FullName)||file.Length>16777216)throw new IOException("文件清单不符");
    var path=Path.Combine(tmp,Path.GetFileName(file.FullName));
    file.ExtractToFile(path);
    todo.Add(file.FullName);
   }
  }
  if(allowed.Count!=0)throw new IOException("更新文件不完整");
  var info=FileVersionInfo.GetVersionInfo(Path.Combine(tmp,"BBCPlus.exe"));
  if(info.FileVersion!=version+".0"||info.ProductName!="BBCP-"+channel)throw new IOException("版本或发布通道不符");
  var exe=Path.Combine(root,"BBCPlus.exe");
  var old=FileVersionInfo.GetVersionInfo(exe);
  if(old.ProductName!=info.ProductName||new Version(old.FileVersion)>=new Version(info.FileVersion))throw new IOException("安装版本不匹配");
  var done=new Stack<string>();
  try{
   foreach(var name in todo.OrderBy(n=>n=="BBCPlus.exe"?1:0)){
    var dst=Path.Combine(root,name);
    Guard(dst);
    var src=Path.Combine(tmp,Path.GetFileName(name));
    File.Replace(src,dst,src+".old");
    done.Push(name);
   }
  }catch{
   while(done.Count>0){
    string n=done.Pop();
    File.Replace(Path.Combine(tmp,Path.GetFileName(n)+".old"),Path.Combine(root,n),null);
   }
   throw;
  }
  foreach(string name in done)File.Delete(Path.Combine(tmp,Path.GetFileName(name)+".old"));
  Directory.Delete(tmp);
 }
#if WORKER
 static int Main(string[] args){
  string dir=AppDomain.CurrentDomain.BaseDirectory;
  try{
   try{Process.GetProcessById(int.Parse(args[0])).WaitForExit();}catch(ArgumentException){}
   Apply(Directory.GetParent(dir.TrimEnd('\\')).FullName,Path.Combine(dir,"package.zip"),args[1],args[2],args[3]);
   File.Delete(Path.Combine(dir,"package.zip"));
   File.WriteAllText(Path.Combine(dir,"result.txt"),"已安装 "+args[2]);
   if(args.Length==5&&args[4]=="restart"){
    var root=Directory.GetParent(dir.TrimEnd('\\')).FullName;
    try{Process.Start(new ProcessStartInfo(Path.Combine(root,"BBCPlus.exe")){WorkingDirectory=root,UseShellExecute=false});}
    catch(Exception){return 2;}
   }
   return 0;
  }catch(Exception ex){File.WriteAllText(Path.Combine(dir,"result.txt"),"更新失败 "+ex.Message);return 1;}
 }
#endif
}
