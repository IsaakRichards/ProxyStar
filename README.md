# ProxyStar

**🌐 Open the gate: https://isaakrichards.github.io/ProxyStar/**

A personal web proxy in two parts:

- **The gate** (`site/`) is a static page on GitHub Pages. You open it, type a URL, and the page loads inside it.
- **The keep** (`server/`) is a small Wisp server on your home box. The gate opens a WebSocket to it, and all the browsing traffic flows through your home connection.

```
your browser ──(github.io page + service worker)──wss──▶ tunnel ──▶ home box ──▶ the internet
```

The gate uses [Ultraviolet](https://github.com/titaniumnetwork-dev/Ultraviolet) to rewrite pages and [Epoxy](https://github.com/MercuryWorkshop/epoxy-transport) as the transport. Epoxy does TLS **inside your browser**, so HTTPS stays end-to-end encrypted. Your home box only moves encrypted bytes.

---

## 1. Home server

### Easiest: .deb (Debian, Ubuntu, Mint, Raspberry Pi OS)

Download `proxystar_<version>_amd64.deb` (or `_arm64.deb`) from [Releases](../../releases), then:

```bash
sudo apt install ./proxystar_*_amd64.deb
```

The installer prints a fresh key and starts the `proxystar` service. The config lives in `/etc/proxystar/proxystar.env`. Upgrades keep that file, and `sudo apt purge proxystar` removes everything.

### Prebuilt tarball (any Linux)

Download the latest `proxystar-server-linux-x64.tar.gz` from [Releases](../../releases). For a Raspberry Pi or another ARM box, download `-arm64` instead. These builds have Node built in, so there's nothing else to install.

```bash
tar -xzf proxystar-server-linux-x64.tar.gz
cd proxystar-server-linux-x64
sudo ./install.sh          # installs to /opt/proxystar, makes a key, starts the service
```

The installer prints your key. Set `ALLOWED_ORIGIN` in `/opt/proxystar/.env`, then run `sudo systemctl restart proxystar`. To upgrade, run a newer release's `install.sh`. It keeps your `.env`.

**Making a release:** push a tag, e.g. `git tag v0.2.0 && git push origin v0.2.0`. You can also run the "Release server (Linux)" workflow by hand from the Actions tab.

### From source

Needs Node 18 or newer.

```bash
cd server
npm install
cp .env.example .env
openssl rand -hex 24          # paste this into PROXYSTAR_KEY in .env
set -a; . ./.env; set +a; npm start
```

Visit `http://127.0.0.1:8080`. You should see "ProxyStar is standing."

To start it at boot, edit the paths and user in `proxystar.service`, then run:

```bash
sudo cp proxystar.service /etc/systemd/system/
sudo systemctl enable --now proxystar
```

Built-in safety rules:
- The server only accepts connections that present the key.
- If `ALLOWED_ORIGIN` is set, it only accepts connections from your GitHub Pages site.
- It refuses to connect to private or loopback IPs, so nobody can reach your router or LAN through it.
- Only ports 80, 443, 8080 and 8443 are allowed. UDP is off.

## 2. Expose it with HTTPS (no port forwarding)

GitHub Pages is HTTPS, so the server must be reachable over `wss://`. Pick one:

**Tailscale Funnel**: free, with a stable URL. This is the best fit.
```bash
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up
sudo tailscale funnel --bg 8080     # first run gives a link to enable Funnel
```
Your server URL is `https://<machine>.<tailnet>.ts.net`.

**Cloudflare quick tunnel**: zero setup, but the URL changes every restart.
```bash
cloudflared tunnel --url http://localhost:8080
```
Your server URL is the `https://….trycloudflare.com` address it prints. If you own a domain on Cloudflare, a named tunnel gives you a fixed URL.

## 3. The gate on GitHub Pages

1. Push this repo to GitHub.
2. Go to **Settings → Pages → Source** and choose **GitHub Actions**.
3. The workflow installs the proxy libraries, assembles the site and deploys it. The base path is worked out automatically from the repo name, and `CNAME` / `user.github.io` repos are handled.
4. Set `ALLOWED_ORIGIN=https://<you>.github.io` in the server's `.env`, then restart the server.

## 4. Use it

Open `https://<you>.github.io/<repo>/` and go to **Settings**. Paste the server URL and the key, then click **Test connection**. Now type a site or a search into the box.

The settings are stored in that browser's localStorage. Use a Chromium-based browser for the best results. Service workers don't run in some private windows.

## Notes
- If the gate loads an old version after a redeploy, hard-refresh it, or unregister the service worker in DevTools → Application.
- Some heavy sites (Google login, some video players) may misbehave under any rewriting proxy.
- Ultraviolet's successor is Scramjet. Swapping it in later only changes `site/`. The server stays the same.

## Troubleshooting

**"websocket did not open" / "Error processing your request"**: the gate couldn't reach your home server at that moment. The gate retries on its own up to 3 times. If it keeps happening, look at the server's log:

```bash
journalctl -u proxystar -n 50 --no-pager      # look for "refused", "uncaught", or restarts
tailscale funnel status                       # Funnel should say "on"
curl http://127.0.0.1:8080                    # should say "ProxyStar is standing."
```

- `refused …: origin … is not …`: fix `ALLOWED_ORIGIN` in `/etc/proxystar/proxystar.env`.
- `refused …: bad key`: re-copy the key into the gate's Settings.
- Lots of `Started ProxyStar` lines: the server is restarting. Send the lines just above one.
- Nothing in the log at the time of the error: the request never reached your box. That usually means a Funnel or network blip, or your home box went to sleep.
