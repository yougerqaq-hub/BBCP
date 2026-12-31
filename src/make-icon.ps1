param([string]$OutputFile)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$src=[Drawing.Image]::FromFile((Resolve-Path "$PSScriptRoot\bbcp.png").Path)
$sizes=16,20,24,32,40,48,64,96,128,256
$fs=[IO.File]::Create($OutputFile)
$writer=New-Object IO.BinaryWriter($fs)
try {
 $writer.Write([uint16]0)
 $writer.Write([uint16]1)
 $writer.Write([uint16]$sizes.Count)
 $offset=6+16*$sizes.Count
 $frames=@()
 foreach($size in $sizes){
  $bmp=New-Object Drawing.Bitmap($size,$size)
  $graphics=[Drawing.Graphics]::FromImage($bmp)
  $stream=New-Object IO.MemoryStream
  try{
   $graphics.InterpolationMode=[Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
   $graphics.PixelOffsetMode=[Drawing.Drawing2D.PixelOffsetMode]::HighQuality
   $scale=$size/[double][math]::Max($src.Width,$src.Height)
   $w=[int]($src.Width*$scale)
   $h=[int]($src.Height*$scale)
   $graphics.DrawImage($src,[int](($size-$w)/2),[int](($size-$h)/2),$w,$h)
   $bmp.Save($stream,[Drawing.Imaging.ImageFormat]::Png)
   $frame=$stream.ToArray()
   $frames+=,$frame
   $writer.Write([byte]($size%256))
   $writer.Write([byte]($size%256))
   $writer.Write([uint16]0)
   $writer.Write([uint16]1)
   $writer.Write([uint16]32)
   $writer.Write([uint32]$frame.Length)
   $writer.Write([uint32]$offset)
   $offset+=$frame.Length
  }finally{$stream.Dispose();$graphics.Dispose();$bmp.Dispose()}
 }
 foreach($frame in $frames){$writer.Write([byte[]]$frame)}
}finally{$writer.Dispose();$src.Dispose()}
