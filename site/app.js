const $ = (id) => document.getElementById(id);
const BASE = new URL("./", location.href);

// ---------- settings ----------
const settings = {
  get server() { return localStorage.getItem("proxystar.server") || ""; },
  set server(v) { localStorage.setItem("proxystar.server", v.trim()); },
  get key() { return localStorage.getItem("proxystar.key") || ""; },
  set key(v) { localStorage.setItem("proxystar.key", v.trim()); },
};

function wispUrl() {
  if (!settings.server || !settings.key) return null;
  const raw = settings.server.includes("://") ? settings.server : "https://" + settings.server;
  const u = new URL(raw);
  u.protocol = u.protocol === "http:" || u.protocol === "ws:" ? "ws:" : "wss:";
  u.pathname = u.pathname.replace(/\/+$/, "") + "/wisp/" + encodeURIComponent(settings.key) + "/";
  u.search = "";
  u.hash = "";
  return u.href;
}

function say(msg, kind = "") {
  $("status").textContent = msg;
  $("status").className = kind;
}

// ---------- proxy plumbing ----------
let connection;
async function ready() {
  if (!("serviceWorker" in navigator)) {
    throw new Error("This browser can't run service workers (try Chrome/Edge, not a private window).");
  }
  const wisp = wispUrl();
  if (!wisp) {
    $("settings").open = true;
    throw new Error("Set your server URL and key first.");
  }
  await navigator.serviceWorker.register(new URL("sw.js", BASE), { scope: BASE.pathname });
  await navigator.serviceWorker.ready;
  connection ??= new BareMux.BareMuxConnection(new URL("baremux/worker.js", BASE).href);
  await connection.setTransport(new URL("epoxy/index.mjs", BASE).href, [{ wisp }]);
}

function toUrl(input) {
  input = input.trim();
  try {
    const u = new URL(input);
    if (u.protocol === "http:" || u.protocol === "https:") return u.href;
  } catch {}
  if (/^[^\s]+\.[a-z]{2,}(\/\S*)?$/i.test(input)) return "https://" + input;
  return "https://duckduckgo.com/?q=" + encodeURIComponent(input);
}

function proxied(url) {
  return __uv$config.prefix + __uv$config.encodeUrl(url);
}

// ---------- UI ----------
$("server").value = settings.server;
$("key").value = settings.key;
if (!settings.server || !settings.key) $("settings").open = true;

$("save").onclick = () => {
  settings.server = $("server").value;
  settings.key = $("key").value;
  say("Saved.", "good");
};

$("test").onclick = () => {
  settings.server = $("server").value;
  settings.key = $("key").value;
  const url = wispUrl();
  if (!url) return say("Fill in both fields first.", "bad");
  say("Knocking…");
  const ws = new WebSocket(url);
  const timer = setTimeout(() => { ws.close(); say("No answer — is the server and tunnel running?", "bad"); }, 8000);
  ws.onopen = () => { clearTimeout(timer); ws.close(); say("The gate opens. You're connected.", "good"); };
  ws.onerror = () => { clearTimeout(timer); say("Refused — wrong key, wrong URL, or the server is down.", "bad"); };
};

$("go").onsubmit = async (e) => {
  e.preventDefault();
  const input = $("url").value;
  if (!input.trim()) return;
  say("Opening…");
  try {
    await ready();
  } catch (err) {
    return say(err.message || String(err), "bad");
  }
  say("");
  $("frame").src = proxied(toUrl(input));
  $("viewer").hidden = false;
};

// If the connection to home blipped, UV shows its error page. Open a fresh
// connection and quietly try again a couple of times before giving up.
let retries = 0;
function looksLikeConnectError(doc) {
  const text = doc?.body?.innerText || "";
  return text.includes("Error processing your request") &&
    /websocket did not open|WebSocketConnectFailed|Wisp WebSocket/i.test(text);
}

$("frame").addEventListener("load", async () => {
  let doc;
  try { doc = $("frame").contentDocument; } catch {}
  if (doc && looksLikeConnectError(doc)) {
    if (retries < 3) {
      retries++;
      $("where").textContent = `Reconnecting to home… (try ${retries} of 3)`;
      await new Promise((r) => setTimeout(r, 800 * retries));
      try { await ready(); } catch {}
      $("frame").contentWindow.location.reload();
      return;
    }
    $("where").textContent = "Couldn't reach your home server. Is it running?";
    return;
  }
  retries = 0;
  try {
    const path = $("frame").contentWindow.location.pathname;
    const enc = path.slice(path.indexOf(__uv$config.prefix) + __uv$config.prefix.length);
    $("where").textContent = __uv$config.decodeUrl(enc);
  } catch {
    $("where").textContent = "";
  }
});

$("home").onclick = () => {
  $("viewer").hidden = true;
  $("frame").src = "about:blank";
  $("url").focus();
};
$("reload").onclick = () => $("frame").contentWindow.location.reload();
$("newtab").onclick = () => window.open($("frame").contentWindow.location.href, "_blank");
