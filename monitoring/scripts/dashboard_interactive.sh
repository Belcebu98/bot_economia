#!/usr/bin/env bash
set -e
cd /home/botwhatsapp
node monitoring/scripts/dashboard_interactive.js >> monitoring/logs/dashboard_interactive.log 2>&1 || true
