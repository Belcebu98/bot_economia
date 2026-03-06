#!/usr/bin/env node

/**
 * Dashboard Daemon - Se ejecuta continuamente escuchando callbacks
 * y actualizando el dashboard cada minuto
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

const LOG_FILE = path.join(logDir, 'dashboard_daemon.log');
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
  console.error('ERROR: TG_TOKEN or TG_CHAT_ID not configured');
  process.exit(1);
}

// Utilidades
function log(msg) {
  const ts = new Date().toLocaleString('es-ES', { timeZone: 'Europe/Madrid' });
  const line = `[${ts}] ${msg}\n`;
  fs.appendFileSync(LOG_FILE, line);
  console.log(msg);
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
  // Reemplazar caracteres no válidos y emojis problemáticos
  return text
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, '') // Control chars
    .replace(/[\uD800-\uDFFF]/g, '') // Surrogates sin pareja
    .replace(/\uFFFD/g, '') // Replacement character
    .trim();
}

// ===== Funciones de contenido =====

function getStatsContent() {
  let db;
  try {
    db = new Database(dbPath, { readonly: true });
    
    const users = db.prepare('SELECT COUNT(DISTINCT jid) as count FROM users_v2 WHERE jid IS NOT NULL AND jid <> ""').get() || {};
    const groups = db.prepare('SELECT COUNT(*) as count FROM groups_v2').get() || {};
    const bans = db.prepare('SELECT COUNT(*) as count FROM users_v2 WHERE ban = 1').get() || {};
    const warns = db.prepare('SELECT COUNT(DISTINCT jid) as count FROM users_v2 WHERE warn > 0').get() || {};
    const totalWarns = db.prepare('SELECT COALESCE(SUM(warn),0) as total FROM users_v2').get() || {};
    
    // Actividad reciente
    const dayAgo = Date.now() - 86400000;
    const active24h = db.prepare('SELECT COUNT(*) as count FROM users_v2 WHERE lastMsg IS NOT NULL AND lastMsg >= ?').get(dayAgo) || {};
    
    // LID resolution stats
    const totalLid = db.prepare("SELECT COUNT(*) as count FROM users_v2 WHERE lid IS NOT NULL AND lid <> ''").get() || {};
    const unresolved = db.prepare("SELECT COUNT(*) as count FROM users_v2 WHERE lid IS NOT NULL AND lid <> '' AND (jid IS NULL OR jid = '')").get() || {};
    const resolvedPercent = totalLid.count > 0 ? (100 - (unresolved.count * 100 / totalLid.count)).toFixed(1) : '100.0';
    
    // Contar usuarios muteados
    let mutedCount = 0;
    try {
      const mutedGroups = db.prepare('SELECT mutedUsers FROM groups_v2 WHERE mutedUsers IS NOT NULL').all() || [];
      const mutedSet = new Set();
      mutedGroups.forEach(row => {
        try {
          const arr = JSON.parse(row.mutedUsers || '[]');
          if (Array.isArray(arr)) arr.forEach(jid => mutedSet.add(jid));
        } catch (e) {}
      });
      mutedCount = mutedSet.size;
    } catch (e) {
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
      status = '❓';
    }

    const now = new Date();
    const timeStr = now.toLocaleTimeString('es-ES', { 
      timeZone: 'Europe/Madrid', 
      hour: '2-digit', 
      minute: '2-digit', 
      second: '2-digit' 
    });

    db.close();

    const syncIcon = unresolved.count > 0 ? '⚠️' : '✅';
    
    return `<b>🚀 BOT WA · Dashboard</b>

${status} <b>Estado del Bot</b>
  CPU: <b>${cpu}%</b> | RAM: <b>${mem}MB</b>

<b>📈 Actividad</b>
👥 Usuarios: <b>${users.count || 0}</b>
📁 Grupos: <b>${groups.count || 0}</b>
💬 Activos 24h: <b>${active24h.count || 0}</b>
${syncIcon} Sin resolver: <b>${unresolved.count || 0}</b> (<b>${resolvedPercent}%</b> OK)

<b>🛡️ Moderación</b>
🔇 Muteados: <b>${mutedCount}</b>
🚫 Baneados: <b>${bans.count || 0}</b>
⚠️ Con warns: <b>${warns.count || 0}</b>
🧯 Warns totales: <b>${totalWarns.total || 0}</b>

🕐 Actualizado: <b>${timeStr}</b>`;
  } catch (err) {
    if (db) db.close();
    log(`ERROR getStatsContent: ${err.message}`);
    return '<b>❌ Error cargando estadísticas</b>';
  }
}

function getBansContent() {
  let db;
  try {
    db = new Database(dbPath, { readonly: true });
    const bans = db.prepare(`
      SELECT jid, name FROM users_v2 WHERE ban = 1
      ORDER BY jid DESC LIMIT 10
    `).all() || [];
    db.close();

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
    if (db) db.close();
    log(`ERROR getBansContent: ${err.message}`);
    return '<b>❌ Error cargando baneados</b>';
  }
}

function getWarnsContent() {
  let db;
  try {
    db = new Database(dbPath, { readonly: true });
    const warns = db.prepare(`
      SELECT jid, name, warn FROM users_v2 WHERE warn > 0
      ORDER BY warn DESC LIMIT 10
    `).all() || [];
    db.close();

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
    if (db) db.close();
    log(`ERROR getWarnsContent: ${err.message}`);
    return '<b>❌ Error cargando advertencias</b>';
  }
}

function getGroupsContent() {
  let db;
  try {
    db = new Database(dbPath, { readonly: true });
    const groups = db.prepare(`
      SELECT id, name FROM groups_v2 ORDER BY name ASC
    `).all() || [];
    db.close();

    if (groups.length === 0) {
      return '<b>📁 GRUPOS</b>\n\n❌ Sin grupos registrados';
    }

    let content = `<b>📁 GRUPOS (${groups.length})</b>\n\n`;
    groups.forEach((g, i) => {
      const rawName = g.name ? g.name.substring(0, 40) : '(sin nombre)';
      const subj = sanitizeText(rawName);
      content += `${i + 1}. <b>${subj || '(sin nombre)'}</b>\n`;
    });
    return content;
  } catch (err) {
    if (db) db.close();
    log(`ERROR getGroupsContent: ${err.message}`);
    return '<b>❌ Error cargando grupos</b>';
  }
}

function getDashboardContent(view = 'all') {
  if (view === 'all') {
    // Dashboard completo con todas las secciones
    return `${getStatsContent()}

━━━━━━━━━━━━━━━━━━━━

${getBansContent()}

━━━━━━━━━━━━━━━━━━━━

${getWarnsContent()}

━━━━━━━━━━━━━━━━━━━━

${getGroupsContent()}`;
  }
  
  // Vista individual
  switch (view) {
    case 'stats': return getStatsContent();
    case 'bans': return getBansContent();
    case 'warns': return getWarnsContent();
    case 'groups': return getGroupsContent();
    default: return getStatsContent();
  }
}

function getKeyboard(currentView = 'all') {
  return {
    inline_keyboard: [
      [
        { text: '🔄 Todo', callback_data: 'dash:all' }
      ],
      [
        { text: currentView === 'stats' ? '✓ 📊 Stats' : '📊 Stats', callback_data: 'dash:stats' },
        { text: currentView === 'bans' ? '✓ 🚫 Bans' : '🚫 Bans', callback_data: 'dash:bans' }
      ],
      [
        { text: currentView === 'warns' ? '✓ ⚠️ Warns' : '⚠️ Warns', callback_data: 'dash:warns' },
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
          reject(new Error(`Invalid JSON: ${body.substring(0, 100)}`));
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

// ===== Procesar callback queries =====

async function handleCallbackQuery(callbackQuery) {
  const { id: cbId, data, message } = callbackQuery;
  if (!message || !data.startsWith('dash:')) return;

  const view = data.split(':')[1] || 'all';
  const content = getDashboardContent(view);
  const keyboard = getKeyboard(view);

  try {
    // Enviar NUEVO mensaje en vez de editar
    const result = await telegramRequest('sendMessage', {
      chat_id: TG_CHAT_ID,
      text: content,
      parse_mode: 'HTML',
      reply_markup: keyboard
    });

    if (result.ok && result.result?.message_id) {
      // Responder callback
      await telegramRequest('answerCallbackQuery', {
        callback_query_id: cbId,
        text: view === 'all' ? '🔄 Vista completa' : `📊 ${view.toUpperCase()}`,
        show_alert: false
      });

      // Actualizar estado con el nuevo mensaje
      const state = getState();
      state.current_view = view;
      state.msg_id = result.result.message_id;
      setState(state);

      log(`✓ Callback: ${view} (nuevo mensaje)`);
    } else {
      throw new Error(result.description || 'Send failed');
    }
  } catch (err) {
    log(`✗ Callback error: ${err.message}`);
    try {
      await telegramRequest('answerCallbackQuery', {
        callback_query_id: cbId,
        text: `❌ ${err.message.substring(0, 50)}`,
        show_alert: true
      });
    } catch (e) {}
  }
}

// ===== Polling de updates =====

let pollErrors = 0;

async function pollUpdates() {
  const state = getState();
  let offset = state.offset || 0;

  try {
    const result = await telegramRequest('getUpdates', {
      offset: offset,
      allowed_updates: ['callback_query'],
      timeout: 10 // Reducido de 25 a 10 segundos
    });

    if (result.ok && Array.isArray(result.result)) {
      for (const update of result.result) {
        offset = Math.max(offset, update.update_id + 1);
        if (update.callback_query) {
          await handleCallbackQuery(update.callback_query);
        }
      }
      state.offset = offset;
      setState(state);
      pollErrors = 0; // Reset contador de errores
    } else if (!result.ok) {
      log(`⚠️ Telegram returned: ${result.description}`);
      pollErrors++;
    }
  } catch (err) {
    pollErrors++;
    // Solo log cada 5 errores para evitar spam
    if (pollErrors % 5 === 1) {
      log(`⚠️ Poll error (${pollErrors}x): ${err.message.substring(0, 60)}`);
    }
  }
}

// ===== Actualizar dashboard =====

async function updateDashboard() {
  const state = getState();
  const view = state.current_view || 'all';
  const content = getDashboardContent(view);
  const keyboard = getKeyboard(view);

  try {
    // Intentar editar el mensaje existente
    if (state.msg_id) {
      const result = await telegramRequest('editMessageText', {
        chat_id: TG_CHAT_ID,
        message_id: state.msg_id,
        text: content,
        parse_mode: 'HTML',
        reply_markup: keyboard
      });

      if (result.ok) {
        log('✓ Dashboard actualizado (editado)');
        return;
      }
      // Si falla el edit, crear nuevo mensaje
      log('⚠️ Edit falló, creando nuevo mensaje');
    }

    // Crear nuevo mensaje si no existe o falló el edit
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
      log('✓ Dashboard creado (nuevo mensaje)');
    } else {
      log(`✗ sendMessage failed`);
    }
  } catch (err) {
    log(`✗ Update error: ${err.message}`);
  }
}

// ===== Main loop =====

let lastUpdate = Date.now();

async function mainLoop() {
  // Actualizar dashboard cada 60 segundos
  if (Date.now() - lastUpdate >= 60000) {
    await updateDashboard();
    lastUpdate = Date.now();
  }

  // Polling continuo para callbacks
  await pollUpdates();

  // Pequeña pausa para no saturar CPU
  await new Promise(r => setTimeout(r, 100));

  // Continuar loop
  setImmediate(mainLoop);
}

log('🚀 Dashboard daemon iniciado');
updateDashboard().then(() => mainLoop());

// Manejo de señales
process.on('SIGINT', () => {
  log('📴 Dashboard daemon detenido');
  process.exit(0);
});

process.on('SIGTERM', () => {
  log('📴 Dashboard daemon detenido');
  process.exit(0);
});
