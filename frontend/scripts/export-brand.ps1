# Render the Android vector at each platform's launcher size with Windows desktop WPF.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationCore,WindowsBase
$root = Split-Path -Parent $PSScriptRoot
$res = Join-Path $root 'android/app/src/main/res'
$assets = Join-Path $root 'ios/SilentScreenSyndrome/Images.xcassets'
[xml]$mark = Get-Content -LiteralPath (Join-Path $res 'drawable/silent_mark.xml') -Raw
[xml]$colors = Get-Content -LiteralPath (Join-Path $res 'values/colors.xml') -Raw
$brandColor = $colors.SelectSingleNode("/resources/color[@name='silent_screen_teal']")
$teal = [Windows.Media.BrushConverter]::new().ConvertFromString($brandColor.InnerText)
$android = 'http://schemas.android.com/apk/res/android'

function Export-SilentScreenIcon([string]$Path, [int]$Size, [double]$Radius = 0) {
    $visual = [Windows.Media.DrawingVisual]::new()
    $drawing = $visual.RenderOpen()
    $drawing.PushTransform([Windows.Media.ScaleTransform]::new($Size / 108, $Size / 108))
    $drawing.DrawRoundedRectangle($teal, $null, [Windows.Rect]::new(0,0,108,108), $Radius, $Radius)
    # Android crops its adaptive icon. Flat PNGs need a tighter view of the same mark.
    $drawing.PushTransform([Windows.Media.ScaleTransform]::new(1.24,1.24,54,54))
    foreach ($part in $mark.vector.path) {
        $brush = [Windows.Media.BrushConverter]::new().ConvertFromString($part.GetAttribute('fillColor', $android))
        $shape = [Windows.Media.Geometry]::Parse($part.GetAttribute('pathData', $android))
        $drawing.DrawGeometry($brush, $null, $shape)
    }
    $drawing.Pop()
    $drawing.Pop()
    $drawing.Close()
    $bitmap = [Windows.Media.Imaging.RenderTargetBitmap]::new($Size,$Size,96,96,[Windows.Media.PixelFormats]::Pbgra32)
    $bitmap.Render($visual)
    $encoder = [Windows.Media.Imaging.PngBitmapEncoder]::new()
    if ($Radius -eq 0) {
        $bitmap = [Windows.Media.Imaging.FormatConvertedBitmap]::new($bitmap,[Windows.Media.PixelFormats]::Bgr24,$null,0)
    }
    $encoder.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($bitmap))
    $output = [IO.File]::Create($Path)
    try { $encoder.Save($output) } finally { $output.Dispose() }
}

$densities = @{mdpi=48; hdpi=72; xhdpi=96; xxhdpi=144; xxxhdpi=192}
foreach ($density in $densities.Keys) {
    $folder = Join-Path $res "mipmap-$density"
    Export-SilentScreenIcon (Join-Path $folder 'ic_launcher.png') $densities[$density] 25
    Export-SilentScreenIcon (Join-Path $folder 'ic_launcher_round.png') $densities[$density] 54
}
$icons = Join-Path $assets 'AppIcon.appiconset'
$spec = Get-Content -Raw -LiteralPath (Join-Path $icons 'Contents.json') | ConvertFrom-Json
foreach ($icon in $spec.images) {
    $pixels = [int]$icon.size.Split('x')[0] * [int]$icon.scale.Substring(0,1)
    Export-SilentScreenIcon (Join-Path $icons $icon.filename) $pixels
}
Export-SilentScreenIcon (Join-Path $root 'src/assets/silent-screen.png') 288 25
Export-SilentScreenIcon (Join-Path $assets 'LaunchMark.imageset/mark.png') 288 25

# A lock and the logo's gold spark for the parent gate, on a 100-point grid.
$visual = [Windows.Media.DrawingVisual]::new()
$drawing = $visual.RenderOpen()
$drawing.PushTransform([Windows.Media.ScaleTransform]::new(4,4))
function Draw-PinShape([string]$Color, [string]$PathData) {
    $fill = [Windows.Media.BrushConverter]::new().ConvertFromString($Color)
    $drawing.DrawGeometry($fill, $null, [Windows.Media.Geometry]::Parse($PathData))
}
Draw-PinShape '#E2F6F7' 'M92,50 A42,42 0 1 1 8,50 A42,42 0 1 1 92,50 Z'
Draw-PinShape '#BBE9EB' 'M50,21 L76,31 V49 Q76,70 50,83 Q24,70 24,49 V31 Z'
Draw-PinShape $brandColor.InnerText 'M48.5,17 Q50,16.5 51.5,17 L74,25.5 Q78,27 78,30.5 V45 Q78,66 53,79 Q50,80.5 47,79 Q22,66 22,45 V30.5 Q22,27 26,25.5 Z'
Draw-PinShape '#117F8B' 'M50,16.8 Q50.5,16.7 51.5,17 L74,25.5 Q78,27 78,30.5 V45 Q78,66 53,79 Q51.5,79.7 50,79.8 Z'
Draw-PinShape '#FFFFFF' 'M40,42 V39 A10,10 0 0 1 60,39 V42 Q64,42 64,47 V57 Q64,62 59,62 H41 Q36,62 36,57 V47 Q36,42 40,42 Z M44,42 H56 V39 A6,6 0 0 0 44,39 Z'
Draw-PinShape $brandColor.InnerText 'M48.4,53 A3.3,3.3 0 1 1 51.6,53 L52,57 H48 Z'
Draw-PinShape '#FFB932' 'M80,5 Q82,17 92,18 Q82,20 80,31 Q78,20 68,18 Q78,17 80,5 Z'
Draw-PinShape '#FFB932' 'M14,60 Q15,67 21,68 Q15,69 14,76 Q13,69 7,68 Q13,67 14,60 Z'
$drawing.Pop()
$drawing.Close()
$bitmap = [Windows.Media.Imaging.RenderTargetBitmap]::new(400,400,96,96,[Windows.Media.PixelFormats]::Pbgra32)
$bitmap.Render($visual)
$encoder = [Windows.Media.Imaging.PngBitmapEncoder]::new()
$encoder.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($bitmap))
$output = [IO.File]::Create((Join-Path $root 'src/assets/auth/pin-lock.png'))
try { $encoder.Save($output) } finally { $output.Dispose() }
