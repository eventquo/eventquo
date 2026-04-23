const SUPABASE_URL = "https://wbidlizbdvoqneagxddb.supabase.co";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiaWRsaXpiZHZvcW5lYWd4ZGRiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzIxNjY2OTMsImV4cCI6MjA4Nzc0MjY5M30.Q2svQ6a3bYnIXQ0Pv_aTdzHhbY-W7ric8da6LwBYIv4";

let heartbeatTimer = null;

async function getSession() {
  const { session } = await chrome.storage.local.get("session");
  return session;
}

async function postJson(path, body) {
  return fetch(`${SUPABASE_URL}/functions/v1/${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    },
    body: JSON.stringify(body),
  });
}

async function sendBatchWithRetry(payload, attempt = 0) {
  try {
    const resp = await postJson("migrate-data", payload);
    if (resp.status >= 500 && attempt < 4) {
      const wait = 500 * Math.pow(2, attempt);
      await new Promise((r) => setTimeout(r, wait));
      return sendBatchWithRetry(payload, attempt + 1);
    }
    const json = await resp.json();
    if (!resp.ok) {
      chrome.runtime
        .sendMessage({ type: "TOAST", text: json.error || `Error ${resp.status}` })
        .catch(() => {});
      return null;
    }
    return json;
  } catch (e) {
    if (attempt < 4) {
      await new Promise((r) => setTimeout(r, 500 * Math.pow(2, attempt)));
      return sendBatchWithRetry(payload, attempt + 1);
    }
    chrome.runtime.sendMessage({ type: "TOAST", text: e.message }).catch(() => {});
    return null;
  }
}

async function startHeartbeat() {
  stopHeartbeat();
  heartbeatTimer = setInterval(async () => {
    const session = await getSession();
    if (!session?.token) return stopHeartbeat();
    try {
      await postJson("migrate-connect", { connection_token: session.token });
    } catch (_) {
      /* ignore */
    }
  }, 20_000);
}

function stopHeartbeat() {
  if (heartbeatTimer) clearInterval(heartbeatTimer);
  heartbeatTimer = null;
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    if (msg?.type === "SESSION_STARTED") {
      startHeartbeat();
      sendResponse({ ok: true });
    } else if (msg?.type === "SESSION_ENDED") {
      stopHeartbeat();
      sendResponse({ ok: true });
    } else if (msg?.type === "BATCH") {
      const session = await getSession();
      if (!session?.token) return sendResponse({ ok: false, error: "no_session" });
      const result = await sendBatchWithRetry({
        connection_token: session.token,
        entity_type: msg.entity_type,
        records: msg.records,
      });
      if (result) {
        const { sent = 0 } = await chrome.storage.local.get("sent");
        const newSent = sent + msg.records.length;
        await chrome.storage.local.set({
          sent: newSent,
          serverTotal: result.run_total,
        });
        chrome.runtime
          .sendMessage({ type: "PROGRESS", sent: newSent, serverTotal: result.run_total })
          .catch(() => {});
      }
      sendResponse({ ok: !!result, result });
    }
  })();
  return true;
});

// Resume heartbeat if a session already exists when the worker boots
getSession().then((s) => {
  if (s?.token) startHeartbeat();
});
