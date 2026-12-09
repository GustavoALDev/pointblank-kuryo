$ErrorActionPreference = "Stop"
Push-Location -LiteralPath $PSScriptRoot
try {
    Add-Type -AssemblyName System.Drawing

    # Gera icone .ico (PNG 256x256 embutido) a partir do banner
    $src = [System.Drawing.Image]::FromFile((Join-Path $PSScriptRoot "kuryo-bg.jpg"))
    $bmp = New-Object System.Drawing.Bitmap 256, 256
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $side = [Math]::Min($src.Width, $src.Height)
    $srcRect = New-Object System.Drawing.Rectangle ([int](($src.Width - $side) / 2)), ([int](($src.Height - $side) / 2)), $side, $side
    $g.DrawImage($src, (New-Object System.Drawing.Rectangle 0, 0, 256, 256), $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
    $g.Dispose(); $src.Dispose()
    $ms = New-Object System.IO.MemoryStream
    $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    $png = $ms.ToArray()
    $fs = [System.IO.File]::Create((Join-Path $PSScriptRoot "launcher.ico"))
    $bw = New-Object System.IO.BinaryWriter $fs
    $bw.Write([uint16]0); $bw.Write([uint16]1); $bw.Write([uint16]1)
    $bw.Write([byte]0); $bw.Write([byte]0); $bw.Write([byte]0); $bw.Write([byte]0)
    $bw.Write([uint16]1); $bw.Write([uint16]32)
    $bw.Write([uint32]$png.Length); $bw.Write([uint32]22)
    $bw.Write($png)
    $bw.Close(); $fs.Close()

    $csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
    if (-not (Test-Path -LiteralPath $csc)) { $csc = "C:\Windows\Microsoft.NET\Framework\v4.0.30319\csc.exe" }
    if (-not (Test-Path -LiteralPath $csc)) { throw "csc.exe nao encontrado." }

    & $csc /nologo /target:winexe /optimize+ /platform:anycpu `
        /win32icon:launcher.ico /win32manifest:app.manifest `
        /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.Web.Extensions.dll `
        /out:"PB Kuryo Launcher.exe" Program.cs AssemblyInfo.cs
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Copy-Item -LiteralPath "kuryo-bg.jpg" -Destination "launcher-bg.jpg" -Force
    Get-Item "PB Kuryo Launcher.exe" | Select-Object Name, Length, LastWriteTime
    (Get-Item "PB Kuryo Launcher.exe").VersionInfo | Select-Object ProductName, CompanyName, FileVersion
}
finally { Pop-Location }
