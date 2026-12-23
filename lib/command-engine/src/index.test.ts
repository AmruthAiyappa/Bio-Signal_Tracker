import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeTranscript,
  isSafeHttpUrl,
  buildSearchUrl,
  parseCommand,
} from "./index.ts";

describe("normalizeTranscript", () => {
  it("strips filler and politeness words", () => {
    assert.equal(normalizeTranscript("um please can you scroll down"), "scroll down");
    assert.equal(normalizeTranscript("Hey system, kindly open github"), "open github");
  });

  it("applies phonetic corrections", () => {
    assert.equal(normalizeTranscript("scrawl down"), "scroll down");
    assert.equal(normalizeTranscript("open get hub"), "open github");
    assert.equal(normalizeTranscript("top listening"), "stop listening");
    assert.equal(normalizeTranscript("open u tube"), "open youtube");
    assert.equal(normalizeTranscript("full screen"), "fullscreen");
    assert.equal(normalizeTranscript("reload"), "refresh");
  });
});

describe("isSafeHttpUrl", () => {
  it("allows http and https URLs", () => {
    assert.equal(isSafeHttpUrl("https://github.com"), true);
    assert.equal(isSafeHttpUrl("http://localhost:8080/api/healthz"), true);
  });

  it("rejects unsafe protocols and malformed URLs", () => {
    assert.equal(isSafeHttpUrl("javascript:alert(1)"), false);
    assert.equal(isSafeHttpUrl("data:text/html,<h1>x</h1>"), false);
    assert.equal(isSafeHttpUrl("not a url"), false);
  });
});

describe("buildSearchUrl", () => {
  it("uses site-specific templates when known", () => {
    const res = buildSearchUrl("lofi beats", "youtube");
    assert.equal(res.siteName, "Youtube");
    assert.equal(res.url, "https://youtube.com/search?q=lofi%20beats");
  });

  it("falls back to Google for unknown or missing site", () => {
    const res = buildSearchUrl("biosignal hci", null);
    assert.equal(res.siteName, "Google");
    assert.equal(res.url, "https://google.com/search?q=biosignal%20hci");
  });
});

describe("parseCommand", () => {
  it("prioritizes stop listening over generic commands", () => {
    const res = parseCommand("stop listening");
    assert.equal(res.action, "voice");
    assert.equal(res.target, "idle");
  });

  it("matches play X on spotify before generic play", () => {
    const res = parseCommand("play believer on spotify");
    assert.equal(res.action, "open");
    assert.equal(res.siteName, "spotify");
    assert.equal(res.target, "https://open.spotify.com/search/believer");
  });

  it("supports context-aware generic search", () => {
    const res = parseCommand("search for mechanical keyboard", { lastSite: "amazon" });
    assert.equal(res.action, "open");
    assert.equal(res.target, "https://amazon.com/s?k=mechanical%20keyboard");
    assert.equal(res.siteName, "amazon");
  });

  it("supports explicit site search overriding context", () => {
    const res = parseCommand("search for react hooks in github", { lastSite: "amazon" });
    assert.equal(res.action, "open");
    assert.equal(res.target, "https://github.com/search?q=react%20hooks");
    assert.equal(res.siteName, "github");
  });

  it("handles navigation, scroll, zoom, and dashboard commands", () => {
    assert.deepEqual(
      { a: parseCommand("go back").action, t: parseCommand("go back").target },
      { a: "navigate", t: "back" },
    );
    assert.deepEqual(
      { a: parseCommand("scroll to top").action, t: parseCommand("scroll to top").target },
      { a: "scroll", t: "top" },
    );
    assert.deepEqual(
      { a: parseCommand("zoom in").action, t: parseCommand("zoom in").target },
      { a: "zoom", t: "in" },
    );
    assert.deepEqual(
      { a: parseCommand("clear logs").action, t: parseCommand("clear logs").target },
      { a: "dashboard", t: "clear_logs" },
    );
  });

  it("supports explicit simulation and voice enable/disable targets", () => {
    assert.equal(parseCommand("start simulation").target, "start_sim");
    assert.equal(parseCommand("stop simulation").target, "stop_sim");
    assert.equal(parseCommand("toggle simulation").target, "toggle_sim");
    assert.equal(parseCommand("enable voice").target, "enable_voice");
    assert.equal(parseCommand("disable voice").target, "disable_voice");
    assert.equal(parseCommand("toggle voice").target, "toggle_voice");
    assert.equal(parseCommand("toggle bio trigger").target, "toggle_bio_trigger");
  });

  it("supports live biosignal triggers, readouts, and log filter commands", () => {
    assert.equal(parseCommand("trigger emg").target, "trigger_emg");
    assert.equal(parseCommand("trigger blink").target, "trigger_blink");
    assert.equal(parseCommand("heart rate").target, "read_bpm");
    assert.equal(parseCommand("signal strength").target, "read_signal");
    assert.equal(parseCommand("export logs").target, "export_logs");
    assert.equal(parseCommand("bio logs").target, "filter_biosignal");
    assert.equal(parseCommand("voice logs").target, "filter_voice");
    assert.equal(parseCommand("command logs").target, "filter_command");
    assert.equal(parseCommand("system logs").target, "filter_system");
    assert.equal(parseCommand("show all logs").target, "filter_all");
    assert.equal(parseCommand("show commands").target, "show_commands");
    assert.equal(parseCommand("reset context").target, "clear_context");
  });

  it("supports OS-level laptop control commands", () => {
    assert.deepEqual(
      { a: parseCommand("open calculator").action, t: parseCommand("open calculator").target },
      { a: "system", t: "app:calculator" },
    );
    assert.deepEqual(
      { a: parseCommand("open vs code").action, t: parseCommand("open vs code").target },
      { a: "system", t: "app:vscode" },
    );
    assert.deepEqual(
      { a: parseCommand("open downloads").action, t: parseCommand("open downloads").target },
      { a: "system", t: "folder:downloads" },
    );
    assert.equal(parseCommand("set brightness to 70").target, "brightness:70");
    assert.equal(parseCommand("set volume to 45").target, "volume:45");
    assert.equal(parseCommand("volume level").target, "volume_get");
    assert.equal(parseCommand("brightness up").target, "brightness_up");
    assert.equal(parseCommand("brightness down").target, "brightness_down");
    assert.equal(parseCommand("take screenshot").target, "screenshot");
    assert.equal(parseCommand("lock screen").target, "lock");
    assert.equal(parseCommand("cancel shutdown").target, "cancel_shutdown");
    assert.equal(parseCommand("battery status").target, "battery");
    assert.equal(parseCommand("cpu usage").target, "cpu");
    assert.equal(parseCommand("ram usage").target, "ram");
    assert.equal(parseCommand("disk space").target, "disk");
    assert.equal(parseCommand("next track").target, "next_track");
    assert.equal(parseCommand("previous track").target, "prev_track");
    assert.equal(parseCommand("switch window").target, "key:switch_window");
    assert.equal(parseCommand("type hello world").target, "type:hello world");
    assert.equal(parseCommand("press enter").target, "key:enter");
    assert.equal(parseCommand("undo").target, "key:undo");
    assert.equal(parseCommand("save file").target, "key:save");
  });

  it("blocks unsafe protocols in generic open", () => {
    const res = parseCommand("open javascript:alert(1)");
    assert.equal(res.action, "unknown");
  });

  it("handles empty and unknown commands cleanly", () => {
    assert.equal(parseCommand("um uh please").action, "unknown");
    assert.equal(parseCommand("um uh please").confidence, 0);
    assert.equal(parseCommand("xyzzy qwerty foo").action, "unknown");
  });
});
