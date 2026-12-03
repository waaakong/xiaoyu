param([Parameter(Mandatory=$true)][string]$ImagePath,[switch]$DiscardDialog,[switch]$Readback)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$ocrType = [Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
$language = [Windows.Globalization.Language,Windows.Foundation,ContentType=WindowsRuntime]::new('zh-Hans-CN')
$engine = $ocrType::TryCreateFromLanguage($language)
if ($null -eq $engine) { throw '需要 Windows 简体中文 OCR 语言包' }

$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and
  $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1
function Read-Operation($operation,[type]$resultType) {
  $task = $asTask.MakeGenericMethod($resultType).Invoke($null,@($operation))
  if (!$task.Wait(5000)) { throw 'Windows OCR 超时' }
  return $task.Result
}

$item = Get-Item -LiteralPath $ImagePath
if ($item.PSIsContainer -or $item.Length -gt 12MB -or $item.Extension -notin '.png','.jpg','.jpeg') {
  throw '请选择 12 MB 以内的 PNG 或 JPEG 图片'
}
$fileType = [Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]
$readType = [Windows.Storage.Streams.IRandomAccessStreamWithContentType,Windows.Storage.Streams,ContentType=WindowsRuntime]
$decoderType = [Windows.Graphics.Imaging.BitmapDecoder,Windows.Foundation,ContentType=WindowsRuntime]
$bitmapType = [Windows.Graphics.Imaging.SoftwareBitmap,Windows.Foundation,ContentType=WindowsRuntime]
$resultType = [Windows.Media.Ocr.OcrResult,Windows.Foundation,ContentType=WindowsRuntime]
$file = Read-Operation ($fileType::GetFileFromPathAsync($item.FullName)) $fileType
$stream = Read-Operation ($file.OpenReadAsync()) $readType
$bitmap = $null
try {
  $decoder = Read-Operation ($decoderType::CreateAsync($stream)) $decoderType
  if ($decoder.PixelWidth -gt $ocrType::MaxImageDimension -or $decoder.PixelHeight -gt $ocrType::MaxImageDimension) {
    throw '图片尺寸超出 Windows OCR 上限'
  }
  $bitmap = Read-Operation ($decoder.GetSoftwareBitmapAsync()) $bitmapType
  $recognized = Read-Operation ($engine.RecognizeAsync($bitmap)) $resultType
  if ($Readback) {
    [ordered]@{lines=@($recognized.Lines | ForEach-Object { $_.Text })} | ConvertTo-Json -Depth 3 -Compress
    return
  }
  $targets = @('朋友圈','取消','不保留','将此次编辑保留')
  $boxes = @()
  foreach ($line in $recognized.Lines) {
    $words = @($line.Words)
    for ($i=0; $i -lt $words.Count; $i++) {
      $text = ''
      $left = $words[$i].BoundingRect.X
      $top = $words[$i].BoundingRect.Y
      $right = $left
      $bottom = $top
      for ($j=$i; $j -lt $words.Count -and $j -lt $i+9; $j++) {
        $part = $words[$j].Text -replace '[\s?？]',''
        if (!$part) { break }
        $rect = $words[$j].BoundingRect
        if ($j -gt $i -and ($rect.X - $right) -gt [Math]::Max(4,$rect.Height * 0.5)) { break }
        $right = [Math]::Max($right,$rect.X+$rect.Width)
        $bottom = [Math]::Max($bottom,$rect.Y+$rect.Height)
        $top = [Math]::Min($top,$rect.Y)
        $text += $part
        # Windows OCR can split the 消 glyph into its adjacent radicals.
        $label = if ($text -ceq '取氵肖') { '取消' }
          elseif ($discardDialog -and $text -ceq '不俣留') { '不保留' }
          elseif ($discardDialog -and $text -cin @('将此次编帽保留','将此次编揖保留')) { '将此次编辑保留' }
          else { $text }
        if ($targets -ccontains $label) {
          $boxes += [ordered]@{label=$label;x=$left;y=$top;width=$right-$left;height=$bottom-$top}
        }
      }
    }
  }
  [ordered]@{width=$decoder.PixelWidth;height=$decoder.PixelHeight;targets=$boxes} | ConvertTo-Json -Depth 4 -Compress
} finally {
  if ($null -ne $bitmap) { $bitmap.Dispose() }
  $stream.Dispose()
}
