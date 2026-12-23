import {
  parseCommand,
  isSafeHttpUrl,
  COMMAND_EXAMPLES,
  type CommandResult,
  type CommandContext,
} from "@workspace/command-engine";

export type { CommandResult, CommandContext };
export { isSafeHttpUrl, COMMAND_EXAMPLES };

export function processCommand(
  transcript: string,
  context: CommandContext = {},
): CommandResult {
  return parseCommand(transcript, context);
}

export function executeCommand(result: Pick<CommandResult, "action" | "target">): void {
  switch (result.action) {
    case "navigate":
      if (result.target === "back") history.back();
      else if (result.target === "forward") history.forward();
      else if (result.target === "refresh") location.reload();
      break;
    case "tab":
      // "new" is handled by the dashboard URLLaunchCard / voiceBrowserRef.
      if (result.target === "close") window.close();
      break;
    case "scroll":
      if (result.target === "top") window.scrollTo({ top: 0, behavior: "smooth" });
      else if (result.target === "bottom") {
        window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
      } else {
        window.scrollBy({
          top: result.target === "down" ? 400 : -400,
          behavior: "smooth",
        });
      }
      break;
    case "click":
      (document.activeElement as HTMLElement | null)?.click?.();
      break;
    case "selectAll": {
      const active = document.activeElement;
      if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) {
        active.select();
      } else {
        const selection = window.getSelection();
        if (selection) {
          const range = document.createRange();
          range.selectNodeContents(document.body);
          selection.removeAllRanges();
          selection.addRange(range);
        }
      }
      break;
    }
    case "copy": {
      const selected = window.getSelection()?.toString() ?? "";
      if (selected && navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(selected).catch(() => null);
      }
      break;
    }
    case "paste": {
      const active = document.activeElement;
      if (
        (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) &&
        navigator.clipboard?.readText
      ) {
        navigator.clipboard
          .readText()
          .then((text) => {
            const start = active.selectionStart ?? active.value.length;
            const end = active.selectionEnd ?? active.value.length;
            active.setRangeText(text, start, end, "end");
            active.dispatchEvent(new Event("input", { bubbles: true }));
          })
          .catch(() => null);
      }
      break;
    }
    case "zoom": {
      const el = document.documentElement as HTMLElement & {
        style: CSSStyleDeclaration & { zoom?: string };
      };
      const cur = parseFloat(el.style.zoom || "1");
      const snap = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
      const idx = snap.findIndex((v) => v >= cur - 0.01);
      let nxt = 1;
      if (result.target === "in") {
        nxt = snap[Math.min((idx < 0 ? snap.length - 1 : idx) + 1, snap.length - 1)] ?? 1.1;
      } else if (result.target === "out") {
        nxt = snap[Math.max((idx < 0 ? 0 : idx) - 1, 0)] ?? 0.9;
      }
      el.style.zoom = String(nxt);
      break;
    }
    case "fullscreen":
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => null);
      } else {
        document.exitFullscreen().catch(() => null);
      }
      break;
    case "media": {
      const media =
        (document.querySelector("video") as HTMLVideoElement | null) ??
        (document.querySelector("audio") as HTMLAudioElement | null);
      if (!media) break;
      if (result.target === "play") media.play().catch(() => null);
      else if (result.target === "pause") media.pause();
      else if (result.target === "mute") media.muted = true;
      else if (result.target === "unmute") media.muted = false;
      else if (result.target === "volume_up") media.volume = Math.min(1, media.volume + 0.1);
      else if (result.target === "volume_down") media.volume = Math.max(0, media.volume - 0.1);
      break;
    }
    case "open":
    case "info":
    case "dashboard":
    case "voice":
    default:
      // Handled by the dashboard component.
      break;
  }
}
