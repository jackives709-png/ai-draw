param([ValidateSet('student','reader','teacher')][string]$Portal = 'student', [switch]$RequireLogin)
$ErrorActionPreference = 'Stop'
$root = Join-Path (Get-Location).Path 'classroom'
$node = (Get-Command node.exe -ErrorAction Stop).Source
& $node -e "if (Number(process.versions.node.split('.')[0]) < 24) process.exit(1)"
if ($LASTEXITCODE) { throw 'Node.js 24 or later is required.' }
$env:PORT = '8791'
$env:OPEN_CLASS = '0'
$env:CLASS_HOST = '127.0.0.1'
$env:CLASS_DATA = 'data'
$env:CLASS_USE_LESSON_KEY = '0'
$env:CLASS_LOCAL_PREVIEW = if ($RequireLogin) { '0' } else { '1' }
$base = 'http://127.0.0.1:8791'
function Test-Ready {
  try {
    $info = Invoke-RestMethod -Uri "$base/$Portal/info" -Method Post -Body '{}' -ContentType 'application/json' -TimeoutSec 2
    return ($info.portal -eq $Portal -and $info.version -eq 23)
  } catch { return $false }
}
if (!(Test-Ready)) {
  $process = Start-Process -FilePath $node -ArgumentList 'server.mjs' -WorkingDirectory $root -WindowStyle Hidden -PassThru -RedirectStandardError (Join-Path $root 'data-server.log')
  for ($attempt=0; $attempt -lt 12; $attempt++) {
    if ((Test-Ready) -or $process.HasExited) { break }
    Start-Sleep -Milliseconds 250
  }
  if (!(Test-Ready)) { throw 'Could not start port 8791. See classroom/data-server.log.' }
}
Start-Process "$base/$Portal/"

