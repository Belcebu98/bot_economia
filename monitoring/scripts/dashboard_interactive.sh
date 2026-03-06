#!/usr/bin/env bash
# Este script se ejecuta cada minuto desde cron para asegurar que el daemon esté corriendo

DAEMON_SCRIPT="/home/botwhatsapp/monitoring/scripts/dashboard_daemon.js"
DAEMON_PID="/tmp/dashboard_daemon.pid"

# Verificar si el daemon ya está corriendo
if [ -f "$DAEMON_PID" ]; then
  PID=$(cat "$DAEMON_PID")
  if ps -p "$PID" > /dev/null 2>&1; then
    # Ya está corriendo
    exit 0
  fi
fi

# Iniciar el daemon
cd /home/botwhatsapp
nohup node "$DAEMON_SCRIPT" >> /home/botwhatsapp/monitoring/logs/dashboard_daemon.log 2>&1 &
echo $! > "$DAEMON_PID"
