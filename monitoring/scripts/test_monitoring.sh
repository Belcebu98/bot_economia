#!/usr/bin/env bash
set -e
cd /home/botwhatsapp

HOST=$(hostname)
NOW=$(date -Is)

STATUS=$(pm2 jlist | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{const j=JSON.parse(d);const p=j.find(x=>x.name==='bot-wa');console.log(p?.pm2_env?.status||'missing');});")
MEM=$(pm2 jlist | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{const j=JSON.parse(d);const p=j.find(x=>x.name==='bot-wa');const m=(p?.monit?.memory||0)/1024/1024;console.log(m.toFixed(2));});")

DB=$(node -e "const Database=require('better-sqlite3');const db=new Database('src/database/database.db');const total=db.prepare(\"SELECT COUNT(*) c FROM users_v2 WHERE lid IS NOT NULL AND lid<>''\").get().c;const unresolved=db.prepare(\"SELECT COUNT(*) c FROM users_v2 WHERE lid IS NOT NULL AND lid<>'' AND (jid IS NULL OR jid='')\").get().c;console.log(JSON.stringify({unresolved,totalLid:total,ratio:((unresolved*100)/(total||1)).toFixed(2)+'%'}));")

/home/botwhatsapp/backup_db.sh
LAST_BKP=$(ls -1t /home/botwhatsapp/backups/database-*.db.gz 2>/dev/null | head -n1)
CRON_LINES=$(crontab -l | wc -l)

MSG="🧪 <b>TEST MONITORING OK</b>%0A<b>Host:</b> $HOST%0A<b>Hora:</b> $NOW%0A<b>PM2:</b> $STATUS%0A<b>Mem:</b> ${MEM} MB%0A<b>DB:</b> $DB%0A<b>Backup:</b> $LAST_BKP%0A<b>Cron jobs:</b> $CRON_LINES"
/home/botwhatsapp/monitoring/scripts/tg_send.sh "$MSG"

echo "Test completo enviado por Telegram."
