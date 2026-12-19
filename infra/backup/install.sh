#!/usr/bin/env bash
# Installs the nightly backup on the VPS (run as root from the repo root:
#   bash infra/backup/install.sh). Safe to re-run after editing backup.sh.
set -euo pipefail
cd "$(dirname "$0")"

install -d -m 700 /opt/look-immo-backup
install -m 700 backup.sh /opt/look-immo-backup/backup.sh
sed -i 's/\r$//' /opt/look-immo-backup/backup.sh

command -v rclone >/dev/null || DEBIAN_FRONTEND=noninteractive apt-get install -y -qq rclone

cat > /etc/systemd/system/look-immo-backup.service <<'EOF'
[Unit]
Description=LOOK IMMO database + photos backup
After=docker.service
Requires=docker.service

[Service]
Type=oneshot
ExecStart=/opt/look-immo-backup/backup.sh
Nice=10
IOSchedulingClass=idle
EOF

# 03:30 — after the 03:00 token-cleanup job, quietest traffic. Persistent
# runs a missed backup at next boot if the server was down at 03:30.
cat > /etc/systemd/system/look-immo-backup.timer <<'EOF'
[Unit]
Description=Nightly LOOK IMMO backup

[Timer]
OnCalendar=*-*-* 03:30:00
Persistent=true
RandomizedDelaySec=5m

[Install]
WantedBy=timers.target
EOF

systemctl daemon-reload
systemctl enable --now look-immo-backup.timer
systemctl list-timers look-immo-backup.timer --no-pager
