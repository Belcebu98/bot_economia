#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const ROOT = '/home/botwhatsapp';
const ENV_PATH = path.join(ROOT, 'monitoring', 'config', 'monitor.env');
const STATE_DIR = path.join(ROOT, 'monitoring', 'state');
const OFFSET_PATH = path.join(STATE_DIR, 'tg_commands_offset.env');
const DB_PATH = path.join(ROOT, 'src', 'database', 'database.db');

function readEnvFile(filePath) {
  const out = {};
  if (!fs.existsSync(filePath)) return out;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const s = line.trim();
    if (!s || s.startsWith('#')) continue;
    const idx = s.indexOf('=');
    if (idx === -1) continue;
    const key = s.slice(0, idx).trim();
    let val = s.slice(idx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

function readOffset() {
  if (!fs.existsSync(OFFSET_PATH)) return 0;
  const raw = fs.readFileSync(OFFSET_PATH, 'utf8');
  const match = raw.match(/OFFSET=(\d+)/);
  return match ? Number(match[1]) : 0;
}

function writeOffset(offset) {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.writeFileSync(OFFSET_PATH, `OFFSET=${offset}\n`, 'utf8');
}

function numFromJid(jid) {
  const n = String(jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');
  return n ? `@${n}` : String(jid || 'desconocido');
}

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function parseLimit(text, def = 15, max = 50) {
  const p = String(text || '').trim().split(/\s+/)[1];
  const n = Number(p);
  if (!Number.isFinite(n) || n <= 0) return def;
  return Math.min(Math.floor(n), max);
}

async function tgApi(token, method, params) {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) body.append(k, String(v));
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body
  });
  return res.json();
}

async function sendMessage(token, chatId, text) {
  return tgApi(token, 'sendMessage', {
    chat_id: chatId,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    text
  });
}

function buildHelp() {
  return [
    '🤖 <b>Comandos Monitoring</b>',
    '',
    '• <code>/help</code> - ver ayuda',
    '• <code>/bans [n]</code> - usuarios baneados',
    '• <code>/mutes [n]</code> - usuarios muteados (grupos)',
    '• <code>/warns [n]</code> - top warns',
    '• <code>/stats</code> - resumen rápido',
    '',
    '<i>Ejemplo:</i> <code>/bans 20</code>'
  ].join('\n');
}

function buildStats(db) {
  const users = db.prepare("SELECT COUNT(DISTINCT jid) c FROM users_v2 WHERE jid IS NOT NULL AND jid <> ''").get().c;
  const groups = db.prepare('SELECT COUNT(*) c FROM groups_v2').get().c;
  const bans = db.prepare('SELECT COUNT(*) c FROM users_v2 WHERE ban = 1').get().c;
  const warns = db.prepare('SELECT COALESCE(SUM(warn),0) c FROM users_v2').get().c;
  const mutedRows = db.prepare("SELECT mutedUsers FROM groups_v2 WHERE mutedUsers IS NOT NULL AND mutedUsers <> ''").all();
  const muted = mutedRows.reduce((acc, row) => {
    try {
      const arr = JSON.parse(row.mutedUsers || '[]');
      return acc + (Array.isArray(arr) ? arr.length : 0);
    } catch {
      return acc;
    }
  }, 0);

  return [
    '📊 <b>Resumen rápido</b>',
    `👥 Usuarios: <code>${users}</code>`,
    `👨‍👩‍👧‍👦 Grupos: <code>${groups}</code>`,
    `🚫 Baneados: <code>${bans}</code>`,
    `🔇 Muteados activos: <code>${muted}</code>`,
    `🧯 Warns totales: <code>${warns}</code>`
  ].join('\n');
}

