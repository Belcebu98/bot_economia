#!/usr/bin/env node

/**
 * Interactive Telegram Dashboard con Buttons Inline
 * Maneja:
 * - Actualizaciones automáticas cada minuto
 * - Callback queries para cambiar vistas (button clicks)
 * - Botones: Stats | Bans | Warns | Groups
 */

const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const https = require('https');

// Detectar ruta basada en entorno (VPS vs local)
const isVPS = /botwhatsapp/.test(process.cwd());
const baseDir = isVPS ? '/home/botwhatsapp' : process.cwd();
const dbPath = path.join(baseDir, 'src', 'database', 'database.db');
const configPath = path.join(baseDir, 'monitoring', 'config', 'monitor.env');
const logDir = path.join(baseDir, 'monitoring', 'logs');
const stateDir = path.join(baseDir, 'monitoring', 'state');

// Crear directorios
[logDir, stateDir].forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

const LOG_FILE = path.join(logDir, 'dashboard_interactive.log');
const STATE_FILE = path.join(stateDir, 'dashboard_state.json');

// Cargar configuración
let TG_TOKEN = '', TG_CHAT_ID = '';
if (fs.existsSync(configPath)) {
  const config = fs.readFileSync(configPath, 'utf8');
  const tokenMatch = config.match(/TG_TOKEN\s*=\s*["']?([^"'\n]+)["']?/);
  const chatMatch = config.match(/TG_CHAT_ID\s*=\s*["']?([^"'\n]+)["']?/);
  if (tokenMatch) TG_TOKEN = tokenMatch[1].trim();
  if (chatMatch) TG_CHAT_ID = chatMatch[1].trim();
}

if (!TG_TOKEN || !TG_CHAT_ID) {
  fs.appendFileSync(LOG_FILE, `${new Date().toISOString()} ERROR: TG_TOKEN or TG_CHAT_ID not configured\n`);
  process.exit(1);
}

// Utilidades
function log(msg) {
  const ts = new Date().toISOString();
  fs.appendFileSync(LOG_FILE, `${ts} ${msg}\n`);
}

function getState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    }
  } catch (e) {
    log(`WARNING: Failed to parse state: ${e.message}`);
  }
  return { msg_id: null, current_view: 'stats', offset: 0 };
}

function setState(state) {
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

// Sanitizar texto para Telegram (eliminar caracteres problemáticos)
function sanitizeText(text) {
  if (!text) return '';
  return text
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, '')
    .replace(/[\uD800-\uDFFF]/g, '')
    .replace(/\uFFFD/g, '')
    .trim();
}

// Conectar a BD
let db;
try {
  db = new Database(dbPath, { readonly: true });
} catch (err) {
  log(`FATAL: Cannot open database: ${err.message}`);
  process.exit(1);
}

// ===== Funciones de contenido =====

function getStatsContent() {
  try {
    const users = db.prepare('SELECT COUNT(DISTINCT jid) as count FROM users_v2').get() || {};
    const groups = db.prepare('SELECT COUNT(DISTINCT id) as count FROM groups_v2').get() || {};
    const bans = db.prepare('SELECT COUNT(DISTINCT jid) as count FROM users_v2 WHERE ban = 1').get() || {};
    const warns = db.prepare('SELECT COUNT(DISTINCT jid) as count FROM users_v2 WHERE warn > 0').get() || {};
    
    // Contar usuarios muteados parseando el JSON de mutedUsers en groups_v2
    let mutedCount = 0;
    try {
      const mutedGroups = db.prepare('SELECT mutedUsers FROM groups_v2 WHERE mutedUsers IS NOT NULL').all() || [];
      const mutedSet = new Set();
      mutedGroups.forEach(row => {
        try {
          const arr = JSON.parse(row.mutedUsers || '[]');
          if (Array.isArray(arr)) {
            arr.forEach(jid => mutedSet.add(jid));
          }
        } catch (e) {
          // ignore parse errors
        }
      });
      mutedCount = mutedSet.size;
    } catch (e) {
      // fallback
      mutedCount = 0;
    }

    let cpu = 0, mem = 0, status = '❓';
    try {
      const { execSync } = require('child_process');
      const pm2_out = execSync('pm2 jlist 2>/dev/null || echo "[]"', { encoding: 'utf8', timeout: 3000 });
      const pm2_data = JSON.parse(pm2_out);
      const bot = pm2_data.find(p => p.name === 'bot-wa');
      if (bot) {
        cpu = bot.monit?.cpu || 0;
        mem = Math.round((bot.monit?.memory || 0) / 1048576);
        status = bot.pm2_env?.status === 'online' ? '🟢' : '🔴';
      }
    } catch (e) {
      // PM2 no disponible, ok
      status = '❓';
    }

    const now = new Date();
    const timeStr = now.toLocaleTimeString('es-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', second: '2-digit' });

    return `<b>📊 ESTADÍSTICAS DEL BOT</b>

👥 Usuarios: <b>${users.count || 0}</b>
📁 Grupos: <b>${groups.count || 0}</b>
🚫 Baneados: <b>${bans.count || 0}</b>
⚠️ Con warns: <b>${warns.count || 0}</b>
🔇 Muteados: <b>${mutedCount}</b>

⚙️ <b>Sistema:</b> ${status}
  CPU: <b>${cpu}%</b>
  RAM: <b>${mem}MB</b>

🕐 Actualizado: <b>${timeStr}</b>`;
  } catch (err) {
    log(`ERROR getStatsContent: ${err.message}`);
    return '<b>❌ Error cargando estadísticas</b>';
  }
}

