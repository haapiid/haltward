#!/usr/bin/env bash
# Installs or updates Haltward on Ubuntu 22.04+, Debian 12+, or AlmaLinux/Rocky/CentOS 8+. Run as root from the unpacked folder:
#   sudo bash deploy/setup.sh haltward.example      with a domain (HTTPS is set up for you)
#   sudo bash deploy/setup.sh                       without one (plain http on the server's IP, for a first look)
# Safe to run again: the password, the contract address and the recordings stay in /var/lib/haltward.
set -euo pipefail
DOMAIN="${1:-}"; HTTPS=yes; APP=/opt/haltward; DATA=/var/lib/haltward; PORT=8095
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
say() { printf '\n== %s\n' "$*"; }
die() { printf 'Stopped: %s\n' "$*" >&2; exit 1; }
[ "$(id -u)" = 0 ] || die 'run this with sudo.'
if command -v apt-get >/dev/null; then OS=apt; elif command -v dnf >/dev/null; then OS=dnf; else die 'this script needs apt or dnf.'; fi
command -v systemctl >/dev/null || die 'systemd is missing.'
[ -f "$SRC/server/server.mjs" ] || die 'run it from the unpacked haltward folder.'
[ "$SRC" != "$APP" ] || die "unpack the archive somewhere else, not in $APP."
# An update without a domain keeps the one from last time, so HTTPS is never switched off by accident.
if [ -z "$DOMAIN" ] && [ -f "$DATA/domain" ]; then DOMAIN="$(cat "$DATA/domain")"; echo "Using the saved domain: $DOMAIN"; fi
if [ -n "$DOMAIN" ]; then [[ "$DOMAIN" =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$ ]] || die "'$DOMAIN' is not a domain. Leave out https:// and any slash."; fi

say 'Packages'
if command -v curl >/dev/null && command -v tar >/dev/null && command -v xz >/dev/null; then echo 'Nothing to install.' # leaves a shared server's packages as they are
elif [ "$OS" = apt ]; then export DEBIAN_FRONTEND=noninteractive; apt-get update -q; apt-get install -y -q ca-certificates curl xz-utils
else dnf install -y -q ca-certificates curl tar xz; fi

