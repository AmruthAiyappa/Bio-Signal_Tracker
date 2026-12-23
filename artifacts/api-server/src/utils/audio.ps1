param (
    [string]$Action = "up",
    [float]$Step = 0.08,
    [float]$Level = -1
)

$code = @"
using System;
using System.Runtime.InteropServices;

[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IAudioEndpointVolume {
    int RegisterControlChangeNotify(IntPtr pNotify);
    int UnregisterControlChangeNotify(IntPtr pNotify);
    int GetChannelCount(out uint pnChannelCount);
    int SetMasterVolumeLevel(float fLevelDB, ref Guid pguidEventContext);
    int SetMasterVolumeLevelScalar(float fLevel, ref Guid pguidEventContext);
    int GetMasterVolumeLevel(out float pfLevelDB);
    int GetMasterVolumeLevelScalar(out float pfLevel);
    int SetChannelVolumeLevel(uint nChannel, float fLevelDB, ref Guid pguidEventContext);
    int SetChannelVolumeLevelScalar(uint nChannel, float fLevel, ref Guid pguidEventContext);
    int GetChannelVolumeLevel(uint nChannel, out float pfLevelDB);
    int GetChannelVolumeLevelScalar(uint nChannel, out float pfLevel);
    int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, ref Guid pguidEventContext);
    int GetMute(out bool pbMute);
    int GetVolumeStepInfo(out uint pnStep, out uint pnStepCount);
    int VolumeStepUp(ref Guid pguidEventContext);
    int VolumeStepDown(ref Guid pguidEventContext);
    int QueryHardwareSupport(out uint pdwHardwareSupportMask);
    int GetVolumeRange(out float pflVolumeMindB, out float pflVolumeMaxdB, out float pflVolumeIncrementdB);
}

[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IMMDevice {
    int Activate(ref Guid id, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object aev);
}

[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IMMDeviceEnumerator {
    int EnumAudioEndpoints(int dataFlow, int stateMask, out IntPtr devices);
    int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint);
}

[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
public class MMDeviceEnumeratorComObject { }

public class AudioMaster {
    public static IAudioEndpointVolume GetEndpointVolume() {
        IMMDeviceEnumerator enumerator = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject());
        IMMDevice dev = null;
        enumerator.GetDefaultAudioEndpoint(0, 0, out dev);
        Guid IID_IAudioEndpointVolume = typeof(IAudioEndpointVolume).GUID;
        object epvObj = null;
        dev.Activate(ref IID_IAudioEndpointVolume, 23, IntPtr.Zero, out epvObj);
        return (IAudioEndpointVolume)epvObj;
    }

    public static float GetLevel() {
        float level = 0f;
        GetEndpointVolume().GetMasterVolumeLevelScalar(out level);
        return level;
    }

    public static float VolumeUp(float amount) {
        IAudioEndpointVolume vol = GetEndpointVolume();
        float current = 0f;
        vol.GetMasterVolumeLevelScalar(out current);
        float newLevel = Math.Min(1.0f, current + amount);
        Guid g = Guid.Empty;
        vol.SetMasterVolumeLevelScalar(newLevel, ref g);
        return newLevel;
    }

    public static float VolumeDown(float amount) {
        IAudioEndpointVolume vol = GetEndpointVolume();
        float current = 0f;
        vol.GetMasterVolumeLevelScalar(out current);
        float newLevel = Math.Max(0.0f, current - amount);
        Guid g = Guid.Empty;
        vol.SetMasterVolumeLevelScalar(newLevel, ref g);
        return newLevel;
    }

    public static bool ToggleMute() {
        IAudioEndpointVolume vol = GetEndpointVolume();
        bool mute = false;
        vol.GetMute(out mute);
        Guid g = Guid.Empty;
        vol.SetMute(!mute, ref g);
        return !mute;
    }

    public static void SetMute(bool muted) {
        IAudioEndpointVolume vol = GetEndpointVolume();
        Guid g = Guid.Empty;
        vol.SetMute(muted, ref g);
    }

    public static float SetLevel(float level) {
        IAudioEndpointVolume vol = GetEndpointVolume();
        float clamped = Math.Max(0.0f, Math.Min(1.0f, level));
        Guid g = Guid.Empty;
        vol.SetMasterVolumeLevelScalar(clamped, ref g);
        return clamped;
    }
}
"@

if (-not ([System.Management.Automation.PSTypeName]'AudioMaster').Type) {
    Add-Type -TypeDefinition $code
}

try {
    switch ($Action.ToLower()) {
        "up" {
            $newLevel = [AudioMaster]::VolumeUp($Step)
            $pct = [math]::Round($newLevel * 100)
            Write-Output "Master volume increased to $pct%."
        }
        "down" {
            $newLevel = [AudioMaster]::VolumeDown($Step)
            $pct = [math]::Round($newLevel * 100)
            Write-Output "Master volume decreased to $pct%."
        }
        "mute" {
            [AudioMaster]::SetMute($true)
            Write-Output "Master volume is now MUTED."
        }
        "unmute" {
            [AudioMaster]::SetMute($false)
            $lvl = [math]::Round(([AudioMaster]::GetLevel()) * 100)
            Write-Output "Master volume UNMUTED ($lvl%)."
        }
        "set" {
            $newLevel = [AudioMaster]::SetLevel($Level)
            $pct = [math]::Round($newLevel * 100)
            Write-Output "Master volume set to $pct%."
        }
        "toggle_mute" {
            $muted = [AudioMaster]::ToggleMute()
            if ($muted) {
                Write-Output "Master volume is now MUTED."
            } else {
                $lvl = [math]::Round(([AudioMaster]::GetLevel()) * 100)
                Write-Output "Master volume UNMUTED ($lvl%)."
            }
        }
        "get" {
            $lvl = [math]::Round(([AudioMaster]::GetLevel()) * 100)
            Write-Output "Current master volume is $lvl%."
        }
        default {
            $newLevel = [AudioMaster]::VolumeUp($Step)
            $pct = [math]::Round($newLevel * 100)
            Write-Output "Master volume set to $pct%."
        }
    }
} catch {
    Write-Error "Audio adjustment failed: $_"
}