function getBansContent() {
  try {
    const bans = db.prepare(`
      SELECT jid, name FROM users_v2 WHERE ban = 1
      ORDER BY jid DESC LIMIT 10
    `).all() || [];

    if (bans.length === 0) {
      return '<b>🚫 BANEADOS</b>\n\n✅ No hay usuarios baneados';
    }

    let content = '<b>🚫 BANEADOS (últimos 10)</b>\n\n';
    bans.forEach((u, i) => {
      const rawName = u.name ? u.name.substring(0, 30) : '(sin nombre)';
      const name = sanitizeText(rawName);
      content += `${i + 1}. <code>${u.jid}</code>\n   ${name || '(sin nombre)'}\n`;
    });
    content += `\n📊 Total: <b>${bans.length}</b>`;
    return content;
  } catch (err) {
    log(`ERROR getBansContent: ${err.message}`);
    return '<b>❌ Error cargando baneados</b>';
  }
}

function getWarnsContent() {
  try {
    const warns = db.prepare(`
      SELECT jid, name, warn FROM users_v2 WHERE warn > 0
      ORDER BY warn DESC LIMIT 10
    `).all() || [];

    if (warns.length === 0) {
      return '<b>⚠️ ADVERTENCIAS</b>\n\n✅ Nadie tiene advertencias';
    }

    let content = '<b>⚠️ TOP ADVERTENCIAS (top 10)</b>\n\n';
    warns.forEach((u, i) => {
      const rawName = u.name ? u.name.substring(0, 25) : '(sin nombre)';
      const name = sanitizeText(rawName);
      content += `${i + 1}. <b>${u.warn}x</b> ⚠️  ${name || '(sin nombre)'}\n`;
    });
    content += `\n📊 Total con warns: <b>${warns.length}</b>`;
    return content;
  } catch (err) {
    log(`ERROR getWarnsContent: ${err.message}`);
    return '<b>❌ Error cargando advertencias</b>';
  }
}

function getGroupsContent() {
  try {
    const groups = db.prepare(`
      SELECT id, name FROM groups_v2 ORDER BY name ASC LIMIT 15
    `).all() || [];

    if (groups.length === 0) {
      return '<b>📁 GRUPOS</b>\n\n❌ Sin grupos registrados';
    }

    let content = '<b>📁 GRUPOS</b>\n\n';
    groups.forEach((g, i) => {
      const rawName = g.name ? g.name.substring(0, 40) : '(sin nombre)';
      const subj = sanitizeText(rawName);
      content += `${i + 1}. <b>${subj || '(sin nombre)'}</b>\n`;
    });
    content += `\n📊 Total: <b>${groups.length}</b>`;
    return content;
  } catch (err) {
    log(`ERROR getGroupsContent: ${err.message}`);
    return '<b>❌ Error cargando grupos</b>';
  }
}

function getDashboardContent(view = 'stats') {
  switch (view) {
    case 'stats':
      return getStatsContent();
    case 'bans':
      return getBansContent();
    case 'warns':
      return getWarnsContent();
    case 'groups':
      return getGroupsContent();
    default:
      return getStatsContent();
  }
}

function getKeyboard(currentView = 'stats') {
  // Retorna el markup para los botones inline
  return {
    inline_keyboard: [
      [
        { text: currentView === 'stats' ? '✓ 📊 Stats' : '📊 Stats', callback_data: 'dash:stats' },
        { text: currentView === 'bans' ? '✓ 🚫 Bans' : '🚫 Bans', callback_data: 'dash:bans' },
        { text: currentView === 'warns' ? '✓ ⚠️ Warns' : '⚠️ Warns', callback_data: 'dash:warns' }
      ],
      [
        { text: currentView === 'groups' ? '✓ 📁 Groups' : '📁 Groups', callback_data: 'dash:groups' }
      ]
    ]
  };
}

// ===== Telegram API =====

