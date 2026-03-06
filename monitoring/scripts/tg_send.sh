#!/usr/bin/env bash
set -e
source /home/botwhatsapp/monitoring/config/monitor.env
MSG="$1"
curl -s --max-time 10 -X POST "https://api.telegram.org/bot${TG_TOKEN}/sendMessage" \
  -d chat_id="${TG_CHAT_ID}" \
  -d parse_mode="HTML" \
  -d text="$MSG" >/dev/null 2>&1 || true
