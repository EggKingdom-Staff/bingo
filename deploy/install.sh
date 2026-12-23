#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
[[ $EUID -eq 0 ]] || { echo "Run: sudo bash deploy/install.sh"; exit 1; }
node_bin=$(command -v node)
[[ "$(node -p 'Number(process.versions.node.split(".")[0])>=22')" == true ]] || { echo "Node.js 22+ required"; exit 1; }
# Avoid depending on per-user NVM paths.
case "$node_bin" in /usr/bin/node|/usr/local/bin/node|/bin/node) ;; *) echo "Install Node.js system-wide first."; exit 1;; esac
id bingo >/dev/null 2>&1 || useradd --system --home /var/lib/egk-bingo --shell /usr/sbin/nologin bingo
install -d -m 755 /opt/egk-bingo/public
install -m 644 server.mjs package.json /opt/egk-bingo/
install -m 644 public/* /opt/egk-bingo/public/
install -d -m 700 -o bingo -g bingo /var/lib/egk-bingo
if [[ ! -f /etc/egk-bingo.env ]]; then
  umask 077
  printf 'ADMIN_KEY=%s\nPORT=8788\nHOST=127.0.0.1\nDATA_DIR=/var/lib/egk-bingo\nSECURE_COOKIE=1\n' "$(openssl rand -hex 24)" >/etc/egk-bingo.env
fi
cat >/etc/systemd/system/egk-bingo.service <<UNIT
[Unit]
Description=EGK Bingo
After=network.target
[Service]
Type=simple
User=bingo
Group=bingo
WorkingDirectory=/opt/egk-bingo
EnvironmentFile=/etc/egk-bingo.env
ExecStart=$node_bin /opt/egk-bingo/server.mjs
Restart=on-failure
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/var/lib/egk-bingo
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable egk-bingo.service
systemctl restart egk-bingo.service
echo "Installed. Check: sudo systemctl status egk-bingo"
echo "Admin key: sudo grep '^ADMIN_KEY=' /etc/egk-bingo.env"
