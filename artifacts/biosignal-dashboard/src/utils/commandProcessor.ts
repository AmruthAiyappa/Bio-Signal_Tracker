export function processCommand(transcript: string): { action: string; target: string; response: string } {
  const lower = transcript.toLowerCase().trim();
  
  if (lower === "open youtube") {
    return { action: "open", target: "https://youtube.com", response: "Opening YouTube..." };
  }
  if (lower === "scroll down") {
    return { action: "scroll", target: "down", response: "Scrolling down..." };
  }
  if (lower === "scroll up") {
    return { action: "scroll", target: "up", response: "Scrolling up..." };
  }
  if (lower === "click") {
    return { action: "click", target: "focused", response: "Click dispatched." };
  }
  if (lower.startsWith("open ")) {
    const word = lower.replace("open ", "").trim().split(" ")[0]; // just get the next word
    return { action: "open", target: `https://${word}.com`, response: `Opening ${word}...` };
  }
  
  return { action: "unknown", target: transcript, response: "Command not recognized." };
}

export function executeCommand(result: ReturnType<typeof processCommand>): void {
  if (result.action === "open") {
    window.open(result.target, "_blank");
  } else if (result.action === "scroll") {
    window.scrollBy({
      top: result.target === "down" ? 300 : -300,
      behavior: "smooth"
    });
  } else if (result.action === "click") {
    const active = document.activeElement as HTMLElement;
    if (active && typeof active.click === "function") {
      active.click();
    }
  }
}
