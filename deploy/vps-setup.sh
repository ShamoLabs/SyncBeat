#!/usr/bin/env bash
# Ubuntu VPS / Oracle Cloud Always Free VM.  Usage:  sudo bash deploy/vps-setup.sh yourname.duckdns.org
set -e
DOMAIN="$1"; [ -z "$DOMAIN" ] && { echo "Usage: sudo bash deploy/vps-setup.sh yourname.duckdns.org"; exit 1; }
cd "$(dirname "$0")/.."
apt-get update && apt-get install -y docker.io caddy
docker build -t syncbeat .
docker rm -f syncbeat 2>/dev/null || true
mkdir -p /opt/syncbeat
# optional: put cookies.txt in /opt/syncbeat/ to avoid YouTube "not a bot" blocks
docker run -d --name syncbeat --restart=always -p 127.0.0.1:3000:3000 -v /opt/syncbeat:/data -e YTDLP_COOKIES=/data/cookies.txt syncbeat
printf '%s {\n  reverse_proxy 127.0.0.1:3000\n}\n' "$DOMAIN" > /etc/caddy/Caddyfile
# open web ports in the VM firewall (Oracle images block them by default)
iptables -I INPUT -p tcp --dport 80 -j ACCEPT; iptables -I INPUT -p tcp --dport 443 -j ACCEPT
(command -v netfilter-persistent >/dev/null && netfilter-persistent save) || true
systemctl restart caddy
echo "Done. Open https://$DOMAIN  (also open ports 80 and 443 in your cloud provider's security rules)"
