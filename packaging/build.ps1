# Builds the portable Windows zip of CHIRP Studio:
#   powershell -ExecutionPolicy Bypass -File packaging\build.ps1
# Result: dist\CHIRP-Studio-<version>-windows-portable.zip and its SHA-256.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
Set-Location $root
$py = Join-Path $root 'build\venv\Scripts\python.exe'

function Invoke-Checked([string]$exe, [string[]]$rest) {
    & $exe @rest
    if ($LASTEXITCODE) { throw "$exe failed ($LASTEXITCODE)" }
}

# A clean environment, so that only what the app needs gets in
if (-not (Test-Path $py)) { Invoke-Checked 'python' @('-m', 'venv', 'build\venv') }
Invoke-Checked $py @('-m', 'pip', 'install', '-q', '-e', '.[web]', 'pyinstaller>=6')
Invoke-Checked $py @('packaging\make_extras.py', 'version', 'build\version.txt')
Invoke-Checked $py @('-m', 'PyInstaller', '--noconfirm', '--clean', '--log-level', 'WARN',
    '--distpath', 'dist', '--workpath', 'build\pyinstaller', 'packaging\chirp-studio.spec')
$app = 'dist\CHIRP Studio'
Copy-Item packaging\dotnet.config "$app\CHIRP Studio.exe.config"
Invoke-Checked $py @('packaging\make_extras.py', 'check', "$app\CHIRP Studio.exe")
Invoke-Checked $py @('packaging\make_extras.py', 'docs', $app)

$v = (& $py packaging\make_extras.py show) -replace '\s+', '-'
$zip = "dist\CHIRP-Studio-$v-windows-portable.zip"
if (Test-Path $zip) { Remove-Item $zip }
Compress-Archive -Path $app -DestinationPath $zip
$hash = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLower()
Set-Content "$zip.sha256" "$hash  $(Split-Path $zip -Leaf)" -Encoding ascii
Write-Output "$zip  $([math]::Round((Get-Item $zip).Length / 1MB)) MB  $hash"
