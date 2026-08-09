param (
    [string]$Action = "up",
    [float]$Step = 0.08
)

$code = @"
using System;
using System.Runtime.InteropServices;

[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
    int f(); int g(); int h(); int j();
    int SetMasterVolumeLevel(float fLevelDB, ref Guid pguidEventContext);
    int SetMasterVolumeLevelScalar(float fLevel, ref Guid pguidEventContext);
    int GetMasterVolumeLevel(out float pfLevelDB);
    int GetMasterVolumeLevelScalar(out float pfLevel);
    int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, ref Guid pguidEventContext);
    int GetMute(out bool pbMute);
    int GetVolumeStepInfo(out uint pnStep, out uint pnStepCount);
    int VolumeStepUp(ref Guid pguidEventContext);
    int VolumeStepDown(ref Guid pguidEventContext);
}

[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice {
    int Activate(ref Guid id, int clsCtx, IntPtr activationParams, out IAudioEndpointVolume aev);
}

[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator {
    int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint);
}

[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorComObject { }

public class MasterAudio {
    private static IAudioEndpointVolume GetVolume() {
        IMMDeviceEnumerator enumerator = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject());
        IMMDevice dev = null;
        enumerator.GetDefaultAudioEndpoint(0, 1, out dev);
        Guid IID_IAudioEndpointVolume = typeof(IAudioEndpointVolume).GUID;
        IAudioEndpointVolume epv = null;
        dev.Activate(ref IID_IAudioEndpointVolume, 23, IntPtr.Zero, out epv);
        return epv;
    }

    public static float GetLevel() {
        float level = 0;
        GetVolume().GetMasterVolumeLevelScalar(out level);
        return level;
    }

    public static float VolumeUp(float amount) {
        IAudioEndpointVolume vol = GetVolume();
        float current = 0;
        vol.GetMasterVolumeLevelScalar(out current);
        float newLevel = Math.Min(1.0f, current + amount);
        Guid g = Guid.Empty;
        vol.SetMasterVolumeLevelScalar(newLevel, ref g);
        return newLevel;
    }

    public static float VolumeDown(float amount) {
        IAudioEndpointVolume vol = GetVolume();
        float current = 0;
        vol.GetMasterVolumeLevelScalar(out current);
        float newLevel = Math.Max(0.0f, current - amount);
        Guid g = Guid.Empty;
        vol.SetMasterVolumeLevelScalar(newLevel, ref g);
        return newLevel;
    }

    public static bool ToggleMute() {
        IAudioEndpointVolume vol = GetVolume();
        bool mute = false;
        vol.GetMute(out mute);
        Guid g = Guid.Empty;
        vol.SetMute(!mute, ref g);
        return !mute;
    }
}
"@

if (-not ([System.Management.Automation.PSTypeName]'MasterAudio').Type) {
    Add-Type -TypeDefinition $code
}

try {
    switch ($Action.ToLower()) {
        "up" {
            $newLevel = [MasterAudio]::VolumeUp($Step)
            $pct = [math]::Round($newLevel * 100)
            Write-Output "Master volume increased to $pct%."
        }
        "down" {
            $newLevel = [MasterAudio]::VolumeDown($Step)
            $pct = [math]::Round($newLevel * 100)
            Write-Output "Master volume decreased to $pct%."
        }
        "mute" {
            $muted = [MasterAudio]::ToggleMute()
            if ($muted) {
                Write-Output "Master volume is now MUTED."
            } else {
                $lvl = [math]::Round(([MasterAudio]::GetLevel()) * 100)
                Write-Output "Master volume UNMUTED ($lvl%)."
            }
        }
        "get" {
            $lvl = [math]::Round(([MasterAudio]::GetLevel()) * 100)
            Write-Output "Current master volume is $lvl%."
        }
        default {
            $newLevel = [MasterAudio]::VolumeUp($Step)
            $pct = [math]::Round($newLevel * 100)
            Write-Output "Master volume set to $pct%."
        }
    }
} catch {
    Write-Error "Audio adjustment failed: $_"
}
