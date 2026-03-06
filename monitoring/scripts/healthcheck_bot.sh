#!/usr/bin/env bash
set -e
cd /home/botwhatsapp

STATUS=$(pm2 jlist | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{const j=JSON.parse(d);const p=j.find(x=>x.name==='bot-wa');process.stdout.write(p?.pm2_env?.status||'missing');});")
MEM=$(pm2 jlist | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{const j=JSON.parse(d);const p=j.find(x=>x.name==='bot-wa');process.stdout.write(String(p?.monit?.memory||0));});")
HOST=$(hostname)
NOW=$(date -Is)

if [ "$STATUS" != "online" ]; then
  echo "$NOW bot-wa status=$STATUS -> restarting" >> /home/botwhatsapp/monitoring/logs/healthcheck.log
  /home/botwhatsapp/monitoring/scripts/tg_send.sh "🚨 <b>BOT CAÍDO</b>%0A<b>Host:</b> $HOST%0A<b>Status:</b> $STATUS%0A<b>Hora:</b> $NOW%0A🔁 Reiniciando..."
  pm2 restart bot-wa --update-env >> /home/botwhatsapp/monitoring/logs/healthcheck.log 2>&1
  /home/botwhatsapp/monitoring/scripts/tg_send.sh "✅ <b>REINICIO EJECUTADO</b>%0A<b>Host:</b> $HOST%0A<b>Hora:</b> $NOW"
else
  echo "$NOW bot-wa status=online mem=$MEM" >> /home/botwhatsapp/monitoring/logs/healthcheck.log
fi