function buildBans(db, limit) {
  const rows = db.prepare(`
    SELECT jid, name, warn, countMsg
    FROM users_v2
    WHERE ban = 1
    ORDER BY warn DESC, countMsg DESC
    LIMIT ?
  `).all(limit);

  if (!rows.length) return '✅ <b>No hay usuarios baneados.</b>';

  const lines = rows.map((r, i) => {
    const who = esc(r.name || numFromJid(r.jid));
    return `${i + 1}. ${who} · ${numFromJid(r.jid)} · warns:<code>${r.warn || 0}</code>`;
  });

  return [`🚫 <b>Baneados (${rows.length})</b>`, '', ...lines].join('\n');
}

function buildWarns(db, limit) {
  const rows = db.prepare(`
    SELECT jid, name, warn
    FROM users_v2
    WHERE warn > 0
    ORDER BY warn DESC, countMsg DESC
    LIMIT ?
  `).all(limit);

  if (!rows.length) return '✅ <b>No hay warns activos.</b>';

  const lines = rows.map((r, i) => {
    const who = esc(r.name || numFromJid(r.jid));
    return `${i + 1}. ${who} · ${numFromJid(r.jid)} · warns:<code>${r.warn}</code>`;
  });

  return [`🧯 <b>Top warns (${rows.length})</b>`, '', ...lines].join('\n');
}

function buildMutes(db, limit) {
  const groups = db.prepare(`
    SELECT id, name, mutedUsers
    FROM groups_v2
    WHERE mutedUsers IS NOT NULL AND mutedUsers <> ''
  `).all();

  const items = [];
  for (const g of groups) {
    let arr = [];
    try { arr = JSON.parse(g.mutedUsers || '[]'); } catch { arr = []; }
    if (!Array.isArray(arr) || !arr.length) continue;
    for (const jid of arr) {
      items.push({
        jid,
        group: g.name || g.id || 'Grupo'
      });
    }
  }

  if (!items.length) return '✅ <b>No hay muteados activos.</b>';

  const top = items.slice(0, limit);
  const lines = top.map((x, i) => `${i + 1}. ${numFromJid(x.jid)} · <i>${esc(x.group)}</i>`);

  return [
    `🔇 <b>Muteados (${items.length} total)</b>`,
    `<i>Mostrando ${top.length}</i>`,
    '',
    ...lines
  ].join('\n');
}

function routeCommand(db, text) {
  const cmd = String(text || '').trim().toLowerCase();
  if (cmd.startsWith('/help') || cmd.startsWith('/start')) return buildHelp();
  if (cmd.startsWith('/stats')) return buildStats(db);
  if (cmd.startsWith('/bans') || cmd.startsWith('/banlist')) return buildBans(db, parseLimit(text));
  if (cmd.startsWith('/warns')) return buildWarns(db, parseLimit(text));
  if (cmd.startsWith('/mutes')) return buildMutes(db, parseLimit(text));
  return '';
}

async function main() {
  const env = readEnvFile(ENV_PATH);
  const TG_TOKEN = env.TG_TOKEN;
  const TG_CHAT_ID = String(env.TG_CHAT_ID || '');

  if (!TG_TOKEN || !TG_CHAT_ID) {
    console.error('monitor.env incompleto (TG_TOKEN/TG_CHAT_ID).');
    process.exit(1);
  }

  const db = new Database(DB_PATH, { readonly: true });
  const currentOffset = readOffset();

  const updates = await tgApi(TG_TOKEN, 'getUpdates', {
    timeout: 0,
    offset: currentOffset + 1,
    allowed_updates: JSON.stringify(['message'])
  });

  if (!updates?.ok || !Array.isArray(updates.result)) {
    db.close();
    process.exit(0);
  }

  let maxUpdateId = currentOffset;

  for (const upd of updates.result) {
    if (upd.update_id > maxUpdateId) maxUpdateId = upd.update_id;

    const msg = upd.message;
    if (!msg?.text) continue;
    const chatId = String(msg.chat?.id || '');
    if (chatId !== TG_CHAT_ID) continue;

    const reply = routeCommand(db, msg.text);
    if (!reply) continue;

    await sendMessage(TG_TOKEN, chatId, reply);
  }

  if (maxUpdateId > currentOffset) writeOffset(maxUpdateId);
  db.close();
}

main().catch(() => process.exit(0));
