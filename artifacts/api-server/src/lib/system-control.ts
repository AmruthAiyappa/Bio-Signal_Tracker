import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { existsSync } from "node:fs";

const execFileAsync = promisify(execFile);

function getAudioScriptPath(): string | null {
  const candidates = [
    resolve(process.cwd(), "artifacts/api-server/src/utils/audio.ps1"),
    resolve(process.cwd(), "src/utils/audio.ps1"),
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return null;
}

async function runCoreAudio(action: string, level?: number): Promise<string | null> {
  const scriptPath = getAudioScriptPath();
  if (!scriptPath) return null;
  const args = [
    "-NoProfile",
    "-NonInteractive",
    "-ExecutionPolicy",
    "Bypass",
    "-File",
    scriptPath,
    "-Action",
    action,
    "-Step",
    "0.1",
  ];
  if (typeof level === "number") {
    args.push("-Level", String(Math.max(0, Math.min(1, level / 100))));
  }
  const { stdout } = await execFileAsync("powershell.exe", args, {
    timeout: 8000,
    windowsHide: true,
  });
  return stdout.trim();
}

export interface SystemActionResult {
  ok: boolean;
  message: string;
  action: string;
  target: string;
  details?: Record<string, unknown>;
}

const isWindows = process.platform === "win32";

/**
 * Safety toggle: enabled by default for local single-user laptop use.
 * Set LOCAL_CONTROL_ENABLED=false to disable OS-level actions.
 */
export function isLocalControlEnabled(): boolean {
  const raw = process.env["LOCAL_CONTROL_ENABLED"];
  if (!raw) return true;
  return raw.toLowerCase() !== "false" && raw !== "0";
}

async function runPowerShell(script: string, timeoutMs = 8000): Promise<string> {
  const { stdout } = await execFileAsync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
    { timeout: timeoutMs, windowsHide: true },
  );
  return stdout.trim();
}

function escapeSendKeys(text: string): string {
  // Escape special WScript.Shell SendKeys characters: + ^ % ~ ( ) { } [ ]
  return text.replace(/([+^%~(){}[\]])/g, "{$1}");
}

