const BASE_URL = "http://localhost:5000";

async function runTests() {
  console.log("==================================================");
  console.log("  RUNNING FULL JARVIS VERIFICATION TEST SUITE     ");
  console.log("==================================================\n");

  let passed = 0;
  let failed = 0;

  // 1. Test Spotify Search Endpoint
  try {
    const res = await fetch(`${BASE_URL}/api/spotify/search?q=shape+of+you`);
    const data = await res.json();
    if (data.results && data.results.length > 0 && data.results[0].title.toLowerCase().includes("shape")) {
      console.log(`[PASS] Spotify Search Endpoint: Found ${data.results.length} tracks. Top: "${data.results[0].title}" by ${data.results[0].artist}`);
      passed++;
    } else {
      console.log(`[FAIL] Spotify Search Endpoint: Unexpected payload:`, data);
      failed++;
    }
  } catch (e) {
    console.log(`[FAIL] Spotify Search Endpoint Error:`, e.message);
    failed++;
  }

  // 2. Test YouTube Search Endpoint
  try {
    const res = await fetch(`${BASE_URL}/api/youtube/search?q=shape+of+you`);
    const data = await res.json();
    if (data.results && data.results.length > 0) {
      console.log(`[PASS] YouTube Search Endpoint: Found ${data.results.length} videos. Top: "${data.results[0].title}"`);
      passed++;
    } else {
      console.log(`[FAIL] YouTube Search Endpoint: No results`);
      failed++;
    }
  } catch (e) {
    console.log(`[FAIL] YouTube Search Endpoint Error:`, e.message);
    failed++;
  }

  // 3. Test Proxy across 10 major websites
  const sitesToTest = [
    { name: "Wikipedia", url: "https://wikipedia.org" },
    { name: "GitHub", url: "https://github.com" },
    { name: "Search (DuckDuckGo)", url: "https://duckduckgo.com/html/?q=technology" },
    { name: "Amazon", url: "https://amazon.com" },
    { name: "Reddit", url: "https://reddit.com" },
    { name: "StackOverflow", url: "https://stackoverflow.com" },
    { name: "Weather", url: "https://weather.com" },
    { name: "Google Maps Embed", url: "https://maps.google.com/maps?output=embed" },
    { name: "Google News", url: "https://news.google.com" },
    { name: "Replit", url: "https://replit.com" },
  ];

  for (const site of sitesToTest) {
    try {
      const res = await fetch(`${BASE_URL}/api/proxy?url=${encodeURIComponent(site.url)}`);
      const html = await res.text();
      if (res.status === 200 && html.length > 100) {
        console.log(`[PASS] Proxy Site "${site.name}": Received ${html.length} bytes (HTTP 200)`);
        passed++;
      } else {
        console.log(`[FAIL] Proxy Site "${site.name}": HTTP ${res.status}, Length: ${html.length}`);
        failed++;
      }
    } catch (e) {
      console.log(`[FAIL] Proxy Site "${site.name}" Error:`, e.message);
      failed++;
    }
  }

  // 4. Test System Volume
  try {
    const res = await fetch(`${BASE_URL}/api/system/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "system", target: "volume_up" }),
    });
    const data = await res.json();
    if (data.response) {
      console.log(`[PASS] System Volume Execution: "${data.response}"`);
      passed++;
    } else {
      console.log(`[FAIL] System Volume Execution:`, data);
      failed++;
    }
  } catch (e) {
    console.log(`[FAIL] System Volume Error:`, e.message);
    failed++;
  }

  // 5. Test Screenshot Save Endpoint
  try {
    // 1x1 green PNG base64
    const samplePngBase64 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    const res = await fetch(`${BASE_URL}/api/system/save_screenshot`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageBase64: samplePngBase64 }),
    });
    const data = await res.json();
    if (data.success && data.filePath) {
      console.log(`[PASS] Screenshot Save Endpoint: Saved to "${data.filePath}"`);
      passed++;
    } else {
      console.log(`[FAIL] Screenshot Save Endpoint:`, data);
      failed++;
    }
  } catch (e) {
    console.log(`[FAIL] Screenshot Save Error:`, e.message);
    failed++;
  }

  console.log("\n==================================================");
  console.log(`  TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log("==================================================");
}

runTests();
