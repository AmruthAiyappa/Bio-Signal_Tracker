Add-Type -AssemblyName System.Windows.Forms,System.Drawing

$code = @"
using System;
using System.Runtime.InteropServices;

public class KeySim {
    [DllImport("user32.dll")]
    public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);

    public static void SnapScreen() {
        keybd_event(0x2C, 0, 0, UIntPtr.Zero); // VK_SNAPSHOT down
        keybd_event(0x2C, 0, 2, UIntPtr.Zero); // VK_SNAPSHOT up
    }
}
"@

Add-Type -TypeDefinition $code

# Send the Windows hardware screenshot key
[KeySim]::SnapScreen()
Start-Sleep -Milliseconds 500

$img = [System.Windows.Forms.Clipboard]::GetImage()

$picturesDir = [Environment]::GetFolderPath('MyPictures')
if (-not (Test-Path $picturesDir)) {
    $picturesDir = [Environment]::GetFolderPath('Desktop')
}

$filename = "Screenshot_" + (Get-Date -Format "yyyyMMdd_HHmmss") + ".png"
$filepath = Join-Path $picturesDir $filename

if ($null -ne $img) {
    $img.Save($filepath, [System.Drawing.Imaging.ImageFormat]::Png)
    $img.Dispose()
} else {
    # Fallback to Screen bounds capture
    $s = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
    $b = New-Object System.Drawing.Bitmap $s.Width, $s.Height
    $g = [System.Drawing.Graphics]::FromImage($b)
    $g.CopyFromScreen($s.Location, [System.Drawing.Point]::Empty, $s.Size)
    $b.Save($filepath, [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose()
    $b.Dispose()
}

Start-Process explorer.exe ("/select,`"" + $filepath + "`"")

Write-Output $filepath
