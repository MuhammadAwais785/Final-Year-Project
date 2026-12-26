# Small monochrome line icons for React Native Image. Coordinates use a 24-point grid.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationCore,WindowsBase
$assets = Join-Path (Split-Path -Parent $PSScriptRoot) 'src/assets'
$icons = @{
    keypad = 'M4,4 H5 M11.5,4 H12.5 M19,4 H20 M4,12 H5 M11.5,12 H12.5 M19,12 H20 M4,20 H5 M11.5,20 H12.5 M19,20 H20'
    wifi = 'M2,8 C7,3.4 17,3.4 22,8 M5.5,12 C9,8.8 15,8.8 18.5,12 M9,16 Q12,13.4 15,16 M11.7,19.5 H12.3'
    mail = 'M5,4.5 H19 Q22,4.5 22,7.5 V16.5 Q22,19.5 19,19.5 H5 Q2,19.5 2,16.5 V7.5 Q2,4.5 5,4.5 Z M2.6,6.2 L10.5,12 Q12,13.1 13.5,12 L21.4,6.2'
    lock = 'M7,10 V7 A5,5 0 0 1 17,7 V10 M6.5,10 H17.5 Q20,10 20,12.5 V19 Q20,21.5 17.5,21.5 H6.5 Q4,21.5 4,19 V12.5 Q4,10 6.5,10 Z M12,14.5 V17'
    person = 'M16,7 A4,4 0 1 1 8,7 A4,4 0 1 1 16,7 Z M4,21 V20 C4,12.5 20,12.5 20,20 V21'
    eye = 'M1.5,12 Q5.5,4.8 12,4.8 Q18.5,4.8 22.5,12 Q18.5,19.2 12,19.2 Q5.5,19.2 1.5,12 Z M15.25,12 A3.25,3.25 0 1 1 8.75,12 A3.25,3.25 0 1 1 15.25,12 Z'
    hidden = 'M2,2 L22,22 M9.5,5.1 Q10.7,4.8 12,4.8 Q18.5,4.8 22.5,12 Q21.4,14.1 19.5,15.8 M16.5,18.3 Q14.4,19.2 12,19.2 Q5.5,19.2 1.5,12 Q3.4,8.6 6.3,6.7 M9.7,9.7 A3.25,3.25 0 0 0 14.3,14.3'
    code = 'M12,2 L20.5,5 V11 Q20.5,18 12,22 Q3.5,18 3.5,11 V5 Z M8.5,11.5 L11,14 L15.7,9.5'
    play = 'M22,12 A10,10 0 1 1 2,12 A10,10 0 1 1 22,12 Z M10,8 L16,12 L10,16 Z'
}
$parentIcons = @{
    speaker = 'M3,8 H7 L13,3 V21 L7,16 H3 Z M16.5,8.5 Q20,12 16.5,15.5 M19,5 Q25,12 19,19'
    minus = 'M5,12 H19'
    trash = 'M3,6 H21 M9,6 V3 H15 V6 M5.5,6 L6.5,19 Q6.6,21 8.5,21 H15.5 Q17.4,21 17.5,19 L18.5,6 M10,10 V17 M14,10 V17'
    mic = 'M9,5 A3,3 0 0 1 15,5 V11 A3,3 0 0 1 9,11 Z M5,10 V11 A7,7 0 0 0 19,11 V10 M12,18 V22 M9,22 H15'
    camera = 'M3,9 Q3,7 5,7 H7 L9,4 H15 L17,7 H19 Q21,7 21,9 V18 Q21,20 19,20 H5 Q3,20 3,18 Z M15.5,13 A3.5,3.5 0 1 1 8.5,13 A3.5,3.5 0 1 1 15.5,13 Z'
    retry = 'M3,4 V10 H9 M3,10 A9,9 0 1 1 4.2,16'
    skip = 'M5,5 L15,12 L5,19 Z M19,5 V19'
    pause = 'M8,5 V19 M16,5 V19'
    share = 'M9,8 L14,3 L19,8 M14,3 V14 M8,6 H5 Q3,6 3,8 V19 Q3,21 5,21 H18 Q20,21 20,19 V13'
    download = 'M12,3 V15 M7,10 L12,15 L17,10 M3,15 V19 Q3,21 5,21 H19 Q21,21 21,19 V15'
    backspace = 'M9,4.5 H20 Q22,4.5 22,6.5 V17.5 Q22,19.5 20,19.5 H9 Q8,19.5 7,18.5 L1.7,12 L7,5.5 Q8,4.5 9,4.5 Z M11,9 L17,15 M17,9 L11,15'
    child = 'M22,12 A10,10 0 1 1 2,12 A10,10 0 1 1 22,12 Z M12,2 C16,2 15,8 11.5,7 C10,6.5 10,5 11,4.7 M8,11 V12 M16,11 V12 M9,15.5 Q12,18.5 15,15.5'
    add = 'M5,12 H19 M12,5 V19'
    check = 'M4.5,12 L9.5,17 L19.5,7'
    chevron = 'M9,5 L16,12 L9,19'
    chart = 'M3,3 V19 Q3,21 5,21 H21 M8,16 V12 M13,16 V8 M18,16 V4'
    report = 'M6,2.5 H14 L20,8.5 V19 Q20,21.5 17.5,21.5 H6.5 Q4,21.5 4,19 V5 Q4,2.5 6,2.5 Z M14,3 V9 H20 M8.5,13 H15.5 M8.5,17 H13'
    target = 'M21.5,12 A9.5,9.5 0 1 1 12,2.5 M17,12 A5,5 0 1 1 12,7 M12,12 L17.5,6.5 M17.5,6.5 V4 L20.5,1.5 V4 L22.5,4 L20,6.5 Z'
    clipboard = 'M8,4 H6 Q4,4 4,6 V19 Q4,21 6,21 H18 Q20,21 20,19 V6 Q20,4 18,4 H16 M9.5,2 H14.5 Q16,2 16,3.5 V5 Q16,6.5 14.5,6.5 H9.5 Q8,6.5 8,5 V3.5 Q8,2 9.5,2 Z M8.5,13 L11,15.5 L16,10.5'
    doctor = 'M8,3 H5 V8 A5,5 0 0 0 15,8 V3 H12 M8,2 V4 M12,2 V4 M10,13 V16.5 A4.5,4.5 0 0 0 19,16.5 V14 M21.5,11.5 A2.5,2.5 0 1 1 16.5,11.5 A2.5,2.5 0 1 1 21.5,11.5 Z'
    logout = 'M10,3 H5 Q3,3 3,5 V19 Q3,21 5,21 H10 M9,12 H21 M16,7 L21,12 L16,17'
    cloud = 'M6,19 C0,19 -0.5,10 5,9 A7,7 0 0 1 18.5,9.5 C24,10 24,19 18,19 Z M12,16 V8.5 M9,11.5 L12,8.5 L15,11.5'
    game = 'M7,5.5 H17 Q20,5.5 21,10.5 L22,16 Q22.5,20 19,19 L15.5,15.5 H8.5 L5,19 Q1.5,20 2,16 L3,10.5 Q4,5.5 7,5.5 Z M6,10.5 H10 M8,8.5 V12.5 M15,11.5 V11.7 M17.5,9.5 V9.7'
    bulb = 'M9,17.5 C9,14 5,14 5,9 A7,7 0 0 1 19,9 C19,14 15,14 15,17.5 Z M10,21 H14'
    heart = 'M12,21 L4,13 C-3,6 6,0 12,6 C18,0 27,6 20,13 Z'
    time = 'M22,12 A10,10 0 1 1 2,12 A10,10 0 1 1 22,12 Z M12,6 V12 L16,14'
    star = 'M12,2 L15.1,8.4 L22,9.4 L17,14.4 L18.2,21.3 L12,18 L5.8,21.3 L7,14.4 L2,9.4 L8.9,8.4 Z'
}
function Export-LineIcons($folder, $shapes) {
    New-Item -ItemType Directory -Path $folder -Force | Out-Null
    $pen = [Windows.Media.Pen]::new([Windows.Media.Brushes]::Black, 1.75)
    $pen.StartLineCap = $pen.EndLineCap = 'Round'
    $pen.LineJoin = 'Round'
    foreach ($icon in $shapes.GetEnumerator()) {
        $visual = [Windows.Media.DrawingVisual]::new()
        $drawing = $visual.RenderOpen()
        $drawing.PushTransform([Windows.Media.ScaleTransform]::new(4,4))
        $drawing.DrawGeometry($null, $pen, [Windows.Media.Geometry]::Parse($icon.Value))
        $drawing.Pop()
        $drawing.Close()
        $bitmap = [Windows.Media.Imaging.RenderTargetBitmap]::new(96,96,96,96,[Windows.Media.PixelFormats]::Pbgra32)
        $bitmap.Render($visual)
        $encoder = [Windows.Media.Imaging.PngBitmapEncoder]::new()
        $encoder.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($bitmap))
        $output = [IO.File]::Create((Join-Path $folder ($icon.Key + '.png')))
        try { $encoder.Save($output) } finally { $output.Dispose() }
    }
}
Export-LineIcons (Join-Path $assets 'auth') $icons
Export-LineIcons (Join-Path $assets 'parent') $parentIcons