async function sendMediaKey(vkCode: number, repeats = 1): Promise<void> {
  const count = Math.max(1, Math.min(25, Math.round(repeats)));
  const script = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class KeySender {
  [DllImport("user32.dll")]
  public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
  public static void Tap(byte vk) {
    keybd_event(vk, 0, 0, UIntPtr.Zero);
    keybd_event(vk, 0, 2, UIntPtr.Zero);
  }
}
"@
for ($i = 0; $i -lt ${count}; $i++) { [KeySender]::Tap(${vkCode}); Start-Sleep -Milliseconds 25 }
`;
  await runPowerShell(script);
}

async function sendKeys(keys: string): Promise<void> {
  const safe = keys.replace(/'/g, "''");
  const script = `
$ws = New-Object -ComObject WScript.Shell
$ws.SendKeys('${safe}')
`;
  await runPowerShell(script);
}

// Strict allowlist of desktop apps that can be launched by voice
const APP_ALLOWLIST: Record<string, { label: string; cmd: string; args?: string[] }> = {
  notepad: { label: "Notepad", cmd: "notepad.exe" },
  calculator: { label: "Calculator", cmd: "calc.exe" },
  paint: { label: "Paint", cmd: "mspaint.exe" },
  explorer: { label: "File Explorer", cmd: "explorer.exe" },
  "task manager": { label: "Task Manager", cmd: "taskmgr.exe" },
  settings: { label: "Windows Settings", cmd: "cmd.exe", args: ["/c", "start", "ms-settings:"] },
  terminal: { label: "Terminal", cmd: "cmd.exe", args: ["/c", "start", "powershell.exe"] },
  powershell: { label: "PowerShell", cmd: "cmd.exe", args: ["/c", "start", "powershell.exe"] },
  cmd: { label: "Command Prompt", cmd: "cmd.exe", args: ["/c", "start", "cmd.exe"] },
  vscode: { label: "VS Code", cmd: "cmd.exe", args: ["/c", "start", "", "code"] },
  chrome: { label: "Google Chrome", cmd: "cmd.exe", args: ["/c", "start", "", "chrome"] },
  edge: { label: "Microsoft Edge", cmd: "cmd.exe", args: ["/c", "start", "", "msedge"] },
  spotify: { label: "Spotify", cmd: "cmd.exe", args: ["/c", "start", "spotify:"] },
  discord: { label: "Discord", cmd: "cmd.exe", args: ["/c", "start", "discord:"] },
  word: { label: "Microsoft Word", cmd: "cmd.exe", args: ["/c", "start", "", "winword"] },
  excel: { label: "Microsoft Excel", cmd: "cmd.exe", args: ["/c", "start", "", "excel"] },
  powerpoint: { label: "PowerPoint", cmd: "cmd.exe", args: ["/c", "start", "", "powerpnt"] },
  snip: { label: "Snipping Tool", cmd: "cmd.exe", args: ["/c", "start", "ms-screenclip:"] },
};

const FOLDER_ALLOWLIST: Record<string, string> = {
  downloads: join(homedir(), "Downloads"),
  documents: join(homedir(), "Documents"),
  desktop: join(homedir(), "Desktop"),
  pictures: join(homedir(), "Pictures"),
  videos: join(homedir(), "Videos"),
  music: join(homedir(), "Music"),
  home: homedir(),
};

const SPECIAL_KEYS: Record<string, { label: string; keys: string }> = {
  enter: { label: "Enter", keys: "{ENTER}" },
  escape: { label: "Escape", keys: "{ESC}" },
  space: { label: "Space", keys: " " },
  backspace: { label: "Backspace", keys: "{BACKSPACE}" },
  delete: { label: "Delete", keys: "{DELETE}" },
  tab: { label: "Tab", keys: "{TAB}" },
  up: { label: "Up Arrow", keys: "{UP}" },
  down: { label: "Down Arrow", keys: "{DOWN}" },
  left: { label: "Left Arrow", keys: "{LEFT}" },
  right: { label: "Right Arrow", keys: "{RIGHT}" },
  home: { label: "Home", keys: "{HOME}" },
  end: { label: "End", keys: "{END}" },
  copy: { label: "Ctrl+C (Copy)", keys: "^c" },
  paste: { label: "Ctrl+V (Paste)", keys: "^v" },
  cut: { label: "Ctrl+X (Cut)", keys: "^x" },
  select_all: { label: "Ctrl+A (Select All)", keys: "^a" },
  undo: { label: "Ctrl+Z (Undo)", keys: "^z" },
  redo: { label: "Ctrl+Y (Redo)", keys: "^y" },
  save: { label: "Ctrl+S (Save)", keys: "^s" },
  find: { label: "Ctrl+F (Find)", keys: "^f" },
  new_tab: { label: "Ctrl+T (New Tab)", keys: "^t" },
  close_tab: { label: "Ctrl+W (Close Tab)", keys: "^w" },
  switch_window: { label: "Alt+Tab (Switch Window)", keys: "%{TAB}" },
  close_window: { label: "Alt+F4 (Close Window)", keys: "%{F4}" },
  minimize_window: { label: "Win+Down (Minimize)", keys: "{LWIN}{DOWN}" },
  maximize_window: { label: "Win+Up (Maximize)", keys: "{LWIN}{UP}" },
  show_desktop: { label: "Win+D (Show Desktop)", keys: "^%{d}" },
};

export async function executeSystemAction(
  action: string,
  target: string,
): Promise<SystemActionResult> {
  if (!isLocalControlEnabled()) {
    return {
      ok: false,
      action,
      target,
      message: "Local laptop control is disabled (LOCAL_CONTROL_ENABLED=false).",
    };
  }

  if (!isWindows) {
    return {
      ok: false,
      action,
      target,
      message: `OS-level control currently supports Windows (detected: ${process.platform}).`,
    };
  }

  try {
    // ── Volume & Media (Core Audio exact control + VK fallback) ──────────
    if (action === "media") {
      if (target.startsWith("volume:")) {
        const pct = Math.max(0, Math.min(100, Number(target.slice(7)) || 50));
        const out = await runCoreAudio("set", pct);
        return {
          ok: Boolean(out),
          action,
          target,
          message: out ?? `Unable to set exact volume (audio.ps1 not found).`,
        };
      }
      switch (target) {
        case "volume_get": {
          const out = await runCoreAudio("get");
          return {
            ok: Boolean(out),
            action,
            target,
            message: out ?? "Unable to read master volume.",
          };
        }
        case "volume_up": {
          const out = await runCoreAudio("up");
          if (out) return { ok: true, action, target, message: out };
          await sendMediaKey(0xaf, 5);
          return { ok: true, action, target, message: "System volume increased." };
        }
        case "volume_down": {
          const out = await runCoreAudio("down");
          if (out) return { ok: true, action, target, message: out };
          await sendMediaKey(0xae, 5);
          return { ok: true, action, target, message: "System volume decreased." };
        }
        case "mute": {
          const out = await runCoreAudio("mute");
          if (out) return { ok: true, action, target, message: out };
          await sendMediaKey(0xad, 1);
          return { ok: true, action, target, message: "Toggled system mute." };
        }
        case "unmute": {
          const out = await runCoreAudio("unmute");
          if (out) return { ok: true, action, target, message: out };
          await sendMediaKey(0xad, 1);
          return { ok: true, action, target, message: "Toggled system mute." };
        }
        case "play":
        case "pause":
        case "play_pause":
          await sendMediaKey(0xb3, 1);
          return { ok: true, action, target, message: "Toggled system media play/pause." };
        case "next_track":
          await sendMediaKey(0xb0, 1);
          return { ok: true, action, target, message: "Skipped to next track." };
        case "prev_track":
          await sendMediaKey(0xb1, 1);
          return { ok: true, action, target, message: "Returned to previous track." };
        case "stop_media":
          await sendMediaKey(0xb2, 1);
          return { ok: true, action, target, message: "Stopped media playback." };
      }
    }

    // ── System-level controls ────────────────────────────────────────────
    if (action === "system") {
      // Brightness controls
      if (target === "brightness_up" || target === "brightness_down" || target.startsWith("brightness:")) {
        let script = "";
        if (target === "brightness_up") {
          script = `$m = Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods; $c = (Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightness).CurrentBrightness; $n = [Math]::Min(100, $c + 15); Invoke-CimMethod -InputObject $m -MethodName WmiSetBrightness -Arguments @{Timeout=1; Brightness=$n} | Out-Null; $n`;
        } else if (target === "brightness_down") {
          script = `$m = Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods; $c = (Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightness).CurrentBrightness; $n = [Math]::Max(10, $c - 15); Invoke-CimMethod -InputObject $m -MethodName WmiSetBrightness -Arguments @{Timeout=1; Brightness=$n} | Out-Null; $n`;
        } else {
          const level = Math.max(10, Math.min(100, Number(target.split(":")[1]) || 70));
          script = `$m = Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods; Invoke-CimMethod -InputObject $m -MethodName WmiSetBrightness -Arguments @{Timeout=1; Brightness=${level}} | Out-Null; ${level}`;
        }
        const newLevel = await runPowerShell(script);
        return { ok: true, action, target, message: `Screen brightness set to ${newLevel}%.` };
      }

      // Desktop app launcher (allowlisted)
      if (target.startsWith("app:")) {
        const key = target.slice(4).toLowerCase();
        const app = APP_ALLOWLIST[key];
        if (!app) {
          return { ok: false, action, target, message: `App "${key}" is not in the safe allowlist.` };
        }
        execFile(app.cmd, app.args ?? [], { windowsHide: false }).unref();
        return { ok: true, action, target, message: `Launched ${app.label}.` };
      }

      // Folder launcher (allowlisted)
      if (target.startsWith("folder:")) {
        const key = target.slice(7).toLowerCase();
        const folderPath = FOLDER_ALLOWLIST[key];
        if (!folderPath) {
          return { ok: false, action, target, message: `Folder "${key}" is not recognized.` };
        }
        execFile("explorer.exe", [folderPath], { windowsHide: false }).unref();
        return { ok: true, action, target, message: `Opened ${key} folder.` };
      }

      // Typing / dictation
      if (target.startsWith("type:")) {
        const text = target.slice(5);
        if (!text) return { ok: false, action, target, message: "No text provided to type." };
        await sendKeys(escapeSendKeys(text));
        return { ok: true, action, target, message: `Typed: "${text}"` };
      }

      // Keyboard & window shortcuts
      if (target.startsWith("key:")) {
        const keyName = target.slice(4);
        if (keyName === "show_desktop") {
          await runPowerShell(`(New-Object -ComObject Shell.Application).ToggleDesktop()`);
          return { ok: true, action, target, message: "Toggled desktop view." };
        }
        const mapping = SPECIAL_KEYS[keyName];
        if (!mapping) {
          return { ok: false, action, target, message: `Unknown key shortcut: "${keyName}".` };
        }
        await sendKeys(mapping.keys);
        return { ok: true, action, target, message: `Pressed ${mapping.label}.` };
      }

      // Screenshot
      if (target === "screenshot") {
        const outPath = join(
          homedir(),
          "Pictures",
          `screenshot-${new Date().toISOString().replace(/[:.]/g, "-")}.png`,
        );
        const safePath = outPath.replace(/'/g, "''");
        await runPowerShell(`
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$bmp = New-Object System.Drawing.Bitmap $bounds.Width, $bounds.Height
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.CopyFromScreen($bounds.Location, [System.Drawing.Point]::Empty, $bounds.Size)
$dir = Split-Path '${safePath}' -Parent
if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
$bmp.Save('${safePath}', [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
`);
        return {
          ok: true,
          action,
          target,
          message: `Screenshot saved to ${outPath}`,
          details: { path: outPath },
        };
      }

      // Lock / Sleep / Safe Scheduled Power
      if (target === "lock") {
        await runPowerShell(`rundll32.exe user32.dll,LockWorkStation`);
        return { ok: true, action, target, message: "Screen locked." };
      }

      if (target === "sleep") {
        execFile("rundll32.exe", ["powrprof.dll,SetSuspendState", "0,1,0"], {
          windowsHide: true,
        }).unref();
        return { ok: true, action, target, message: "Putting laptop to sleep." };
      }

      if (target === "shutdown") {
        await execFileAsync("shutdown.exe", ["/s", "/t", "60"]);
        return {
          ok: true,
          action,
          target,
          message: "Shutdown scheduled in 60s. Say 'cancel shutdown' to abort.",
        };
      }

      if (target === "restart") {
        await execFileAsync("shutdown.exe", ["/r", "/t", "60"]);
        return {
          ok: true,
          action,
          target,
          message: "Restart scheduled in 60s. Say 'cancel shutdown' to abort.",
        };
      }

      if (target === "cancel_shutdown") {
        await execFileAsync("shutdown.exe", ["/a"]);
        return { ok: true, action, target, message: "Scheduled shutdown/restart cancelled." };
      }

      // System stats readouts
      if (target === "battery") {
        const out = await runPowerShell(
          `$b = Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue; if ($b) { "$($b.EstimatedChargeRemaining)|$($b.BatteryStatus)" } else { "AC_ONLY" }`,
        );
        if (out === "AC_ONLY") {
          return { ok: true, action, target, message: "No battery detected (desktop/AC power)." };
        }
        const [pct, status] = out.split("|");
        const stateLabel = status === "2" ? "charging/plugged in" : "on battery";
        return { ok: true, action, target, message: `Battery: ${pct}% (${stateLabel}).` };
      }

      if (target === "cpu") {
        const out = await runPowerShell(
          `(Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average`,
        );
        return { ok: true, action, target, message: `CPU usage: ${Math.round(Number(out) || 0)}%.` };
      }

      if (target === "ram") {
        const out = await runPowerShell(
          `$os = Get-CimInstance Win32_OperatingSystem; $used = [Math]::Round(($os.TotalVisibleMemorySize - $os.FreePhysicalMemory)/1MB, 1); $total = [Math]::Round($os.TotalVisibleMemorySize/1MB, 1); "$used/$total"`,
        );
        const [used, total] = out.split("/");
        return { ok: true, action, target, message: `RAM usage: ${used} GB / ${total} GB.` };
      }

      if (target === "disk") {
        const out = await runPowerShell(
          `$d = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='C:'"; $free = [Math]::Round($d.FreeSpace/1GB, 1); $size = [Math]::Round($d.Size/1GB, 1); "$free/$size"`,
        );
        const [free, size] = out.split("/");
        return { ok: true, action, target, message: `C: drive free space: ${free} GB of ${size} GB.` };
      }
    }

    return {
      ok: false,
      action,
      target,
      message: `Unsupported system action: ${action}(${target}).`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      action,
      target,
      message: `System action failed: ${msg}`,
    };
  }
}

export const SYSTEM_APPS = Object.keys(APP_ALLOWLIST);
export const SYSTEM_FOLDERS = Object.keys(FOLDER_ALLOWLIST);
