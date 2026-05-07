const SUPABASE_URL = "https://wbidlizbdvoqneagxddb.supabase.co";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiaWRsaXpiZHZvcW5lYWd4ZGRiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzIxNjY2OTMsImV4cCI6MjA4Nzc0MjY5M30.Q2svQ6a3bYnIXQ0Pv_aTdzHhbY-W7ric8da6LwBYIv4";

const dot = document.getElementById("status-dot");
const statusText = document.getElementById("status-text");
const statusMsg = document.getElementById("status-msg");
const connectSection = document.getElementById("connect-section");
const runSection = document.getElementById("run-section");
const tokenInput = document.getElementById("token");
const connectBtn = document.getElementById("connect-btn");
const startBtn = document.getElementById("start-btn");
const stopBtn = document.getElementById("stop-btn");
const disconnectBtn = document.getElementById("disconnect-btn");
const sentCount = document.getElementById("sent-count");
const totalCount = document.getElementById("total-count");

function setOnline(online) {
  dot.classList.toggle("online", !!online);
  statusText.textContent = online ? "Connected" : "Not connected";
  connectSection.classList.toggle("hidden", !!online);
  runSection.classList.toggle("hidden", !online);
}

async function refresh() {
  const stored = await chrome.storage.local.get(["session", "sent", "serverTotal"]);
  if (stored.session?.token) {
    setOnline(true);
    sentCount.textContent = stored.sent || 0;
    totalCount.textContent = stored.serverTotal || 0;
  } else {
    setOnline(false);
  }
}

async function ensureContentScriptReady(tabId) {
  try {
    const pong = await chrome.tabs.sendMessage(tabId, { type: "PING" });
    return !!pong?.ok;
  } catch (_) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ["content.js"],
      });
      const pong = await chrome.tabs.sendMessage(tabId, { type: "PING" });
      return !!pong?.ok;
    } catch (_) {
      return false;
    }
  }
}

connectBtn.addEventListener("click", async () => {
  const token = tokenInput.value.trim();
  if (!token) {
    statusMsg.textContent = "Paste a token first.";
    return;
  }
  connectBtn.disabled = true;
  statusMsg.textContent = "Connecting…";
  try {
    const resp = await fetch(`${SUPABASE_URL}/functions/v1/migrate-connect`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({ connection_token: token }),
    });
    const json = await resp.json();
    if (!resp.ok) throw new Error(json.error || "Connection failed");
    await chrome.storage.local.set({
      session: { token, run_id: json.run_id, org_id: json.org_id, source: json.source },
      sent: 0,
      serverTotal: 0,
    });
    chrome.runtime.sendMessage({ type: "SESSION_STARTED" });
    statusMsg.textContent = "Connected!";
    refresh();
  } catch (e) {
    statusMsg.textContent = e.message;
  } finally {
    connectBtn.disabled = false;
  }
});

startBtn.addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  const modeSel = document.getElementById("mode");
  const mode = modeSel.value === "auto" ? null : modeSel.value;

  const host = (() => {
    try {
      return new URL(tab.url || "").hostname;
    } catch {
      return "";
    }
  })();
  const supportedHosts = [
    "honeybook.com",
    "dubsado.com",
    "aisleplanner.com",
    "17hats.com",
    "planningpod.com",
    "planningpodapp.com",
  ];
  const isSupportedHost = supportedHosts.some((domain) => host === domain || host.endsWith(`.${domain}`));

  if (!isSupportedHost) {
    statusMsg.textContent =
      "Open a supported CRM tab first (HoneyBook, Dubsado, Aisle Planner, 17hats, or PlanningPod), then click Start.";
    return;
  }

  const ready = await ensureContentScriptReady(tab.id);
  if (!ready) {
    statusMsg.textContent =
      "This CRM page blocks the migrator on the current screen. Open the main app page inside that CRM, then click Start.";
    return;
  }

  try {
    const resp = await chrome.tabs.sendMessage(tab.id, { type: "START_SCRAPE", mode });
    statusMsg.textContent = `Scraping started (${resp?.mode || mode || "auto"})…`;
  } catch (_) {
    statusMsg.textContent =
      "Couldn’t start on this tab. Try the CRM’s main contacts/projects page and click Start again.";
  }
});

stopBtn.addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) chrome.tabs.sendMessage(tab.id, { type: "STOP_SCRAPE" });
  statusMsg.textContent = "Stopped.";
});

disconnectBtn.addEventListener("click", async () => {
  await chrome.storage.local.clear();
  chrome.runtime.sendMessage({ type: "SESSION_ENDED" });
  refresh();
});

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === "PROGRESS") {
    sentCount.textContent = msg.sent;
    totalCount.textContent = msg.serverTotal;
  } else if (msg?.type === "TOAST") {
    statusMsg.textContent = msg.text;
  }
});

refresh();
