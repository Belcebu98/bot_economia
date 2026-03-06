#!/usr/bin/env bash
set -e
cd /home/botwhatsapp
source /home/botwhatsapp/monitoring/config/monitor.env

STATE_FILE="/home/botwhatsapp/monitoring/state/dashboard_state.env"
mkdir -p /home/botwhatsapp/logs

pm2_json=$(pm2 jlist)
status=$(echo "$pm2_json" | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{const j=JSON.parse(d);const p=j.find(x=>x.name==='bot-wa');process.stdout.write(p?.pm2_env?.status||'missing');});")
mem_mb=$(echo "$pm2_json" | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{const j=JSON.parse(d);const p=j.find(x=>x.name==='bot-wa');const m=(p?.monit?.memory||0)/1024/1024;process.stdout.write(m.toFixed(1));});")
uptime_s=$(echo "$pm2_json" | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{const j=JSON.parse(d);const p=j.find(x=>x.name==='bot-wa');const u=Math.floor((p?.pm2_env?.pm_uptime?Date.now()-p.pm2_env.pm_uptime:0)/1000);process.stdout.write(String(u));});")

# uptime bonito
d=$((uptime_s/86400)); h=$(( (uptime_s%86400)/3600 )); m=$(( (uptime_s%3600)/60 )); s=$((uptime_s%60))
uptime="${d}d ${h}h ${m}m ${s}s"

# Query mejorada: contar USUARIOS ÚNICOS por JID, no filas totales
db_json=$(node -e "const Database=require('better-sqlite3');const db=new Database('src/database/database.db');const users=db.prepare(\"SELECT COUNT(DISTINCT jid) c FROM users_v2 WHERE jid IS NOT NULL AND jid LIKE '%@s.whatsapp.net'\").get().c;const groups=db.prepare('SELECT COUNT(*) c FROM groups_v2').get().c;const totalRows=db.prepare('SELECT COUNT(*) c FROM users_v2').get().c;console.log(JSON.stringify({users,groups,totalRows}));")
users=$(echo "$db_json" | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>process.stdout.write(String(JSON.parse(d).users)));")
groups=$(echo "$db_json" | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>process.stdout.write(String(JSON.parse(d).groups)));")
totalRows=$(echo "$db_json" | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>process.stdout.write(String(JSON.parse(d).totalRows)));")

last_backup=$(ls -1t /home/botwhatsapp/src/database/backups/database*.db 2>/dev/null | head -n1)
[ -z "$last_backup" ] && last_backup="(sin backup aún)" || last_backup=$(basename "$last_backup")

icon="🟢"
[ "$status" != "online" ] && icon="🔴"

msg="📊 <b>BOT DASHBOARD LIVE</b>%0A${icon} <b>Estado:</b> ${status}%0A🧠 <b>RAM:</b> ${mem_mb} MB%0A⏱️ <b>Uptime:</b> ${uptime}%0A👥 <b>Usuarios Únicos:</b> ${users}%0A👨‍👩‍👧‍👦 <b>Grupos:</b> ${groups}%0A📦 <b>Total Filas BD:</b> ${totalRows}%0A💾 <b>Último Backup:</b> ${last_backup}%0A🕒 <b>Actualizado:</b> $(date -Is)%0A"

if [ -f "$STATE_FILE" ]; then
  source "$STATE_FILE" || true
fi

if [ -n "${MSG_ID:-}" ]; then
  ok=$(curl -s --max-time 12 -X POST "https://api.telegram.org/bot${TG_TOKEN}/editMessageText" \
    -d chat_id="${TG_CHAT_ID}" \
    -d message_id="${MSG_ID}" \
    -d parse_mode="HTML" \
    -d text="$msg" | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{try{const j=JSON.parse(d);process.stdout.write(j.ok?'1':'0')}catch{process.stdout.write('0')}})")
  if [ "$ok" = "1" ]; then
    exit 0
  fi
fi

resp=$(curl -s --max-time 12 -X POST "https://api.telegram.org/bot${TG_TOKEN}/sendMessage" \
  -d chat_id="${TG_CHAT_ID}" \
  -d parse_mode="HTML" \
  -d text="$msg")

new_id=$(echo "$resp" | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{try{const j=JSON.parse(d);process.stdout.write(String(j.result?.message_id||''))}catch{process.stdout.write('')}})")
if [ -n "$new_id" ]; then
  echo "MSG_ID=$new_id" > "$STATE_FILE"
fi