say 'Node.js'
NODE="$(readlink -f "$(command -v node || true)" || true)"
if [ -n "$NODE" ] && [[ "$NODE" == /usr/* || "$NODE" == /opt/* ]] && [ "$("$NODE" -p 'process.versions.node.split(".")[0]')" -ge 20 ]; then echo "Using $NODE"
else
  # An own copy, so other programs on this server keep their Node.
  case "$(uname -m)" in x86_64) ARCH=x64;; aarch64) ARCH=arm64;; *) die "no Node.js build for $(uname -m).";; esac
  TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT; BASE=https://nodejs.org/dist/latest-v22.x
  curl -fsSL "$BASE/SHASUMS256.txt" -o "$TMP/SHASUMS256.txt"
  FILE="$(grep -o "node-v[0-9.]*-linux-$ARCH.tar.xz" "$TMP/SHASUMS256.txt" | head -n 1)"
  curl -fsSL "$BASE/$FILE" -o "$TMP/$FILE"
  (cd "$TMP" && grep " $FILE\$" SHASUMS256.txt | sha256sum -c -) || die 'the Node.js download is damaged.'
  rm -rf /opt/haltward-node; mkdir -p /opt/haltward-node; tar -xJf "$TMP/$FILE" -C /opt/haltward-node --strip-components=1
  if command -v restorecon >/dev/null; then restorecon -R /opt/haltward-node; fi # SELinux label, or systemd may not run it
  NODE=/opt/haltward-node/bin/node
fi
"$NODE" -v

say 'Files'
id haltward >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin haltward
install -d -o haltward -g haltward -m 750 "$DATA" "$DATA/studio" "$DATA/recorder"
rm -rf "$APP.new"; mkdir -p "$APP.new"
cp -r "$SRC"/{bin,core,server,site,recorder,backtest,package.json,LICENSE} "$APP.new/"
cp "$SRC/deploy/nginx.conf" "$APP.new/"; rm -rf "$APP.new/recorder/data"; ln -s "$DATA/recorder" "$APP.new/recorder/data"
chown -R root:root "$APP.new"; chmod -R u=rwX,go=rX "$APP.new"
systemctl stop haltward haltward-recorder 2>/dev/null || true
rm -rf "$APP.old"; [ ! -d "$APP" ] || mv "$APP" "$APP.old"; mv "$APP.new" "$APP"

say 'Studio password'
if [ -f "$DATA/studio/password.json" ]; then echo 'Kept the existing one.'
else
  until [ -f "$DATA/studio/password.json" ]; do
    read -rsp 'Choose the /studio password (at least 10 characters, not shown): ' PW </dev/tty; echo
    printf '%s\n' "$PW" | STUDIO_DATA="$DATA/studio" "$NODE" "$APP/server/password.mjs" || true
  done; unset PW
fi
chown -R haltward:haltward "$DATA"; chmod 600 "$DATA/studio/password.json"

[ -z "$DOMAIN" ] || echo "$DOMAIN" > "$DATA/domain"

say 'Services'
unit() { cat > "/etc/systemd/system/$1.service" <<UNIT
[Unit]
Description=$2
After=network-online.target
Wants=network-online.target
[Service]
User=haltward
WorkingDirectory=$APP
ExecStart=$NODE $3
Environment=PORT=$PORT HOST=127.0.0.1 TRUST_PROXY=1 STUDIO_DATA=$DATA/studio
Restart=always
RestartSec=5
MemoryHigh=180M
MemoryMax=240M
OOMScoreAdjust=500
CPUQuota=80%
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
ReadWritePaths=$DATA
[Install]
WantedBy=multi-user.target
UNIT
}
unit haltward 'Haltward website' server/server.mjs
unit haltward-recorder 'Haltward minute recorder' recorder/record.mjs
systemctl daemon-reload; systemctl enable -q haltward haltward-recorder; systemctl restart haltward haltward-recorder
OK=; for _ in $(seq 20); do sleep 1; curl -fsS -o /dev/null "http://127.0.0.1:$PORT/" 2>/dev/null && { OK=1; break; }; done
[ -n "$OK" ] || { journalctl -u haltward -n 20 --no-pager; die 'the website did not start. The log is above.'; }
echo "Haltward answers on 127.0.0.1:$PORT"

say 'Web server'
OTHER="$(ss -ltnpH '( sport = :80 or sport = :443 )' | grep -v caddy || true)"
if [ -n "$OTHER" ]; then
  echo 'A web server already runs here. Its other sites are left alone:'; echo "$OTHER"
  HTTPS=; CONF=/etc/nginx/conf.d/haltward.conf
  # Read once into a variable: "nginx -T | grep -q" fails under pipefail when grep stops reading early.
  LIVE="$(nginx -T 2>/dev/null || true)"
  if [ -f "$CONF" ]; then echo "Kept $CONF"; HTTPS="$(grep -q ssl_certificate "$CONF" && echo yes || true)"
  elif grep -q ssl_preread <<<"$LIVE"; then die 'the app runs, but port 443 here belongs to an nginx SNI router. Use deploy/nginx-sni.conf, and never certbot --nginx.'
  elif [ -n "$DOMAIN" ] && command -v nginx >/dev/null && [ -d /etc/nginx/conf.d ] && nginx -t 2>/dev/null; then
    NAMES="$(grep -oE 'server_name[^;]+' <<<"$LIVE" || true)"; if grep -qwF "$DOMAIN" <<<"$NAMES"; then die "nginx already has a site for $DOMAIN. Choose another domain or remove that one first."; fi
    grep -v '^#' "$APP/nginx.conf" | sed "s/haltward\.example/$DOMAIN/" > "$CONF"
    if ! WHY="$(nginx -t 2>&1)"; then rm -f "$CONF"; echo "$WHY"; die 'nginx refused the new site. It was removed again.'; fi
    LIVE="$(nginx -T 2>/dev/null || true)"; if ! grep -qwF "$DOMAIN" <<<"$LIVE"; then rm -f "$CONF"; die 'this nginx does not read /etc/nginx/conf.d. Add deploy/nginx.conf by hand.'; fi
    if command -v getenforce >/dev/null && [ "$(getenforce)" != Disabled ]; then setsebool -P httpd_can_network_connect 1; fi # lets nginx reach the app
    systemctl reload nginx; echo "Added $CONF"
  else die 'the app runs, but no site was added. Give a domain, or use deploy/nginx.conf by hand.'; fi
elif [ "$OS" = dnf ]; then
  die 'the app runs, but there is no web server. Run: dnf install -y nginx && systemctl enable --now nginx   and then this script again.'
else
  apt-get install -y -q caddy; mkdir -p /etc/caddy/sites
  printf '%s {\n\tencode gzip zstd\n\treverse_proxy 127.0.0.1:%s\n}\n' "${DOMAIN:-:80}" "$PORT" > /etc/caddy/sites/haltward.caddy
  [ ! -f /etc/caddy/Caddyfile ] || cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.before-haltward
  LINE='import /etc/caddy/sites/*.caddy'
  if ! grep -qxF "$LINE" /etc/caddy/Caddyfile 2>/dev/null; then
    # The file that ships with the package only holds a sample page on :80. Anything else is kept.
    if grep -q '/usr/share/caddy' /etc/caddy/Caddyfile 2>/dev/null; then echo "$LINE" > /etc/caddy/Caddyfile; else printf '\n%s\n' "$LINE" >> /etc/caddy/Caddyfile; fi
  fi
  if ! WHY="$(caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile 2>&1)"; then
    [ ! -f /etc/caddy/Caddyfile.before-haltward ] || cp /etc/caddy/Caddyfile.before-haltward /etc/caddy/Caddyfile
    echo "$WHY" | tail -n 3; die 'Caddy refused the new site. The Caddyfile was put back.'
  fi
  systemctl enable -q caddy; systemctl restart caddy
  if command -v ufw >/dev/null && ufw status | grep -q '^Status: active'; then ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; fi
fi

say 'Data sources, as seen from this server'
runuser -u haltward -- "$NODE" "$APP/bin/haltward.js" status || true
say 'Done'
if [ -n "$DOMAIN" ] && [ -z "$HTTPS" ]; then echo "Open http://$DOMAIN. Now turn on HTTPS, before you sign in to /studio:  certbot --nginx -d $DOMAIN"
elif [ -n "$DOMAIN" ]; then echo "Open https://$DOMAIN and https://$DOMAIN/studio (the certificate can take a minute)."
else echo 'Open http://<server IP>. Do not sign in to /studio yet: without a domain there is no HTTPS and the password travels unprotected.'; fi
