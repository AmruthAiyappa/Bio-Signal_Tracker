import { Router } from "express";
import { exec } from "child_process";
import { promisify } from "util";
import path from "path";
import fs from "fs";
import os from "os";

const execPromise = promisify(exec);
const router = Router();

function findScriptPath(scriptName: string): string {
  const candidates = [
    path.resolve(process.cwd(), "artifacts/api-server/src/utils", scriptName),
    path.resolve(process.cwd(), "src/utils", scriptName),
    path.resolve(process.cwd(), "dist/utils", scriptName),
    path.resolve(process.cwd(), scriptName),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return candidates[0];
}

router.post("/system/execute", async (req, res): Promise<void> => {
  const { action, target } = req.body;

  if (action !== "system") {
    res.status(400).json({ error: "Only 'system' action is supported by this endpoint" });
    return;
  }

  try {
    let command = "";
    let responseText = "Command executed successfully, Sir.";

    switch (target) {
      case "volume_up":
        command = `powershell -NoProfile -ExecutionPolicy Bypass -File "${findScriptPath("audio.ps1")}" -Action up`;
        responseText = "Yes, Sir. Raising the volume.";
        break;
      case "volume_down":
        command = `powershell -NoProfile -ExecutionPolicy Bypass -File "${findScriptPath("audio.ps1")}" -Action down`;
        responseText = "Understood. Lowering the volume.";
        break;
      case "mute":
        command = `powershell -NoProfile -ExecutionPolicy Bypass -File "${findScriptPath("audio.ps1")}" -Action mute`;
        responseText = "Toggling system mute state, Sir.";
        break;
      case "screenshot":
        command = `powershell -NoProfile -ExecutionPolicy Bypass -File "${findScriptPath("screenshot.ps1")}"`;
        responseText = "Screenshot captured and saved to your Pictures folder, Sir. Opening File Explorer now.";
        break;
      case "brightness_up":
        command = `powershell -Command "$b = (Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightness).CurrentBrightness; $new = [math]::min(100, $b + 15); (Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightnessMethods).WmiSetBrightness(1, $new)"`;
        responseText = "Adjusting screen brightness higher, Sir.";
        break;
      case "brightness_down":
        command = `powershell -Command "$b = (Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightness).CurrentBrightness; $new = [math]::max(0, $b - 15); (Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightnessMethods).WmiSetBrightness(1, $new)"`;
        responseText = "Dimming the display, Sir.";
        break;
      case "lock":
        command = "rundll32.exe user32.dll,LockWorkStation";
        responseText = "Workstation secured, Sir. Locking screen.";
        break;
      case "sleep":
        command = `powershell -Command "Add-Type -Assembly System.Windows.Forms; [System.Windows.Forms.Application]::SetSuspendState('Suspend', $false, $false)"`;
        responseText = "Entering standby power state. Have a good evening, Sir.";
        break;
      case "open_notepad":
        command = "start notepad";
        responseText = "Opening Notepad, Sir.";
        break;
      case "open_calculator":
        command = "start calc";
        responseText = "Launching the Calculator, Sir.";
        break;
      case "open_paint":
        command = "start mspaint";
        responseText = "Opening MS Paint, Sir.";
        break;
      case "open_taskmgr":
        command = "start taskmgr";
        responseText = "Accessing System Task Manager, Sir.";
        break;
      case "open_explorer":
        command = "start explorer";
        responseText = "Opening File Explorer, Sir.";
        break;
      case "open_cmd":
        command = "start cmd";
        responseText = "Initializing Command Terminal, Sir.";
        break;
      case "query_battery": {
        try {
          const { stdout: pctOut } = await execPromise(`powershell -Command "(Get-CimInstance Win32_Battery).EstimatedChargeRemaining"`);
          const { stdout: statusOut } = await execPromise(`powershell -Command "(Get-CimInstance Win32_Battery).BatteryStatus"`);
          
          const percent = parseInt(pctOut.trim(), 10);
          const statusCode = parseInt(statusOut.trim(), 10);
          
          if (!isNaN(percent)) {
            const isCharging = [6, 7, 8, 9].includes(statusCode);
            const isFull = statusCode === 3 || percent === 100;

            if (isFull) {
              responseText = `Sir, the battery is fully charged at 100%.`;
            } else if (isCharging) {
              responseText = `Sir, the battery is currently at ${percent}% and is charging.`;
            } else {
              responseText = `Sir, the battery is at ${percent}% and is discharging.`;
            }
          } else {
            responseText = "I'm unable to establish communication with the battery controller, Sir.";
          }
        } catch (e) {
          responseText = "I'm unable to read the battery status, Sir.";
        }
        res.json({ response: responseText });
        return;
      }
      case "query_memory": {
        try {
          const { stdout } = await execPromise(
            `powershell -Command "$os = Get-CimInstance Win32_OperatingSystem; $pct = [math]::round(($os.FreePhysicalMemory / $os.TotalVisibleMemorySize) * 100, 1); echo $pct"`
          );
          const freePct = parseFloat(stdout.trim());
          if (!isNaN(freePct)) {
            const usedPct = (100 - freePct).toFixed(1);
            responseText = `Sir, memory utilization is currently at ${usedPct}%. You have ${freePct}% of your RAM free.`;
          } else {
            responseText = "I cannot determine system memory state at the moment, Sir.";
          }
        } catch (e) {
          responseText = "I'm unable to query the system memory controller, Sir.";
        }
        res.json({ response: responseText });
        return;
      }
      case "query_cpu": {
        try {
          const { stdout } = await execPromise(
            `powershell -Command "(Get-CimInstance Win32_Processor).LoadPercentage"`
          );
          const load = parseInt(stdout.trim(), 10);
          if (!isNaN(load)) {
            responseText = `Sir, CPU load is currently at ${load}%.`;
          } else {
            responseText = "I cannot establish contact with the processor status block, Sir.";
          }
        } catch (e) {
          responseText = "Processor telemetry is offline, Sir.";
        }
        res.json({ response: responseText });
        return;
      }
      case "query_uptime": {
        try {
          const { stdout } = await execPromise(
            `powershell -Command "[math]::round(((Get-Date) - (Get-CimInstance Win32_OperatingSystem).LastBootUpTime).TotalHours, 1)"`
          );
          const hours = parseFloat(stdout.trim());
          if (!isNaN(hours)) {
            responseText = `Sir, the system has been active for ${hours} hours since the last boot cycle.`;
          } else {
            responseText = "I cannot query system boot records at this time, Sir.";
          }
        } catch (e) {
          responseText = "System logging records are unreachable, Sir.";
        }
        res.json({ response: responseText });
        return;
      }
      case "close_notepad":
        command = "taskkill /f /im notepad.exe";
        responseText = "Closing Notepad, Sir.";
        break;
      case "close_calculator":
        command = "taskkill /f /im CalculatorApp.exe & taskkill /f /im calc.exe";
        responseText = "Closing Calculator, Sir.";
        break;
      case "close_paint":
        command = "taskkill /f /im mspaint.exe";
        responseText = "Closing Paint, Sir.";
        break;
      case "close_taskmgr":
        command = "taskkill /f /im taskmgr.exe";
        responseText = "Terminating Task Manager process, Sir.";
        break;
      case "close_cmd":
        command = "taskkill /f /im cmd.exe";
        responseText = "Terminating active command terminal shells, Sir.";
        break;
      default:
        res.status(400).json({ error: `Unknown system command target: ${target}` });
        return;
    }

    if (command) {
      await execPromise(command);
    }

    res.json({ response: responseText });
  } catch (err: any) {
    res.status(500).json({ error: `System execution error: ${err.message}` });
  }
});

router.post("/system/save_screenshot", async (req, res): Promise<void> => {
  try {
    const { imageBase64 } = req.body;
    if (!imageBase64) {
      res.status(400).json({ error: "imageBase64 is required" });
      return;
    }

    const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, "");
    const buffer = Buffer.from(base64Data, "base64");

    const picturesDir = process.env.USERPROFILE
      ? path.join(process.env.USERPROFILE, "Pictures")
      : path.join(os.homedir(), "Pictures");

    if (!fs.existsSync(picturesDir)) {
      fs.mkdirSync(picturesDir, { recursive: true });
    }

    const timestamp = new Date().toISOString().replace(/[-:T.]/g, "").slice(0, 14);
    const filename = `Screenshot_${timestamp}.png`;
    const filePath = path.join(picturesDir, filename);

    fs.writeFileSync(filePath, buffer);

    try {
      execPromise(`powershell -NoProfile -Command "Start-Process explorer.exe ('/select,\\"${filePath}\\"')"`);
    } catch {}

    res.json({
      success: true,
      filePath,
      filename,
      response: `Screenshot captured and saved to your Pictures folder (${filename}), Sir. Opening File Explorer now.`
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
