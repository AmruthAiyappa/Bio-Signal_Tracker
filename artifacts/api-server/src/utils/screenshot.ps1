$code = @"
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public class NativeScreenCapture {
    [DllImport("user32.dll")]
    public static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    public static extern IntPtr GetDesktopWindow();

    [DllImport("user32.dll")]
    public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

    [DllImport("user32.dll")]
    public static extern bool PrintWindow(IntPtr hWnd, IntPtr hdcBlt, uint nFlags);

    [DllImport("user32.dll")]
    public static extern int GetSystemMetrics(int nIndex);

    [StructLayout(LayoutKind.Sequential)]
    public struct RECT {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
    }

    public static Bitmap Capture() {
        IntPtr hwnd = GetForegroundWindow();
        if (hwnd == IntPtr.Zero) hwnd = GetDesktopWindow();

        RECT rc;
        GetWindowRect(hwnd, out rc);
        int w = rc.Right - rc.Left;
        int h = rc.Bottom - rc.Top;

        if (w <= 0 || h <= 0) {
            w = GetSystemMetrics(0);
            h = GetSystemMetrics(1);
        }
        if (w <= 0) w = 1920;
        if (h <= 0) h = 1080;

        Bitmap bmp = new Bitmap(w, h, PixelFormat.Format32bppArgb);
        using (Graphics g = Graphics.FromImage(bmp)) {
            IntPtr hdc = g.GetHdc();
            bool ok = PrintWindow(hwnd, hdc, 2); // 2 = PW_RENDERFULLCONTENT
            if (!ok) {
                PrintWindow(hwnd, hdc, 0);
            }
            g.ReleaseHdc(hdc);
        }
        return bmp;
    }
}
"@

if (-not ([System.Management.Automation.PSTypeName]'NativeScreenCapture').Type) {
    Add-Type -TypeDefinition $code -ReferencedAssemblies System.Drawing
}

$bmp = [NativeScreenCapture]::Capture()

$picturesDir = [Environment]::GetFolderPath('MyPictures')
if (-not (Test-Path $picturesDir)) {
    $picturesDir = [Environment]::GetFolderPath('Desktop')
}

$filename = "Screenshot_" + (Get-Date -Format "yyyyMMdd_HHmmss") + ".png"
$filepath = Join-Path $picturesDir $filename

$bmp.Save($filepath, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()

Start-Process explorer.exe ("/select,`"" + $filepath + "`"")

Write-Output $filepath
