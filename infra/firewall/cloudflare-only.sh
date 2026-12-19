#!/usr/bin/env bash
# Allow web traffic (80/443) only from Cloudflare; keep SSH open.
#
# Why: the site is served through Cloudflare, but the origin answered anyone
# who knew its IP, so requests could skip Cloudflare's DDoS protection, WAF
# and caching entirely. With this, a direct hit on the IP gets no answer.
#
# Run on the VPS as root. Safe to re-run: it removes its own previous 80/443
# rules and re-adds them from Cloudflare's current published ranges, so run
# it again whenever Cloudflare announces new ranges (the same list feeds
# set_real_ip_from in nginx.docker.conf — update both together).
#
# Lock-out guard: unless KEEP=1 is set, the firewall disables itself after
# 5 minutes. Check the site and a fresh SSH login, then make it permanent:
#   systemctl stop cf-firewall-rollback.timer
set -euo pipefail

CF_V4=$(curl -fsS https://www.cloudflare.com/ips-v4)
CF_V6=$(curl -fsS https://www.cloudflare.com/ips-v6)
# Refuse to continue on an empty/odd response rather than lock web traffic out.
[ "$(echo "$CF_V4" | grep -cE '^[0-9.]+/[0-9]+$')" -ge 10 ] || { echo "Bad Cloudflare v4 list"; exit 1; }
[ "$(echo "$CF_V6" | grep -cE '^[0-9a-f:]+/[0-9]+$')" -ge 5 ] || { echo "Bad Cloudflare v6 list"; exit 1; }

ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp comment 'ssh'

# Remove any "open to everyone" web rules (an old 'Nginx Full' rule was
# stored on this server) — ufw applies the first match, so they'd override
# the Cloudflare-only rules below.
for rule in "Nginx Full" "Nginx HTTP" "Nginx HTTPS" 80/tcp 443/tcp 80 443; do
  ufw --force delete allow "$rule" >/dev/null 2>&1 || true
done

# Drop rules from a previous run (numbered deletes, highest first).
{ ufw status numbered | grep "cloudflare" || true; } | grep -oE '^\[ *[0-9]+\]' | tr -d '[] ' | sort -rn |
  while read -r n; do ufw --force delete "$n" >/dev/null; done || true

for net in $CF_V4 $CF_V6; do
  ufw allow proto tcp from "$net" to any port 80,443 comment 'cloudflare' >/dev/null
done

if [ "${KEEP:-0}" != "1" ]; then
  systemctl stop cf-firewall-rollback.timer 2>/dev/null || true
  systemd-run --unit=cf-firewall-rollback --on-active=5min /usr/sbin/ufw --force disable
  echo "Rollback armed: ufw disables itself in 5 min unless you run: systemctl stop cf-firewall-rollback.timer"
fi

ufw --force enable
ufw status | head -5
echo "Cloudflare rules: $(ufw status | grep -c cloudflare)"
