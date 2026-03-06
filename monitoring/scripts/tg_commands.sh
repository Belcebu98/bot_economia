#!/usr/bin/env bash
set -e
cd /home/botwhatsapp
node monitoring/scripts/tg_commands.js >> monitoring/logs/tg_commands.log 2>&1 || true
