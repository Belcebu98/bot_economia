#!/usr/bin/env bash
set -e
cd /home/botwhatsapp
source /home/botwhatsapp/monitoring/config/monitor.env

STATE_FILE="/home/botwhatsapp/monitoring/state/dashboard_state.env"
LOG_FILE="/home/botwhatsapp/monitoring/logs/dashboard_live.log"
mkdir -p /home/botwhatsapp/monitoring/logs /home/botwhatsapp/monitoring/state

pm2_json=$(pm2 jlist)
status=$(echo "$pm2_json" | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{const j=JSON.parse(d);const p=j.find(x=>x.name==='bot-wa');process.stdout.write(p?.pm2_env?.status||'missing');});")
mem_mb=$(echo "$pm2_json" | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{const j=JSON.parse(d);const p=j.find(x=>x.name==='bot-wa');const m=(p?.monit?.memory||0)/1024/1024;process.stdout.write(m.toFixed(1));});")
uptime_s=$(echo "$pm2_json" | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{const j=JSON.parse(d);const p=j.find(x=>x.name==='bot-wa');const u=Math.floor((p?.pm2_env?.pm_uptime?Date.now()-p.pm2_env.pm_uptime:0)/1000);process.stdout.write(String(u));});")

# uptime bonito
d=$((uptime_s/86400)); h=$(( (uptime_s%86400)/3600 )); m=$(( (uptime_s%3600)/60 )); s=$((uptime_s%60))
uptime="${d}d ${h}h ${m}m ${s}s"

db_json=$(node -e "const Database=require('better-sqlite3');const db=new Database('src/database/database.db');const total=db.prepare(\"SELECT COUNT(*) c FROM users_v2 WHERE lid IS NOT NULL AND lid<>''\").get().c;const unresolved=db.prepare(\"SELECT COUNT(*) c FROM users_v2 WHERE lid IS NOT NULL AND lid<>'' AND (jid IS NULL OR jid='')\").get().c;const users=db.prepare(\"SELECT COUNT(DISTINCT jid) c FROM users_v2 WHERE jid IS NOT NULL AND jid <> ''\").get().c;const groups=db.prepare('SELECT count(*) c FROM groups_v2').get().c;console.log(JSON.stringify({users,groups,unresolved,totalLid:total,ratio:((unresolved*100)/(total||1)).toFixed(2)}));")
users=$(echo "$db_json" | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>process.stdout.write(String(JSON.parse(d).users)));")
groups=$(echo "$db_json" | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>process.stdout.write(String(JSON.parse(d).groups)));")
unresolved=$(echo "$db_json" | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>process.stdout.write(String(JSON.parse(d).unresolved)));")
ratio=$(echo "$db_json" | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>process.stdout.write(String(JSON.parse(d).ratio)));")

last_backup=$(ls -1t /home/botwhatsapp/backups/database-*.db.gz 2>/dev/null | head -n1)
[ -z "$last_backup" ] && last_backup="(sin backup aún)"

icon="🟢"
[ "$status" != "online" ] && icon="🔴"

status_text="Online"
[ "$status" != "online" ] && status_text="Offline"

sync_icon="✅"
[ "$unresolved" -gt 0 ] && sync_icon="⚠️"

last_backup_name="$last_backup"
[ "$last_backup" != "(sin backup aún)" ] && last_backup_name="$(basename "$last_backup")"

msg="🚀 <b>BOT WA · Dashboard</b>%0A%0A${icon} <b>Estado:</b> ${status_text} (<code>${status}</code>)%0A🧠 <b>RAM:</b> <code>${mem_mb} MB</code>%0A⏱️ <b>Uptime:</b> <code>${uptime}</code>%0A%0A📈 <b>Actividad</b>%0A👥 <b>Usuarios:</b> <code>${users}</code>%0A👨‍👩‍👧‍👦 <b>Grupos:</b> <code>${groups}</code>%0A${sync_icon} <b>Sin resolver:</b> <code>${unresolved}</code> (<code>${ratio}%</code>)%0A%0A💾 <b>Backup:</b> <code>${last_backup_name}</code>%0A🕒 <b>Actualizado:</b> <code>$(date -Is)</code>%0A"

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
    echo "$(date -Is) mode=edit ok=1 msg_id=${MSG_ID}" >> "$LOG_FILE"
    exit 0
  fi
  echo "$(date -Is) mode=edit ok=0 msg_id=${MSG_ID}" >> "$LOG_FILE"
fi

resp=$(curl -s --max-time 12 -X POST "https://api.telegram.org/bot${TG_TOKEN}/sendMessage" \
  -d chat_id="${TG_CHAT_ID}" \
  -d parse_mode="HTML" \
  -d text="$msg")

new_id=$(echo "$resp" | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{try{const j=JSON.parse(d);process.stdout.write(String(j.result?.message_id||''))}catch{process.stdout.write('')}})")
if [ -n "$new_id" ]; then
  echo "MSG_ID=$new_id" > "$STATE_FILE"
  echo "$(date -Is) mode=send ok=1 msg_id=${new_id}" >> "$LOG_FILE"
else
  echo "$(date -Is) mode=send ok=0" >> "$LOG_FILE"
fi
