using System;
using System.IO;
using System.Text.RegularExpressions;
using System.Diagnostics;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;
partial class Studio {
    Process recorder;
    string replayFolder;
    string ReplayRoot(){return Path.Combine(ReportDir(),"Replay");}
    string ReplayFlag(){return Path.Combine(local113,"link","replay-active");}
    void EndReplay(){
        if(replayFolder==null)return;
        File.WriteAllText(Path.Combine(replayFolder,"stop"),"");
        if(File.Exists(ReplayFlag())&&File.ReadAllText(ReplayFlag())==replayFolder)File.Delete(ReplayFlag());
        replayFolder=null;
    }
    void ReplayRequest(string path,CoreWebView2WebResourceRequestedEventArgs e){
        if(path=="replay-open"){
            Directory.CreateDirectory(ReplayRoot());
            Process.Start(new ProcessStartInfo(ReplayRoot()){UseShellExecute=true});
        }else if(path=="replay-start"){
            if(recorder!=null&&!recorder.HasExited)throw new Exception("上次录像仍在结束");
            EndReplay();
            replayFolder=Path.Combine(ReplayRoot(),DateTime.Now.ToString("yyyyMMdd-HHmmss-fff"));
            Directory.CreateDirectory(replayFolder);
            var folder=Path.Combine(root,"weekly","maps104");
            var python=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),@".cache\codex-runtimes\codex-primary-runtime\dependencies\python\pythonw.exe");
            var info=new ProcessStartInfo(python,"-X utf8 replay.py \""+replayFolder+"\" "+Process.GetCurrentProcess().Id){
                WorkingDirectory=folder,UseShellExecute=false,CreateNoWindow=true};
            info.EnvironmentVariables["PYTHONPATH"]=Path.GetFullPath(Path.Combine(folder,@"..\vision48"));
            recorder=Process.Start(info);
            File.WriteAllText(ReplayFlag(),replayFolder);
        }else if(path=="replay-stop")EndReplay();
        else if(path=="replay-event"&&replayFolder!=null){
            using(var reader=new StreamReader(e.Request.Content??Stream.Null,utf)){
                File.AppendAllText(Path.Combine(replayFolder,"ui.jsonl"),reader.ReadToEnd()+Environment.NewLine,utf);
            }
        }
        Reply(e,new {active=replayFolder!=null&&recorder!=null&&!recorder.HasExited});
    }
    bool weeklyBusy;
    Process weekProcess;
    void StopWeek(){if(weekProcess!=null&&!weekProcess.HasExited)weekProcess.Kill();}
    async void WeeklyRequest(CoreWebView2WebResourceRequestedEventArgs e){
        if(weeklyBusy){Reply(e,new {error="周常读取中"});return;}
        weeklyBusy=true;
        var def=e.GetDeferral();
        try{
            var folder=Path.Combine(root,"weekly","maps104");
            var python=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),@".cache\codex-runtimes\codex-primary-runtime\dependencies\python\pythonw.exe");
            if(!File.Exists(python)||!File.Exists(Path.Combine(folder,"weekly.py")))throw new Exception("未找到本机周常组件");
            string args;
            using(var reader=new StreamReader(e.Request.Content??Stream.Null,utf)){args=reader.ReadToEnd();}
            if(args.Length!=0&&!Regex.IsMatch(args,@"\A(?:[a-f0-9]{24} (ap|runs) [0-9]{1,3}( settle)?|retry [a-f0-9]{32} [0-9]{1,3}) (50|75|100|150|200|300|500)\z"))throw new Exception("无效周常方案");
            var info=new ProcessStartInfo(python,"-X utf8 weekly.py "+args){
                WorkingDirectory=folder,UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true,RedirectStandardError=true,
                StandardOutputEncoding=utf,StandardErrorEncoding=utf
            };
            info.EnvironmentVariables["PYTHONPATH"]=Path.GetFullPath(Path.Combine(folder,@"..\vision48"));
            using(var child=Process.Start(info)){
                weekProcess=child;
                var output=child.StandardOutput.ReadToEndAsync();
                var err=child.StandardError.ReadToEndAsync();
                if(!await Task.Run(()=>child.WaitForExit(240000))){
                    child.Kill();throw new Exception("读取超时，请检查模拟器");
                }
                string body=await output;
                string detail=await err;
                if(child.ExitCode!=0||String.IsNullOrWhiteSpace(body))throw new Exception("周常组件运行失败 "+detail);
                foreach(string line in body.Split('\n'))if(line.StartsWith("WEEK_RESULT=")){Reply(e,json.DeserializeObject(line.Substring(12)));return;}
                throw new Exception("未收到周常结果");
            }
        }catch(Exception ex){Reply(e,new {error=ex.Message});}
        finally{weekProcess=null;weeklyBusy=false;def.Complete();}
    }
}