function telegramRequest(method, data) {
  return new Promise((resolve, reject) => {
    const url = `https://api.telegram.org/bot${TG_TOKEN}/${method}`;
    const postData = JSON.stringify(data);

    const opts = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
      },
      timeout: 10000
    };

    const req = https.request(url, opts, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          const result = JSON.parse(body);
          resolve(result);
        } catch (e) {
          reject(new Error(`Invalid JSON from Telegram: ${body.substring(0, 100)}`));
        }
      });
    });

    req.on('error', reject);
    req.on('timeout', () => {
      req.abort();
      reject(new Error('Request timeout'));
    });

    req.write(postData);
    req.end();
  });
}

// ===== Procesar button clicks (callback queries) =====

async function handleCallbackQuery(callbackQuery) {
  const { id: cbId, data, message } = callbackQuery;
  if (!message) return;

  const msgId = message.message_id;

  // Parse callback_data: "dash:stats", "dash:bans", etc.
  if (!data.startsWith('dash:')) {
    return;
  }

  const view = data.split(':')[1] || 'stats';
  const content = getDashboardContent(view);
  const keyboard = getKeyboard(view);

  try {
    const result = await telegramRequest('editMessageText', {
      chat_id: TG_CHAT_ID,
      message_id: msgId,
      text: content,
      parse_mode: 'HTML',
      reply_markup: keyboard
    });

    if (result.ok) {
      // Responder callback (notification)
      await telegramRequest('answerCallbackQuery', {
        callback_query_id: cbId,
        text: `📊 ${view.toUpperCase()} actualizado`,
        show_alert: false
      });

      // Guardar estado
      const state = getState();
      state.current_view = view;
      state.msg_id = msgId;
      setState(state);

      log(`OK callback_click view=${view} cbId=${cbId}`);
    } else {
      log(`ERROR: editMessageText failed for ${view}`);
      await telegramRequest('answerCallbackQuery', {
        callback_query_id: cbId,
        text: '❌ Error actualizando',
        show_alert: true
      });
    }
  } catch (err) {
    log(`ERROR handleCallbackQuery: ${err.message}`);
    try {
      await telegramRequest('answerCallbackQuery', {
        callback_query_id: cbId,
        text: `❌ ${err.message.substring(0, 50)}`,
        show_alert: true
      });
    } catch (e) {
      // ignore
    }
  }
}

// ===== Procesar updates (polls for button clicks) =====

async function processUpdates(offset) {
  try {
    const result = await telegramRequest('getUpdates', {
      offset: offset + 1,
      allowed_updates: ['callback_query'],
      timeout: 5
    });

    if (!result.ok) {
      log(`WARNING: getUpdates returned ok=false`);
      return offset;
    }

    if (!Array.isArray(result.result)) {
      log(`WARNING: result is not array`);
      return offset;
    }

    let maxUpdateId = offset;
    for (const update of result.result) {
      maxUpdateId = Math.max(maxUpdateId, update.update_id);

      // Procesar callback queries (button clicks)
      if (update.callback_query) {
        await handleCallbackQuery(update.callback_query);
      }
    }

    return maxUpdateId;
  } catch (err) {
    log(`ERROR processUpdates: ${err.message}`);
    return offset;
  }
}

// ===== Actualizar dashboard automáticamente =====

async function updateDashboard() {
  const state = getState();
  const view = state.current_view || 'stats';
  const content = getDashboardContent(view);
  const keyboard = getKeyboard(view);

  try {
    // Intentar editar mensaje existente
    if (state.msg_id) {
      const result = await telegramRequest('editMessageText', {
        chat_id: TG_CHAT_ID,
        message_id: state.msg_id,
        text: content,
        parse_mode: 'HTML',
        reply_markup: keyboard
      });

      if (result.ok) {
        log(`OK auto_update mode=edit msg_id=${state.msg_id} view=${view}`);
        return;
      }

      log(`auto_update: edit failed, will create new message`);
    }

    // Crear nuevo mensaje
    const result = await telegramRequest('sendMessage', {
      chat_id: TG_CHAT_ID,
      text: content,
      parse_mode: 'HTML',
      reply_markup: keyboard
    });

    if (result.ok && result.result?.message_id) {
      state.msg_id = result.result.message_id;
      state.current_view = view;
      setState(state);
      log(`OK auto_update mode=send msg_id=${result.result.message_id} view=${view}`);
    } else {
      log(`ERROR: sendMessage failed`);
    }
  } catch (err) {
    log(`ERROR updateDashboard: ${err.message}`);
  }
}

// ===== Main =====

async function main() {
  const state = getState();

  // Procesar callback queries (button clicks)
  state.offset = await processUpdates(state.offset || 0);
  setState(state);

  // Actualizar dashboard (cada minuto desde cron)
  await updateDashboard();

  db.close();
}

main().catch(err => {
  log(`FATAL: ${err.message}`);
  if (db) db.close();
  process.exit(1);
});
