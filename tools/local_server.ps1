# KISA Racing Zero-Dependency Local HTTP Server (Windows Built-in PowerShell 5.1)
# Automatically picks a free port and opens http://127.0.0.1:<port>/index.html (Start Screen)

$ErrorActionPreference = 'Stop'
$rootDir = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path

$mimeMap = @{
  '.html' = 'text/html; charset=utf-8'
  '.htm'  = 'text/html; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.js'   = 'application/javascript; charset=utf-8'
  '.mjs'  = 'application/javascript; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'
  '.bin'  = 'application/octet-stream'
  '.glb'  = 'model/gltf-binary'
  '.mp3'  = 'audio/mpeg'
  '.wav'  = 'audio/wav'
  '.ogg'  = 'audio/ogg'
  '.png'  = 'image/png'
  '.jpg'  = 'image/jpeg'
  '.jpeg' = 'image/jpeg'
  '.webp' = 'image/webp'
  '.svg'  = 'image/svg+xml'
  '.ico'  = 'image/x-icon'
  '.txt'  = 'text/plain; charset=utf-8'
}

$listener = $null
$port = 8765
for ($p = 8765; $p -le 8799; $p++) {
  try {
    $tryL = New-Object System.Net.HttpListener
    $tryL.Prefixes.Add("http://127.0.0.1:$p/")
    $tryL.Start()
    $listener = $tryL
    $port = $p
    break
  } catch {
    try { $tryL.Close() } catch {}
  }
}

if (-not $listener) {
  Write-Host "[ERROR] Ports 8765-8799 are all busy. Please close other local servers and retry." -ForegroundColor Red
  Read-Host "Press Enter to exit"
  exit 1
}

$startUrl = "http://127.0.0.1:$port/index.html"
Write-Host ""
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   KISA RACING · AI 竞速之王 (内测版)" -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   游戏地址 : $startUrl" -ForegroundColor Green
Write-Host "   正在为你自动打开浏览器主界面..." -ForegroundColor White
Write-Host "   提示：游玩期间请不要关闭本窗口；玩完直接点右上角关闭即可。" -ForegroundColor Gray
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""

Start-Process $startUrl

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $req = $ctx.Request
    $res = $ctx.Response
    try {
      $urlPath = [System.Uri]::UnescapeDataString($req.Url.AbsolutePath)
      if ([string]::IsNullOrWhiteSpace($urlPath) -or $urlPath -eq '/') {
        $urlPath = '/index.html'
      }
      $rel = $urlPath.TrimStart('/').Replace('/', '\')
      $fullPath = [System.IO.Path]::GetFullPath((Join-Path $rootDir $rel))

      if (-not $fullPath.StartsWith($rootDir, [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path -LiteralPath $fullPath -PathType Leaf)) {
        $res.StatusCode = 404
        $res.Close()
        continue
      }

      $ext = [System.IO.Path]::GetExtension($fullPath).ToLowerInvariant()
      $res.ContentType = if ($mimeMap.ContainsKey($ext)) { $mimeMap[$ext] } else { 'application/octet-stream' }
      $res.AddHeader('Accept-Ranges', 'bytes')
      $res.AddHeader('Cache-Control', 'no-cache')

      $bytes = [System.IO.File]::ReadAllBytes($fullPath)
      $totalLen = $bytes.Length
      $rangeHdr = $req.Headers['Range']

      if ($rangeHdr -and $rangeHdr -match 'bytes=(\d+)-(\d*)') {
        $start = [int64]$Matches[1]
        $end = if ($Matches[2]) { [int64]$Matches[2] } else { $totalLen - 1 }
        if ($end -ge $totalLen) { $end = $totalLen - 1 }
        if ($start -gt $end -or $start -ge $totalLen) {
          $res.StatusCode = 416
          $res.Close()
          continue
        }
        $chunkLen = [int]($end - $start + 1)
        $res.StatusCode = 206
        $res.AddHeader('Content-Range', "bytes $start-$end/$totalLen")
        $res.ContentLength64 = $chunkLen
        $res.OutputStream.Write($bytes, [int]$start, $chunkLen)
      } else {
        $res.StatusCode = 200
        $res.ContentLength64 = $totalLen
        $res.OutputStream.Write($bytes, 0, $totalLen)
      }
      $res.Close()
    } catch {
      try { $res.StatusCode = 500; $res.Close() } catch {}
    }
  }
} finally {
  try { $listener.Stop(); $listener.Close() } catch {}
}
