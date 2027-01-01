$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot\.."
$csc="$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$dest=New-Item -ItemType Directory -Path ("out\test-"+[Guid]::NewGuid())
New-Item -ItemType Directory -Path "$dest\weekly\maps104" | Out-Null
[IO.File]::WriteAllText("$dest\old.cs",'[assembly:System.Reflection.AssemblyProduct("BBCP-stable")][assembly:System.Reflection.AssemblyFileVersion("1.1.5.0")]class Dummy{static void Main(){}}')
& $csc /nologo "/out:$dest\BBCPlus.exe" "$dest\old.cs"
foreach($n in 'weekly','live','route','retention','replay'){[IO.File]::WriteAllText("$dest\weekly\maps104\$n.py","before")}
[IO.File]::WriteAllText("$dest\Bridge.py","before")
& $csc /nologo /codepage:65001 /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll /r:System.Web.Extensions.dll /out:out/test.exe tests\UpdateTests.cs src\Install.cs
if($LASTEXITCODE){throw 'build failed'}
& out/test.exe $dest.FullName (Resolve-Path out/BBCP-stable-1.1.6-win64.zip).Path
if($LASTEXITCODE){throw 'test failed'}

