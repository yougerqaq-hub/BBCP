using System;
using System.IO;
using System.Windows.Forms;
partial class Studio {
 void FirstShortcut115(){
  var marker=Path.Combine(local113,"shortcut-choice-"+Channel113);
  if(File.Exists(marker))return;
  try{
   string label=Channel113=="isolated"?"BBC Plus 隔离版":"BBC Plus";
   string desktop=Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
   if(String.IsNullOrEmpty(desktop)||!Directory.Exists(desktop))return;
   string target=Path.Combine(desktop,label+".lnk");
   if(File.Exists(target))target=Path.Combine(desktop,label+" (BBCP).lnk");
   bool yes=MessageBox.Show(this,"是否为 "+label+" 创建桌面快捷方式？",label,
        MessageBoxButtons.YesNo,MessageBoxIcon.Question)==DialogResult.Yes;
   if(yes){
    if(File.Exists(target))throw new IOException("已有同名快捷方式，请先检查桌面。");
    dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell",true));
    dynamic shortcut=shell.CreateShortcut(target);
    shortcut.TargetPath=Application.ExecutablePath;
    shortcut.WorkingDirectory=root;
    shortcut.IconLocation=Application.ExecutablePath+",0";
    shortcut.Description=label;
    shortcut.Save();
    if(!File.Exists(target))throw new IOException("无法写入桌面。");
   }
   File.WriteAllText(marker,yes?"yes":"no");
  }catch(Exception ex){
   MessageBox.Show(this,"桌面快捷方式设置失败。"+ex.Message,"BBC Plus",MessageBoxButtons.OK,MessageBoxIcon.Warning);
  }
 }
}
