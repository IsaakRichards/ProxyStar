// ProxyStar — the home half. A tiny Wisp server that the GitHub Pages gate
// connects to over a WebSocket. Browsers do their own TLS through it, so this
// box only ever sees encrypted TCP streams.
import http from "node:http";
import crypto from "node:crypto";
import { server as wisp } from "@mercuryworkshop/wisp-js/server";

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || "127.0.0.1"; // the tunnel connects locally
const KEY = process.env.PROXYSTAR_KEY || "";
// e.g. https://isaakrichards.github.io  (no trailing slash). Empty = any origin.
const ALLOWED_ORIGIN = (process.env.ALLOWED_ORIGIN || "").replace(/\/+$/, "");

if (KEY.length < 16 || !/^[A-Za-z0-9_-]+$/.test(KEY)) {
  console.error(
    "PROXYSTAR_KEY must be set: 16+ characters, letters/digits/-/_ only.\n" +
      "Make one with:  openssl rand -hex 24"
  );
  process.exit(1);
}

// Don't let the proxy reach your router, NAS, or anything else at home.
wisp.options.allow_private_ips = false;
wisp.options.allow_loopback_ips = false;
wisp.options.allow_udp_streams = false;
wisp.options.port_whitelist = [80, 443, 8080, 8443];

const keyBuf = Buffer.from(KEY);
function keyOk(given) {
  const b = Buffer.from(given);
  return b.length === keyBuf.length && crypto.timingSafeEqual(b, keyBuf);
}

function reject(socket, code, text) {
  socket.write(`HTTP/1.1 ${code} ${text}\r\nConnection: close\r\n\r\n`);
  socket.destroy();
}

const server = http.createServer((req, res) => {
  res.writeHead(200, { "content-type": "text/plain" });
  res.end("ProxyStar is standing.\n");
});

server.on("upgrade", (req, socket, head) => {
  const path = new URL(req.url, "http://local").pathname;
  // Must end in "/" — that's what tells wisp-js this is a Wisp connection.
  const m = /^\/wisp\/([^/]+)\/$/.exec(path);
  if (!m || !keyOk(decodeURIComponent(m[1]))) {
    return reject(socket, 401, "Unauthorized");
  }
  if (ALLOWED_ORIGIN && req.headers.origin !== ALLOWED_ORIGIN) {
    return reject(socket, 403, "Forbidden");
  }
  wisp.routeRequest(req, socket, head);
});

server.listen(PORT, HOST, () => {
  console.log(`ProxyStar listening on http://${HOST}:${PORT}`);
  if (!ALLOWED_ORIGIN) console.log("Tip: set ALLOWED_ORIGIN to lock it to your GitHub Pages site.");
});
