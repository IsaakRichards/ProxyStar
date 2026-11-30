#!/usr/bin/env bash
# Installs (or upgrades) ProxyStar into /opt/proxystar and runs it as a service.
# Usage: sudo ./install.sh
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "Run me with sudo: sudo ./install.sh" >&2
  exit 1
fi

HERE="$(cd "$(dirname "$0")" && pwd)"
DEST=/opt/proxystar

install -d -m 755 "$DEST"
install -m 755 "$HERE/proxystar-server" "$DEST/proxystar-server"

if [ ! -f "$DEST/.env" ]; then
  KEY="$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')"
  sed "s/^PROXYSTAR_KEY=.*/PROXYSTAR_KEY=$KEY/" "$HERE/.env.example" > "$DEST/.env"
  chmod 600 "$DEST/.env"
  echo "Created $DEST/.env with a fresh key:"
  echo "    $KEY"
  echo "Edit ALLOWED_ORIGIN in $DEST/.env to your GitHub Pages origin."
else
  echo "Keeping existing $DEST/.env"
fi

install -m 644 "$HERE/proxystar.service" /etc/systemd/system/proxystar.service
systemctl daemon-reload
systemctl enable proxystar >/dev/null
systemctl restart proxystar
sleep 1
systemctl --no-pager --lines=5 status proxystar || true
echo
echo "ProxyStar is running on 127.0.0.1:8080. Point your tunnel at it."
