param([ValidateSet('student','reader','teacher')][string]$Portal = 'student', [switch]$RequireLogin)
$ErrorActionPreference = 'Stop'
$project = (Get-Location).Path
$root = Join-Path $project 'backend'
$node = (Get-Command node.exe -ErrorAction Stop).Source
& $node -e "if (Number(process.versions.node.split('.')[0]) < 24) process.exit(1)"
if ($LASTEXITCODE) { throw 'Node.js 24 or later is required.' }
$env:PORT = if ($env:CLASS_PORT) { $env:CLASS_PORT } else { '8792' }
$env:OPEN_CLASS = '0'
$env:CLASS_HOST = '127.0.0.1'
if (!$env:CLASS_DATA) { $env:CLASS_DATA = Join-Path $project 'data' }
New-Item -ItemType Directory -Path $env:CLASS_DATA -Force | Out-Null
$env:CLASS_USE_LESSON_KEY = '0'
$env:CLASS_LOCAL_PREVIEW = if ($RequireLogin) { '0' } else { '1' }
$base = 'http://127.0.0.1:' + $env:PORT
function Test-Ready {
  try {
    $info = Invoke-RestMethod -Uri "$base/$Portal/info" -Method Post -Body '{}' -ContentType 'application/json' -TimeoutSec 2
    return ($info.portal -eq $Portal -and $info.version -eq 23 -and $info.product -eq "AI Driver" -and $info.integration -eq 1)
  } catch { return $false }
}
if (!(Test-Ready)) {
  $process = Start-Process -FilePath $node -ArgumentList 'server.mjs' -WorkingDirectory $root -WindowStyle Hidden -PassThru -RedirectStandardError (Join-Path $env:CLASS_DATA 'data-server.log')
  for ($attempt=0; $attempt -lt 12; $attempt++) {
    if ((Test-Ready) -or $process.HasExited) { break }
    Start-Sleep -Milliseconds 250
  }
  if (!(Test-Ready)) { throw 'Could not start AI Driver on the chosen port. See data/data-server.log.' }
}
Start-Process "$base/$Portal/"

