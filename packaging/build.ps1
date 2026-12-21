# Bangun .exe dan installer: pwsh packaging/build.ps1
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$root = Split-Path $PSScriptRoot
$py = "$root\.venv\Scripts\python.exe"
Push-Location $root
try {
    $v = & $py -c "from app.paths import VERSI; print(VERSI)"
    & $py packaging/make_assets.py $v
    & $py -m PyInstaller packaging/app.spec --noconfirm --distpath dist --workpath build --log-level WARN
    $iscc = @("$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe", "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe") |
        Where-Object { Test-Path $_ } | Select-Object -First 1
    if (-not $iscc) { throw 'Inno Setup 6 tidak ditemukan.' }
    & $iscc /Q "/DVersi=$v" packaging\installer.iss
    $f = Get-Item "dist\LoRaCampusSimulator-Setup-$v.exe"
    '{0}  {1:N1} MB  SHA256 {2}' -f $f.Name, ($f.Length / 1MB), (Get-FileHash $f).Hash
}
finally { Pop-Location }
