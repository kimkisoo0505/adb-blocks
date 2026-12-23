# Windows 내장 OCR(Windows.Media.Ocr) 작업자
# 표준 입력으로 한 줄에 하나씩 JSON {"id":1,"path":"C:\\a.png","lang":"ko"} 을 받아
# 표준 출력으로 한 줄 JSON {"id":1,"lines":[{"text":"...","words":[{"t":"..","x":0,"y":0,"w":0,"h":0}]}]} 을 돌려줍니다.
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime]

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
  })[0]
function Wait-WinRt($op, [Type]$type) {
  $t = $asTaskGeneric.MakeGenericMethod($type).Invoke($null, @($op))
  $null = $t.Wait(-1)
  $t.Result
}

$engines = @{}
function Get-OcrEngine([string]$lang) {
  if (-not $engines.ContainsKey($lang)) {
    $e = $null
    if ($lang) { $e = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new($lang)) }
    if (-not $e) { $e = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }
    $engines[$lang] = $e
  }
  $engines[$lang]
}

[Console]::Out.WriteLine('{"ready":true,"langs":["' + ((([Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages) | ForEach-Object { $_.LanguageTag }) -join '","') + '"]}')
[Console]::Out.Flush()

while ($null -ne ($line = [Console]::In.ReadLine())) {
  $req = $null
  try {
    $req = $line | ConvertFrom-Json
    $file = Wait-WinRt ([Windows.Storage.StorageFile]::GetFileFromPathAsync($req.path)) ([Windows.Storage.StorageFile])
    $stream = Wait-WinRt ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
    $decoder = Wait-WinRt ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bitmap = Wait-WinRt ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $engine = Get-OcrEngine ([string]$req.lang)
    $result = Wait-WinRt ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
    $lines = @()
    foreach ($l in $result.Lines) {
      $words = @()
      foreach ($w in $l.Words) {
        $r = $w.BoundingRect
        $words += [ordered]@{ t = $w.Text; x = [int]$r.X; y = [int]$r.Y; w = [int]$r.Width; h = [int]$r.Height }
      }
      $lines += [ordered]@{ text = $l.Text; words = $words }
    }
    $stream.Dispose(); $bitmap.Dispose()
    $out = [ordered]@{ id = $req.id; w = $decoder.PixelWidth; h = $decoder.PixelHeight; lines = $lines }
    [Console]::Out.WriteLine(($out | ConvertTo-Json -Depth 6 -Compress))
  } catch {
    $id = if ($req) { $req.id } else { 0 }
    [Console]::Out.WriteLine((@{ id = $id; error = $_.Exception.Message } | ConvertTo-Json -Compress))
  }
  [Console]::Out.Flush()
}
