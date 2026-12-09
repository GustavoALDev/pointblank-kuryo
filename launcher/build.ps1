$ErrorActionPreference = "Stop"
Push-Location -LiteralPath $PSScriptRoot
try {
    $csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
    if (-not (Test-Path -LiteralPath $csc)) {
        $csc = "C:\Windows\Microsoft.NET\Framework\v4.0.30319\csc.exe"
    }
    if (-not (Test-Path -LiteralPath $csc)) {
        throw "csc.exe (.NET Framework 4.x) nao encontrado."
    }

    & $csc `
        /nologo `
        /target:winexe `
        /optimize+ `
        /platform:anycpu `
        /resource:kuryo-bg.jpg,kuryo-bg.jpg `
        /r:System.Windows.Forms.dll `
        /r:System.Drawing.dll `
        /r:System.Web.Extensions.dll `
        /out:"PB Kuryo Launcher.exe" `
        Program.cs

    if ($LASTEXITCODE -ne 0) {
        exit $LASTEXITCODE
    }

    Get-Item -LiteralPath (Join-Path $PSScriptRoot "PB Kuryo Launcher.exe") | Select-Object Name, Length, LastWriteTime
}
finally {
    Pop-Location
}
