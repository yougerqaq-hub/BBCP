using System;
using System.IO;
using System.IO.Compression;
using System.Collections.Generic;
using System.Web.Script.Serialization;
class Tests {
 static void Reject(Action act){
  try{act();}catch(IOException){return;}
  throw new Exception("Accepted invalid input");
 }
 static void Main(string[] args){
  var obj=new JavaScriptSerializer().Deserialize<Dictionary<string,object>>("{\"assets\":[{\"name\":\"a\"}]}");
  Console.WriteLine(obj["assets"].GetType());
  string dir=args[0],zip=args[1],hash=Install.Hash(zip);
  string marker=Path.Combine(dir,"Cache","keep");
  Directory.CreateDirectory(Path.GetDirectoryName(marker));
  File.WriteAllText(marker,"safe");
  Reject(()=>Install.Apply(dir,zip,"incorrect","1.1.3","stable"));
  Reject(()=>Install.Apply(dir,zip,hash,"1.1.3","isolated"));
  string bad=Path.Combine(dir,"bad.zip");
  using(var archive=ZipFile.Open(bad,ZipArchiveMode.Create))archive.CreateEntry("../ignored");
  Reject(()=>Install.Apply(dir,bad,Install.Hash(bad),"1.1.3","stable"));
  if(File.Exists(Path.Combine(dir,"ignored")))throw new Exception("unsafe path");
  using(var fail=File.Open(Path.Combine(dir,"weekly/maps104/weekly.py"),FileMode.Open,FileAccess.Read,FileShare.None)){
   Reject(()=>Install.Apply(dir,zip,hash,"1.1.3","stable"));
   if(File.ReadAllText(Path.Combine(dir,"Bridge.py"))!="before")throw new Exception("rollback failed");
  }
  Install.Apply(dir,zip,hash,"1.1.3","stable");
  Reject(()=>Install.Apply(dir,zip,hash,"1.1.3","stable"));
  if(File.ReadAllText(marker)!="safe")throw new Exception("user data changed");
  Console.WriteLine("Updater checks passed");
 }
}
