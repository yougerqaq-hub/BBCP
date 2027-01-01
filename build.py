"""Build plugin-only release archives with .NET Framework 4.8 on Windows."""
import json,hashlib,os,re,subprocess,sys,zipfile
from pathlib import Path
os.chdir(Path(__file__).resolve().parent)
src=Path('src')
csc=Path(os.environ['WINDIR'])/'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
refs=Path(os.environ.get('BBCP_WEBVIEW2','../plugin/plus05'))
def compile_cs(*args):
 subprocess.run([str(csc),'/nologo','/target:winexe','/platform:x64','/optimize+','/codepage:65001','/r:System.IO.Compression.dll','/r:System.IO.Compression.FileSystem.dll',*args],check=True)
def text(p):return p.read_text('utf8')
version=re.search(r'AssemblyInformationalVersion\("([0-9.]+)"',text(src/'Live101.cs'))[1]
def generate(channel):
 iso=channel=='isolated'
 build=Path('out')/channel
 build.mkdir(parents=True,exist_ok=True)
 def write(name,content):
  file=build/name
  file.parent.mkdir(parents=True,exist_ok=True)
  if iso:
   content=content.replace('"BBCPlus"','"BBCPlusWeeklyTest"').replace("'BBCPlus'","'BBCPlusWeeklyTest'").replace("'BBCPlus/link/","'BBCPlusWeeklyTest/link/").replace('BBCPlusCache','BBCPlusIsolatedCache').replace('BBC Plus '+version+'   ·','BBC Plus '+version+' 隔离测试 ·')
   if file.name=='Bridge.py':content=content.replace("folder_name='plugin'","folder_name='WeeklyTest'")
  file.write_bytes(content.encode())
  return file
 members=[]
 for path in sorted(Path('plugin').rglob('*.py')):
  rel=path.relative_to('plugin')
  data=text(Path('isolated/weekly.py') if iso and path.name=='weekly.py' else path)
  compile(data,str(path),'exec')
  members.append(write(rel,data))
 digest=hashlib.sha256((build/'Bridge.py').read_bytes()).hexdigest().upper()
 cs=[write('BridgeDigest.cs','internal static class BridgeDigest { internal const string Value="'+digest+'"; }')]
 for f in sorted(src.glob('*.cs')):cs.append(write(f.name,text(f)))
 app=text(src/'app.js')
 if iso:
  app=text(Path('isolated/week.js'))+app[app.index('const $=s=>'):]
  app=app.replace(' if(i===7)return weeklyPage(back)',text(Path('isolated/panel.js')).rstrip())
 js=write('app.js',app)
 subprocess.run(['node','--check',str(js)],check=True)
 compile_cs('/define:WORKER','/out:'+str(build/'apply.exe'),str(build/'Install.cs'))
 exe=build/'BBCPlus.exe'
 subprocess.run(['powershell.exe','-NoProfile','-NonInteractive','-File','src/make-icon.ps1',str((build/'BBCP.ico').resolve())],check=True)
 compile_cs('/define:'+channel.upper(),'/win32icon:'+str(build/'BBCP.ico'),'/r:Microsoft.CSharp.dll','/out:'+str(exe),'/resource:'+str(build/'apply.exe')+',apply.exe','/resource:src/bbcp.png,bbcp.png','/resource:src/embed-index.html,index.html','/resource:src/embed-style.css,style.css','/resource:'+str(js)+',app.js','/r:System.Web.Extensions.dll',*['/r:'+str(refs/('Microsoft.Web.WebView2.'+n+'.dll')) for n in ['Core','WinForms']],*map(str,cs))
 members.append(exe)
 assert len(members)==7
 archive=Path('out')/('BBCP-'+channel+'-'+version+'-win64.zip')
 with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED) as z:
  for member in members:z.write(member,member.relative_to(build).as_posix())
 print(archive,hashlib.sha256(archive.read_bytes()).hexdigest())
 return dict(name=archive.name,size=archive.stat().st_size,digest="sha256:"+hashlib.sha256(archive.read_bytes()).hexdigest(),browser_download_url=release+"/download/v"+version+"/"+archive.name)
if __name__=='__main__':
 release='https://github.com/yougerqaq-hub/BBCP/releases'
 manifest=dict(tag_name='v'+version,html_url=release+'/tag/v'+version,draft=False,prerelease=False,assets=[generate(name) for name in ['stable','isolated']])
 Path('out/BBCP-update.json').write_text(json.dumps(manifest,indent=2),'utf8')
