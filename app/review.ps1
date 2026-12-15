param([string[]]$Paths,[switch]$Hands)
Add-Type -AssemblyName System.Drawing
$cellWidth=396
$cellHeight=132
$columnCount=3
if(-not $Hands){$cellWidth=185;$cellHeight=208;$columnCount=6}
$height=[Math]::Ceiling($Paths.Count/$columnCount)*$cellHeight
$board=[Drawing.Bitmap]::new([int]($cellWidth*$columnCount),[int]$height)
$g=[Drawing.Graphics]::FromImage($board)
$g.Clear([Drawing.Color]::White)
$g.InterpolationMode=[Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$font=[Drawing.Font]::new("Arial",9)
$i=0
foreach($file in $Paths){
  $im=[Drawing.Image]::FromFile($file)
  $x=($i%$columnCount)*$cellWidth
  $y=[Math]::Floor($i/$columnCount)*$cellHeight
  if($Hands){
    # Inspect both outer silhouettes without touching the source.
    $mini=[Drawing.Bitmap]::new($im,256,256)
    $max=0
    $center=53
    foreach($j in 26..91){
      $weight=0
      foreach($u in 0..48){
        if($mini.GetPixel($u,$j).GetBrightness() -lt .91){$weight++}
        if($mini.GetPixel((255-$u),$j).GetBrightness() -lt .91){$weight++}
      }
      if($weight -gt $max){$max=$weight;$center=$j}
    }
    $mini.Dispose()
    foreach($side in 0..1){
      $edge=if($side -eq 0){0}else{.75}
      $rect=[Drawing.Rectangle]::new(($x+196*$side),$y,194,114)
      $from=[Drawing.Rectangle]::new(($im.Width*$edge),($im.Height*($center/256-.075)),($im.Width*.25),($im.Height*.15))
      $g.DrawImage($im,$rect,$from,[Drawing.GraphicsUnit]::Pixel)
    }
  }else{
    $ratio=[Math]::Min($cellWidth/$im.Width,($cellHeight-18)/$im.Height)
    $g.DrawImage($im,[int]$x,[int]$y,[int]($im.Width*$ratio),[int]($im.Height*$ratio))
  }
  $g.DrawString(("$i  "+[IO.Path]::GetFileName($file).Substring(5,6)),$font,[Drawing.Brushes]::Black,$x,($y+$cellHeight-17))
  $im.Dispose()
  $i++
}
$memory=[IO.MemoryStream]::new()
$board.Save($memory,[Drawing.Imaging.ImageFormat]::Jpeg)
[Convert]::ToBase64String($memory.ToArray())
$board.Dispose()
$memory.Dispose()
