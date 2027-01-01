using System;
using System.IO;
using System.Drawing;
using System.Collections.Generic;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using System.Threading;
using System.Threading.Tasks;
using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Obj=System.Collections.Generic.Dictionary<string,object>;
[assembly:System.Reflection.AssemblyVersion("1.1.6.0")]
[assembly:System.Reflection.AssemblyFileVersion("1.1.6.0")]
[assembly:System.Reflection.AssemblyInformationalVersion("1.1.6")]
#if ISOLATED
[assembly:System.Reflection.AssemblyProduct("BBCP-isolated")]
#else
[assembly:System.Reflection.AssemblyProduct("BBCP-stable")]
#endif
partial class Studio : Form {
    static readonly string root=AppDomain.CurrentDomain.BaseDirectory;
    static readonly string bbc=Directory.GetParent(root.TrimEnd('\\')).FullName;
    static readonly UTF8Encoding utf=new UTF8Encoding(false);
    const string origin="https://bbcplus.invalid/";
    readonly JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=32000000,RecursionLimit=150};
    readonly Dictionary<string,string> images=new Dictionary<string,string>();
    readonly WebView2 view=new WebView2();
    CoreWebView2Environment env;
    Obj data;
    bool closing,allowClose;
    static string PathAt(string f){return Path.Combine(bbc,f);}
    object Read(string f){return json.DeserializeObject(File.ReadAllText(f,utf));}
    Obj Icons(string dir){
        var db=new Obj();
        string folder=PathAt(@"assets\"+dir);
        if(!Directory.Exists(folder))return db;
        var files=Directory.GetFiles(folder,"*.png");
        Array.Sort(files,StringComparer.Ordinal);
        foreach(var f in files){
            if((File.GetAttributes(f)&FileAttributes.ReparsePoint)!=0)continue;
            string key="img/"+images.Count;
            images.Add(key,f);db[Path.GetFileNameWithoutExtension(f)]=key;
        }
        return db;
    }
    static object Get(Obj o,string k){object v;return o.TryGetValue(k,out v)?v:null;}
    Obj Catalog(){
        var faces=Icons("servantface");var outfits=Icons("masterequip");
        var masters=(Obj)Read(PathAt("master_info.json"));
        var db=new Obj();var plans=new Obj();var cards=new Obj();
        foreach(var pair in masters)((Obj)pair.Value)["pic"]=Get(outfits,pair.Key+"_0")??Get(outfits,pair.Key+"_1");
        foreach(string server in new[]{"CH","JP","CNTW"}){
            string path=PathAt("servant_info_"+server+".json");
            if(!File.Exists(path))continue;
            var servants=(Obj)Read(path);
            foreach(var pair in servants){
                var s=(Obj)pair.Value;
                var variants=new List<object>();
                for(int i=1;i<=12;i++){var im=Get(faces,pair.Key+"_"+i);if(im!=null)variants.Add(im);}
                s["art101"]=variants;
                s["pic"]=Get(faces,pair.Key+"_1")??(variants.Count>0?variants[0]:null);
            }
            db[server]=servants;
        }
        foreach(var row in (Obj)Read(PathAt("scripts_settings.json")))
            if(row.Value is Obj&&((Obj)row.Value).ContainsKey("servant_0_name"))plans["当前配置 · "+row.Key]=row.Value;
        foreach(string dir in new[]{"settings","strategy"}){
            if(!Directory.Exists(PathAt(dir)))continue;
            foreach(string path in Directory.GetFiles(PathAt(dir),"*.json")){
                if((File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0)continue;
                object item;
                try{item=Read(path);}catch(Exception){continue;}
                string key=Path.GetFileNameWithoutExtension(path);
                if(dir=="settings"&&item is Obj&&((Obj)item).ContainsKey("servant_0_name"))plans[key]=item;
                if(dir=="strategy"&&item is object[])foreach(object o in (object[])item){
                    var t=o as Obj;
                    if(t!=null&&t.ContainsKey("strategy"))cards[(Get(t,"tag") as string)??key]=t["strategy"];
                }
            }
        }
        if(plans.Count==0)throw new Exception("没有可读取的 BBC 方案。");
        return new Obj{{"icons",Icons("servant_skill")},{"plans",plans},{"cards",cards},{"servants",db},{"master",masters},{"equip",Icons(@"assist\assist_equip")},{"tags",Icons(@"assist\assist_tags")}};
    }
    object Commit(Obj q){
        string name=((string)q["name"]).Trim();
        var plan=(Obj)q["plan"];
        if(!Regex.IsMatch(name,@"\A[\w \-·（）()【】\[\]「」]{1,80}\z")||!plan.ContainsKey("servant_0_name")||!plan.ContainsKey("master_equip")||!plan.ContainsKey("assistIdx"))throw new Exception("请检查方案名称与编队字段");
        string key="Plus-"+name,folder=PathAt("settings"),target=Path.Combine(folder,key+".json");
        if((File.GetAttributes(folder)&FileAttributes.ReparsePoint)!=0)throw new Exception("方案目录异常");
        if(File.Exists(target))throw new Exception("同名方案已存在，请换名。");
        var bytes=utf.GetBytes(json.Serialize(plan));
        using(var stream=new FileStream(target,FileMode.CreateNew,FileAccess.Write))stream.Write(bytes,0,bytes.Length);
        ((Obj)data["plans"])[key]=plan;
        return new {file=key+".json"};
    }
    void Reply(CoreWebView2WebResourceRequestedEventArgs e,object value,string mime="application/json",int code=200){
        var stream=value as Stream;
        if(stream==null)stream=new MemoryStream(utf.GetBytes(json.Serialize(value)));
        e.Response=env.CreateWebResourceResponse(stream,code,code==200?"OK":"Error","Content-Type: "+mime+"\r\nCache-Control: no-store\r\nContent-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'\r\n");
    }
    bool capturing104;
    void Diagnostic104(string text){
        try{
            var dir=Directory.CreateDirectory(ReportDir());
            string file=Path.Combine(dir.FullName,"Plus-"+DateTime.Now.ToString("yyyyMMdd-HHmmss-fff")+"-"+Guid.NewGuid().ToString("N").Substring(0,6));
            File.WriteAllText(file+".log",text,utf);
            if(capturing104||view.CoreWebView2==null)return;
            capturing104=true;
            BeginInvoke(new Action(async delegate{
                try{
                    using(var ms=new MemoryStream()){
                        await view.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,ms);
                        if(File.Exists(file+".log"))File.WriteAllBytes(file+".png",ms.ToArray());
                    }
                }catch(Exception ex){try{File.AppendAllText(file+".log",Environment.NewLine+"界面截图失败 "+ex.Message,utf);}catch{}}
                finally{capturing104=false;}
            }));
        }catch{capturing104=false;}
    }
    void Resource(object sender,CoreWebView2WebResourceRequestedEventArgs e){
        try{
            string url=e.Request.Uri;
            if(!url.StartsWith(origin,StringComparison.Ordinal)){Reply(e,null,"text/plain",403);return;}
            string path=url.Substring(origin.Length);
            if(path=="bbcp-update" && e.Request.Method=="POST"){UpdateRequest113(e);return;}
#if ISOLATED
            if(path=="map-test"&&e.Request.Method=="POST"){
                var folder=Path.Combine(root,"weekly","maps104");
                var python=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),@".cache\codex-runtimes\codex-primary-runtime\dependencies\python\pythonw.exe");
                var proc=new System.Diagnostics.ProcessStartInfo(python,"-X utf8 maptest.py"){WorkingDirectory=folder,UseShellExecute=false,CreateNoWindow=true};
                proc.EnvironmentVariables["PYTHONPATH"]=Path.GetFullPath(Path.Combine(folder,@"..\vision48"));
                System.Diagnostics.Process.Start(proc);
                Reply(e,true);return;
            }
#endif
            if(path=="diagnostic"&&e.Request.Method=="POST"){
                using(var reader=new StreamReader(e.Request.Content,utf)){
                    string detail=reader.ReadToEnd();
                    if(detail.Length>24000)throw new Exception("诊断内容过长");
                    Diagnostic104(detail);
                }
                Reply(e,true);return;
            }
            if(path=="stop-week" && e.Request.Method=="POST"){StopWeek();Reply(e,true);return;}
            if(path=="cache-config"&&e.Request.Method=="POST"){StorageRequest(e);return;}
            if(moving113 && (path=="weekly"||path=="replay-start"||path=="cache-task"||path=="link"&&e.Request.Method=="POST"))throw new Exception("缓存正在迁移");
            if(path=="cache-task"&&e.Request.Method=="POST"){
                using(var rd=new StreamReader(e.Request.Content,utf))cacheTask=rd.ReadToEnd()=="on";
                if(!cacheTask&&replayFolder==null){var background=Sweep113("finish");}
                Reply(e,true);return;
            }
            if(path.StartsWith("replay-") && e.Request.Method=="POST"){ReplayRequest(path,e);return;}
            if(path=="weekly" && e.Request.Method=="POST"){WeeklyRequest(e);return;}
            if(path=="open-reports"&&e.Request.Method=="POST"){
                Directory.CreateDirectory(ReportDir());
                System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(ReportDir()){UseShellExecute=true});
                Reply(e,true);return;
            }
            if(path=="sigil-edit" && e.Request.Method=="POST"){
                Obj q;using(var reader=new StreamReader(e.Request.Content,utf))q=(Obj)json.DeserializeObject(reader.ReadToEnd());
                string action=(string)q["action"],leaf=(string)q["leaf"];
                var m=Regex.Match(leaf,@"^\[([^\[\]]+)\](W(\d+)H(\d+)DXL(\d+)(?:DXR(?<r>\d+)DYT(?<t>\d+)|DYT(?<t>\d+)DXR(?<r>\d+))DYB(\d+)CON(\d+)\.png)\z",RegexOptions.IgnoreCase);
                if(!m.Success||Path.GetFileName(leaf)!=leaf||leaf.IndexOfAny(Path.GetInvalidFileNameChars())>=0)throw new Exception("请选择 BBC 制作的带位置参数的纹章 PNG");
                string dir=PathAt(@"assets\battle\customCommandCard");
                Directory.CreateDirectory(dir);
                if((File.GetAttributes(dir)&FileAttributes.ReparsePoint)!=0)throw new Exception("不支持链接目录");
                string file=Path.Combine(dir,leaf),dest=file;
                if(action=="import"){
                    file=dest=Path.Combine(dir,Regex.Replace(leaf,@"DYT(\d+)DXR(\d+)","DXR$2DYT$1"));
                    byte[] buf=Convert.FromBase64String((string)q["data"]);
                    if(buf.Length>4194304||buf.Length<24||BitConverter.ToString(buf,0,8)!="89-50-4E-47-0D-0A-1A-0A")throw new Exception("需要 4 MB 以内的 PNG");
                    int w=int.Parse(m.Groups[3].Value),h=int.Parse(m.Groups[4].Value),l=int.Parse(m.Groups[5].Value),r=int.Parse(m.Groups["r"].Value),t=int.Parse(m.Groups["t"].Value),b=int.Parse(m.Groups[6].Value);
                    if(w>8192||h>8192||r>w||b>h||r<=l||b<=t||buf[16]+buf[17]+buf[20]+buf[21]!=0||buf[18]*256+buf[19]!=r-l||buf[22]*256+buf[23]!=b-t)throw new Exception("图片尺寸和纹章位置参数不符");
                    using(var stream=new MemoryStream(buf))using(var img=new Bitmap(stream)){
                        if(File.Exists(file))throw new Exception("模板已存在，请勿重复导入");
                        using(var f=new FileStream(file,FileMode.CreateNew,FileAccess.Write))f.Write(buf,0,buf.Length);
                    }
                }else{
                    if(!File.Exists(file)||(File.GetAttributes(file)&FileAttributes.ReparsePoint)!=0)throw new Exception("找不到本地模板，请刷新");
                    if(action=="rename"){
                        string name=((string)q["name"]).Trim();
                        if(!Regex.IsMatch(name,@"^[\p{L}\p{N} _-]{1,36}$"))throw new Exception("名称限 1–36 个汉字、字母、数字、空格、下划线或短横线");
                        dest=Path.Combine(dir,"["+name+"]"+m.Groups[2].Value);
                    }else if(action=="remove"){
                        File.Delete(file);
                        Reply(e,new {deleted=true});return;
                    }else throw new Exception("未知操作");
                    if(File.Exists(dest))throw new Exception("模板已存在");
                    File.Move(file,dest);
                }
                Reply(e,new {file=dest});return;
            }
            if(path.StartsWith("bond/")){BondRequest(e,path);return;}
            if(e.Request.Method=="POST"&&path=="save"){
                string body;
                using(var r=new StreamReader(e.Request.Content,utf))body=r.ReadToEnd();
                Reply(e,Commit((Obj)json.DeserializeObject(body)));return;
            }

            if(path=="ce-save"&&e.Request.Method=="POST"){
                Obj q;using(var r=new StreamReader(e.Request.Content,utf))q=(Obj)json.DeserializeObject(r.ReadToEnd());
                string n=((string)q["name"]).Trim();
                if(n.Length<1||n.Length>40||n.IndexOfAny(Path.GetInvalidFileNameChars())>=0||n.EndsWith(".")||Regex.IsMatch(n,@"^(con|nul|aux|prn|com\d|lpt\d)(\.|$)",RegexOptions.IgnoreCase))throw new Exception("请更换礼装名称");
                string target=Path.Combine(PathAt(@"assets\assist\assist_equip"),n+".png");
                if(File.Exists(target))throw new Exception("已有同名礼装，请换一个名称");
                byte[] png=Convert.FromBase64String((string)q["png"]);
                using(var ms=new MemoryStream(png))using(var pic=new Bitmap(ms)){
                    if(pic.Width!=237||pic.Height!=68)throw new Exception("礼装尺寸异常");
                    using(var rgb=new Bitmap(237,68,System.Drawing.Imaging.PixelFormat.Format24bppRgb)){
                        using(var g=Graphics.FromImage(rgb))g.DrawImageUnscaled(pic,0,0);
                        using(var f=new FileStream(target,FileMode.CreateNew,FileAccess.Write))rgb.Save(f,System.Drawing.Imaging.ImageFormat.Png);
                    }
                }
                Reply(e,new {name=n});return;
            }
            if(path=="ce-manage"&&e.Request.Method=="POST"){
                Obj q;using(var r=new StreamReader(e.Request.Content,utf))q=(Obj)json.DeserializeObject(r.ReadToEnd());
                string old=(string)q["old"],name=(string)q["name"];
                bool remove=name==null;
                var catalog=(Obj)data["equip"];
                if(!catalog.ContainsKey(old)||old.IndexOfAny(Path.GetInvalidFileNameChars())>=0)throw new Exception("礼装已变更，请刷新");
                if(!remove&&(name.Trim()!=name||name.Length<1||name.Length>40||name.IndexOfAny(Path.GetInvalidFileNameChars())>=0||name.EndsWith(".")||Regex.IsMatch(name,@"^(con|nul|aux|prn|com\d|lpt\d)(\.|$)",RegexOptions.IgnoreCase)))throw new Exception("请更换礼装名称");
                string dir=PathAt(@"assets\assist\assist_equip"),checks=PathAt(@"assets\assist\equip_check");
                var moves=new List<string[]>();
                string bin=Path.Combine(root,"RemovedCE",Guid.NewGuid().ToString());
                foreach(string suffix in new[]{".png","_0.png","_1.png"}){
                    string folder=suffix==".png"?dir:checks;
                    string src=Path.Combine(folder,old+suffix);
                    string dst=remove?Path.Combine(bin,old+suffix):Path.Combine(folder,name+suffix);
                    if(File.Exists(dst))throw new Exception("已有同名礼装或识别图，请更换名称");
                    if(!File.Exists(src)){if(folder==dir)throw new Exception("找不到原图，请刷新");continue;}
                    if((File.GetAttributes(src)&FileAttributes.ReparsePoint)!=0)throw new Exception("不支持链接文件");
                    moves.Add(new[]{src,dst});
                }
                if(remove)Directory.CreateDirectory(bin);
                int done=0;
                try{foreach(var m in moves){File.Move(m[0],m[1]);done++;}}
                catch{while(done>0){var m=moves[--done];File.Move(m[1],m[0]);}throw;}
                string key=(string)catalog[old];catalog.Remove(old);
                if(!remove){catalog[name]=key;images[key]=moves[0][1];}
                Reply(e,catalog);return;
            }
            if(path=="sigil-save"&&e.Request.Method=="POST"){
                Obj q;using(var r=new StreamReader(e.Request.Content,utf))q=(Obj)json.DeserializeObject(r.ReadToEnd());
                string name=((string)q["name"]).Trim();
                if(!Regex.IsMatch(name,@"^[\p{L}\p{N} _-]{1,36}$"))throw new Exception("请输入 1–36 个汉字、字母、数字、空格或短横线");
                int w=Convert.ToInt32(q["w"]),h=Convert.ToInt32(q["h"]),l=Convert.ToInt32(q["l"]),rgt=Convert.ToInt32(q["r"]),t=Convert.ToInt32(q["t"]),b=Convert.ToInt32(q["b"]),con=Convert.ToInt32(q["con"]);
                if(w<1||h<1||w>8192||h>8192||l<0||t<0||rgt>w||b>h||rgt-l<5||b-t<5||con<1||con>99)throw new Exception("请重新框选纹章并检查置信度");
                string folder=PathAt(@"assets\battle\customCommandCard");
                Directory.CreateDirectory(folder);
                string file=Path.Combine(folder,String.Format("[{0}]W{1}H{2}DXL{3}DXR{4}DYT{5}DYB{6}CON{7:D2}.png",name,w,h,l,rgt,t,b,con));
                if(File.Exists(file))throw new Exception("已有同名同位置模板，请换个名称");
                using(var stream=new MemoryStream(Convert.FromBase64String((string)q["png"])))
                using(var img=new Bitmap(stream)){
                    if(img.Width!=rgt-l||img.Height!=b-t)throw new Exception("模板尺寸与选区不一致，请重新框选");
                    using(var rgb=new Bitmap(img.Width,img.Height,System.Drawing.Imaging.PixelFormat.Format24bppRgb)){
                        using(var g=Graphics.FromImage(rgb))g.DrawImageUnscaled(img,0,0);
                        using(var f=new FileStream(file,FileMode.CreateNew,FileAccess.Write))rgb.Save(f,System.Drawing.Imaging.ImageFormat.Png);
                    }
                }
                Reply(e,new Obj{{"file",file}});return;
            }
            if(path=="sigil-list"){
                string dir=PathAt(@"assets\battle\customCommandCard");
                var files=Directory.Exists(dir)?Directory.GetFiles(dir,"*.png"):new string[0];
                Array.Sort(files,(a,b)=>File.GetLastWriteTimeUtc(b).CompareTo(File.GetLastWriteTimeUtc(a)));
                Reply(e,files);return;
            }
            if(path=="tag-list"&&e.Request.Method=="POST"){
                var icons=Icons(@"assist\assist_tags");var paths=new Obj();
                foreach(var item in icons)paths[item.Key]=images[(string)item.Value];
                Reply(e,new {icons,paths});return;
            }
            if((path=="tag-file"||path=="drop-file")&&e.Request.Method=="POST"){
                bool tag=path=="tag-file";
                using(var dlg=new OpenFileDialog{Multiselect=tag,RestoreDirectory=true,InitialDirectory=PathAt(tag?@"assets\assist\assist_tags":@"assets\drop"),Filter=tag?"PNG|*.png":"PNG / JPG|*.png;*.jpg;*.jpeg"}){
                    var files=dlg.ShowDialog(this)==DialogResult.OK?dlg.FileNames:new string[0];
                    Reply(e,new {files});return;
                }
            }
            if(path=="equip-list"){
                var list=new Obj();
                var prev=(Obj)data["equip"];
                string dir=PathAt(@"assets\assist\assist_equip");
                if(Directory.Exists(dir))foreach(string img in Directory.GetFiles(dir,"*.png")){
                    if((File.GetAttributes(img)&FileAttributes.ReparsePoint)!=0)continue;
                    string name=Path.GetFileNameWithoutExtension(img);
                    string key=Get(prev,name) as string;
                    if(key==null){key="img/"+images.Count;images.Add(key,img);}
                    list[name]=key;
                }
                data["equip"]=list;Reply(e,list);return;
            }
            if(System.Text.RegularExpressions.Regex.IsMatch(path,@"^apple/(gold|silver|blue|copper)\.png$")){Reply(e,new MemoryStream(File.ReadAllBytes(PathAt(@"assets\UIimage\"+path.Substring(6)))),"image/png");return;}
            if(path=="fp.png"){var image=Path.Combine(root,"local-ui",path);if(File.Exists(image))Reply(e,new MemoryStream(File.ReadAllBytes(image)),"image/png");else Reply(e,null,"text/plain",404);return;}
            if((path=="showBBC"||path=="hideBBC")&&e.Request.Method=="POST"){SetOriginal(path=="showBBC");Reply(e,true);return;}
            if(path=="startBridge"&&e.Request.Method=="POST"){
                assist54=true;BeginLink();Reply(e,new {script=Path.Combine(root,"Bridge.py")});return;
            }
            if(path=="retry"&&e.Request.Method=="POST"){BeginLink();Reply(e,true);return;} if(path=="link"||path.StartsWith("ce-shot/")){
#if TEST
                string folder=Path.Combine(root,"link");
#else
                string folder=Path.Combine(local113,"link");
#endif
                string file=Path.Combine(folder,"status");
                if(!File.Exists(file)||(DateTime.UtcNow-File.GetLastWriteTimeUtc(file)).TotalSeconds>5)throw new Exception(linkStatus);
                var status=(Obj)Read(file);
                if(Convert.ToInt32(Get(status,"version"))!=38)throw new Exception("正在更新接入");
                if(!status.ContainsKey("prefs55")&&!status.ContainsKey("ready"))throw new Exception("旧版 Bridge 不支持双向同步，请退出 BBC 和 Plus 后重新启动");
                if(path.StartsWith("ce-shot/")){
                    string key=path.Substring(8);
                    if(!Regex.IsMatch(key,"^[a-f0-9]{32}$")||key!=(string)Get(status,"shot"))throw new Exception("截图已过期");
                    string fp=Path.Combine(folder,key+".png");
                    var bytes=File.ReadAllBytes(fp);File.Delete(fp);Reply(e,new MemoryStream(bytes),"image/png");return;
                }
                var heartbeat=Path.Combine(folder,"plus-live");
                if((DateTime.UtcNow-File.GetLastWriteTimeUtc(heartbeat)).TotalSeconds>1)File.WriteAllText(heartbeat,"1",utf);
                if(e.Request.Method=="POST"){
                    var token=(string)status["token"];
                    if(!Regex.IsMatch(token,"^[a-f0-9]{32}$"))throw new Exception("会话无效");
                    string dest=token+".json";string tmp=Path.Combine(folder,Guid.NewGuid().ToString());
                    try{
                        using(var r=new StreamReader(e.Request.Content,utf)){
                            var q=(Obj)json.DeserializeObject(r.ReadToEnd());
                            if((string)q["token"]!=token)throw new Exception("BBC 会话已切换");
                            if(q.ContainsKey("answer")){
                                var pending=Get(status,"prompt") as Obj;
                                var id=(string)q["id"];
                                if(pending==null||!Regex.IsMatch(id,"^[a-f0-9]{32}$")||(string)pending["id"]!=id)throw new Exception("提示已失效");
                                dest=id+".reply";
                            }
                            File.WriteAllText(tmp,json.Serialize(q),utf);
                        }
                        if(File.Exists(Path.Combine(folder,dest))){Reply(e,new {error="BBC 正在处理上一条请求，请稍后重试"},"application/json",409);return;}
                        File.Move(tmp,Path.Combine(folder,dest));
                    }finally{if(File.Exists(tmp))File.Delete(tmp);}
                }
                Reply(e,status);return;
            }
            if(Regex.IsMatch(path,@"^bond-icon/[0-9]{1,10}$")){
                string icon=Path.Combine(root,"Bond","icons",path.Substring(10)+".png");
                if(File.Exists(icon)){Reply(e,new MemoryStream(File.ReadAllBytes(icon)),"image/png");return;}
            }
            if(path=="classes.png"){var image=Path.Combine(root,"local-ui",path);if(File.Exists(image))Reply(e,new MemoryStream(File.ReadAllBytes(image)),"image/png");else Reply(e,null,"text/plain",404);return;}
            if(path=="data"){Reply(e,data);return;}

            if(path==""||path=="style.css"||path=="app.js"){
                string f=path==""?"index.html":path;
                Reply(e,typeof(Studio).Assembly.GetManifestResourceStream(f),(path==""?"text/html":path=="app.js"?"text/javascript":"text/css")+"; charset=utf-8");return;
            }
            if(images.ContainsKey(path)){Reply(e,new MemoryStream(File.ReadAllBytes(images[path])),"image/png");return;}
            Reply(e,null,"text/plain",404);
        }catch(Exception ex){Reply(e,new {error=ex.Message},"application/json",400);}
    }
    Studio(){
        Updates113();
        Text="BBC Plus 1.1.6   ·   编队工作室";
        StartPosition=FormStartPosition.CenterScreen;
        FormBorderStyle=FormBorderStyle.FixedSingle;MaximizeBox=false;
        AutoScaleMode=AutoScaleMode.None;
        var screen=Screen.FromPoint(Cursor.Position).WorkingArea;
        double factor=Math.Min(Math.Sqrt(screen.Width*0.25*screen.Height/(1200.0*760)),Math.Min((screen.Width-20)/1200.0,(screen.Height-48)/760.0));
        ClientSize=new Size((int)(1200*factor),(int)(760*factor));
        StartPosition=FormStartPosition.Manual;
        Location=new Point(screen.Left+(screen.Width-Width)/2,screen.Top+(screen.Height-Height)/2);
        BackColor=Color.FromArgb(16,20,29);
        // Avoid the shell's cached file association when assigning the window icon.
        using(var stream=typeof(Studio).Assembly.GetManifestResourceStream("bbcp.png"))
        using(var image=new Bitmap(stream)){
            largeIcon=WindowIcon(image,SystemInformation.IconSize);
            smallIcon=WindowIcon(image,SystemInformation.SmallIconSize);
        }
        Icon=largeIcon;
        ShowIcon=true;
        Disposed+=(sender,args)=>{smallIcon.Dispose();largeIcon.Dispose();};
        view.Dock=DockStyle.Fill;view.DefaultBackgroundColor=BackColor;
        Controls.Add(view);
        Shown+=Start;FormClosing+=ClosingCheck;
    }
    readonly Icon smallIcon,largeIcon;
    [DllImport("user32.dll")]static extern bool DestroyIcon(IntPtr icon);
    [DllImport("user32.dll",EntryPoint="SendMessageW")]static extern IntPtr SetWindowIcon(IntPtr hwnd,int msg,IntPtr kind,IntPtr icon);
    static Icon WindowIcon(Bitmap image,Size size){
        using(var bitmap=new Bitmap(image,size)){
            IntPtr h=bitmap.GetHicon();
            try{return (Icon)Icon.FromHandle(h).Clone();}
            finally{DestroyIcon(h);}
        }
    }
    protected override void OnHandleCreated(EventArgs e){
        base.OnHandleCreated(e);
        if(largeIcon==null)return;
        SetWindowIcon(Handle,0x80,new IntPtr(1),largeIcon.Handle);
        SetWindowIcon(Handle,0x80,IntPtr.Zero,smallIcon.Handle);
    }
    static bool BackupNotice(string title,string msg,bool confirm){
        using(var win=new Form()){
            win.Text="BBC Plus";win.StartPosition=FormStartPosition.CenterScreen;win.ClientSize=new Size(460,240);
            win.BackColor=Color.FromArgb(24,31,44);win.ForeColor=Color.White;win.Font=new Font("Microsoft YaHei UI",10);
            win.FormBorderStyle=FormBorderStyle.FixedDialog;win.MaximizeBox=win.MinimizeBox=false;
            win.Controls.Add(new Label{Left=20,Top=16,Width=420,Height=32,Text="BBC Plus 插件  /  "+title,ForeColor=Color.Turquoise});
            win.Controls.Add(new TextBox{Left=20,Top=55,Width=420,Height=117,Text=msg,ReadOnly=true,Multiline=true,ScrollBars=ScrollBars.Vertical,BackColor=win.BackColor,ForeColor=Color.White,BorderStyle=BorderStyle.None});
            var ok=new Button{Left=350,Top=188,Width=88,Height=36,Text="确定",BackColor=Color.FromArgb(239,200,137),ForeColor=Color.Black,FlatStyle=FlatStyle.Flat,DialogResult=DialogResult.OK};
            win.Controls.Add(ok);
            if(confirm){
                var cancel=new Button{Left=248,Top=188,Width=88,Height=36,Text="取消",FlatStyle=FlatStyle.Flat,DialogResult=DialogResult.Cancel};
                win.Controls.Add(cancel);win.CancelButton=cancel;win.AcceptButton=cancel;
            }
            return win.ShowDialog()==DialogResult.OK;
        }
    }
    async Task<bool> NotifyPlus(string title,string message,bool confirm){
        try{
            var js="window.plusDecision=null;localNotice("+json.Serialize(message)+","+json.Serialize(title)+",'warning',"+(confirm?"'okcancel'":"'ok'")+").then(x=>window.plusDecision=x);true";
            if(await view.ExecuteScriptAsync(js)=="true"){
                for(;;){
                    await Task.Delay(180);
                    var reply=await view.ExecuteScriptAsync("window.plusDecision");
                    if(reply=="true"||reply=="false")return reply=="true";
                }
            }
        }catch{}
        return BackupNotice(title,message,confirm);
    }
    async void ClosingCheck(object sender,FormClosingEventArgs e){
        if(moving113){e.Cancel=true;return;}
        if(allowClose||view.CoreWebView2==null)return;
        e.Cancel=true;if(closing)return;closing=true;string exitReason=null;
        try{try{
            string result=await view.ExecuteScriptAsync("typeof cacheError==='undefined'||!cacheError");
            if(result=="false"&&!await NotifyPlus("缓存异常","临时配队缓存失败，退出会丢失未导出的修改。确定退出吗？",true))return;
#if !TEST
            if(weeklyBusy){
                if(!await NotifyPlus("正在导航","停止导航并退出BBC Plus？",true))return;
                await view.ExecuteScriptAsync("window.plusClosing=true;weekCancel=true");
                StopWeek();
            }
            var child=engine;
            if(child!=null&&!child.HasExited){
                var dir=Path.Combine(local113,"link");
                var info=(Obj)Read(Path.Combine(dir,"status"));
                var token=(string)info["token"];
                if(!Regex.IsMatch(token,"^[a-f0-9]{32}$")||Convert.ToInt32(Get(info,"pid"))!=child.Id)throw new Exception("BBC 会话未就绪");
                if(Get(info,"prompt")==null&&(Convert.ToBoolean(Get(info,"battle"))||Convert.ToBoolean(Get(info,"stopping")))){
                    if(Convert.ToBoolean(Get(info,"battle"))&&!Convert.ToBoolean(Get(info,"stopping"))){
                        if(!await NotifyPlus("战斗仍在运行","停止当前战斗和周常队列，并退出BBC Plus？",true))return;
                        await view.ExecuteScriptAsync("window.plusClosing=true;weekCancel=true");
                        var target=Path.Combine(dir,token+".json");
                        var tempStop=Path.Combine(dir,Guid.NewGuid().ToString());
                        try{
                            File.WriteAllText(tempStop,json.Serialize(new {action="停止",token=token,page=info["page"]}),utf);
                            File.Move(tempStop,target);
                        }finally{if(File.Exists(tempStop))File.Delete(tempStop);}
                    }
                    for(int n=0;n<32;n++){
                        await Task.Delay(250);
                        if(child.HasExited){allowClose=true;BeginInvoke(new Action(Close));return;}
                        info=(Obj)Read(Path.Combine(dir,"status"));
                        if((string)info["token"]!=token||Convert.ToInt32(info["pid"])!=child.Id)throw new Exception("BBC 会话已切换");
                        if(Get(info,"prompt")!=null)return;
                        if(!Convert.ToBoolean(info["running"])&&!Convert.ToBoolean(info["stopping"]))break;
                    }
                }

                string tool=Get(info,"tool") as string;
                if(Get(info,"prompt")==null && !String.IsNullOrEmpty(tool)){
                    if(!Convert.ToBoolean(info["stopping"])){
                        if(!await NotifyPlus("工具仍在运行",tool+" 已在后台运行。停止该工具并一起退出 BBC 和 Plus？",true))return;
                        var dest=Path.Combine(dir,token+".json");
                        var temp=Path.Combine(dir,Guid.NewGuid().ToString());
                        try{
                            File.WriteAllText(temp,json.Serialize(new {action="停止工具",tool=tool,token=token,page=info["page"]}),utf);
                            File.Move(temp,dest);
                        }finally{if(File.Exists(temp))File.Delete(temp);}
                    }
                    for(int i=0;i<40;i++){
                        await Task.Delay(250);
                        info=(Obj)Read(Path.Combine(dir,"status"));
                        if((string)info["token"]!=token||Convert.ToInt32(info["pid"])!=child.Id)throw new Exception("BBC 会话已切换");
                        if(Get(info,"prompt")!=null)return;
                        if(!Convert.ToBoolean(info["running"])&&!Convert.ToBoolean(info["stopping"]))break;
                    }
                }
                if(Get(info,"prompt")==null && !Convert.ToBoolean(Get(info,"battle")) && (Convert.ToBoolean(info["running"])||Convert.ToBoolean(info["stopping"])))
                    throw new Exception("原版任务仍未结束，单独退出不会停止该任务");
                if(Get(info,"prompt")!=null||Convert.ToBoolean(info["running"])||Convert.ToBoolean(info["stopping"])){

                    if(Get(info,"prompt")==null)await NotifyPlus("暂时无法退出","请先停止任务，再一起退出。",false);return;
                }
                await view.ExecuteScriptAsync("window.plusClosing=true");
                var exit=Path.Combine(dir,token+".exit");
                File.WriteAllText(exit,"",utf);
                if(!await Task.Run(()=>child.WaitForExit(8000))){
                    if(File.Exists(exit))File.Delete(exit);
                    throw new Exception("BBC 尚未退出，请检查是否还有任务或弹窗");
                }
            }
#endif
            allowClose=true;BeginInvoke(new Action(Close));
        }catch(Exception ex){exitReason=ex.Message;}
            if(exitReason!=null)Diagnostic104(exitReason);
            if(exitReason!=null&&engine!=null&&!engine.HasExited&&engine.Id==launched47&&
               String.Equals(engine.MainModule.FileName,Path.Combine(bbc,@"dist\BBchannel64\BBchannel.exe"),StringComparison.OrdinalIgnoreCase)){
                if(BackupNotice("BBC Plus退出超时","BBC Plus BBC 未能正常退出。强制结束本次启动的BBC Plus BBC 并关闭 Plus？未保存的更改可能丢失。",true)){
                    engine.Kill();
                    allowClose=true;BeginInvoke(new Action(Close));return;
                }
            }
            if(exitReason!=null&&await NotifyPlus("联动退出异常",exitReason+"。仅退出 Plus 并显示原版？",true)){
                try{SetOriginal(true);}catch{}
                allowClose=true;BeginInvoke(new Action(Close));
            }
        }finally{closing=false;if(!allowClose){restart115=false;ResetClosing();}}
    }
    async void ResetClosing(){try{await view.ExecuteScriptAsync("window.plusClosing=false");}catch{}}
    async void Start(object sender,EventArgs args){
        try{
            await CacheClock();
#if !TEST
            FirstShortcut115();
#endif

            var work=Task.Run(()=>Catalog());
            string cache=Path.Combine(local113,"WebView");
#if TEST
            cache=Path.Combine(root,"test-cache");Opacity=0;ShowInTaskbar=false;
#endif
            CoreWebView2Environment.SetLoaderDllFolderPath(Path.Combine(root,"plus05"));
            env=await CoreWebView2Environment.CreateAsync(null,cache);
            await view.EnsureCoreWebView2Async(env);
            data=await work;
            var web=view.CoreWebView2;
            using(var g=CreateGraphics())view.ZoomFactor=ClientSize.Width/1200.0*96/g.DpiX;
            web.Settings.IsZoomControlEnabled=false;
            web.Settings.AreDevToolsEnabled=false;
            web.Settings.AreDefaultContextMenusEnabled=false;
            web.Settings.AreBrowserAcceleratorKeysEnabled=false;
            web.Settings.IsStatusBarEnabled=false;
            web.Settings.AreHostObjectsAllowed=false;
            web.Settings.IsPasswordAutosaveEnabled=false;
            web.NavigationStarting+=(o,e)=>{if(e.Uri!=origin)e.Cancel=true;};
            web.NewWindowRequested+=(o,e)=>e.Handled=true;
            web.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
            web.WebResourceRequested+=Resource;
#if TEST
            web.NavigationCompleted+=Test;
#endif
#if !TEST
            WatchOriginal();BeginLink();
#endif
            FormClosed+=(sender2,args2)=>{try{EndReplay();}catch{}};
            web.Navigate(origin);
        }catch(Exception ex){Fail(ex.ToString());}
    }
    void Fail(string error){
#if TEST
        File.WriteAllText(Path.Combine(root,"test.log"),error);
#else
        Diagnostic104(error);BackupNotice("启动失败",error,false);
#endif
        allowClose=true;Close();
    }
#if TEST
    async void Test(object sender,CoreWebView2NavigationCompletedEventArgs args){
        try{
            for(int i=0;i<240;i++){
                await Task.Delay(125);
                var result=await view.ExecuteScriptAsync("document.title");
                if(result.Contains("SHOT43")){
                    await Task.Delay(420);
                    using(var fs=File.Create(Path.Combine(root,result.Trim('"')+".png")))await view.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,fs);
                    await view.ExecuteScriptAsync("document.title='NEXT43'");
                }
                if(result.Contains("PASS-PLUS")||result.Contains("FAIL")){Fail(result);return;}
            }
            Fail(await view.ExecuteScriptAsync("document.body.innerText.slice(0,500)"));
        }catch(Exception ex){Fail(ex.ToString());}
    }
#endif
    [DllImport("user32.dll")]static extern bool SetProcessDPIAware();
    [STAThread]static void Main(){
        SetProcessDPIAware();
        bool first;
        using(var mutex=new Mutex(true,@"Local\BBCPlusDesktop_"+root.GetHashCode(),out first)){
            if(!first){BackupNotice("重复启动","工作室已打开，请切换到现有窗口。",false);return;}
            Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
            var studio=new Studio();
            Application.ThreadException+=async(sender,e)=>{
                studio.Diagnostic104(e.Exception.ToString());
                await studio.NotifyPlus("桌面界面异常",e.Exception.Message+"。请在功能 → 系统操作 → 诊断文件夹查看详情。",false);
            };
            AppDomain.CurrentDomain.UnhandledException+=(sender,e)=>{
                try{var dir=Directory.CreateDirectory(ReportDir());File.WriteAllText(Path.Combine(dir.FullName,"Plus-"+DateTime.Now.ToString("yyyyMMdd-HHmmss-fff")+"-fatal.log"),Convert.ToString(e.ExceptionObject),utf);}catch{}
            };
            Application.Run(studio);
        }
    }
}



