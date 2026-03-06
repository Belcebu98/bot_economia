#!/usr/bin/env node
// FULL TEST - Simula ejecución completa de tg_commands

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

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function numFromJid(jid) {
  const n = String(jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');
  return n ? `@${n}` : String(jid || 'desconocido');
}

function parseLimit(text, def = 15, max = 50) {
  const p = String(text || '').trim().split(/\s+/)[1];
  const n = Number(p);
  if (!Number.isFinite(n) || n <= 0) return def;
  return Math.min(Math.floor(n), max);
}

function buildHelp() {
  return [
    '🤖 <b>Bot Monitoring WhatsApp</b>',
    '',
    '<b>📊 Estadísticas:</b>',
    '• <code>/stats</code> - resumen general del bot',
    '',
    '<b>👥 Grupos:</b>',
    '• <code>/groups [n]</code> - listar grupos (def: 15, max: 50)',
    '• <code>/grup nombre</code> - ver detalles de un grupo',
    '',
    '<b>🚫 Moderación:</b>',
    '• <code>/bans [n]</code> - usuarios baneados',
    '• <code>/warns [n]</code> - top usuarios con warns',
    '• <code>/mutes [n]</code> - usuarios muteados',
    '',
    '<b>Ejemplos:</b>',
    '<code>/groups 20</code> - ver 20 grupos',
    '<code>/grup Administradores</code> - info del grupo',
    '<code>/bans 10</code> - ver 10 baneados'
  ].join('\n');
}

function buildStats(db) {
  console.log(`  [buildStats] Querying database...`);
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

  console.log(`  [buildStats] Users: ${users}, Groups: ${groups}, Bans: ${bans}, Mutes: ${muted}, Warns: ${warns}`);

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
  console.log(`  [buildBans] Limit: ${limit}`);
  const rows = db.prepare(`
    SELECT jid, name, warn, countMsg
    FROM users_v2
    WHERE ban = 1
    ORDER BY warn DESC, countMsg DESC
    LIMIT ?
  `).all(limit);

  console.log(`  [buildBans] Found: ${rows.length} bans`);
  if (!rows.length) return '✅ <b>No hay usuarios baneados.</b>';

  const lines = rows.map((r, i) => {
    const who = esc(r.name || numFromJid(r.jid));
    return `${i + 1}. ${who} · ${numFromJid(r.jid)} · warns:<code>${r.warn || 0}</code>`;
  });

  return [`🚫 <b>Baneados (${rows.length})</b>`, '', ...lines].join('\n');
}

function buildWarns(db, limit) {
  console.log(`  [buildWarns] Limit: ${limit}`);
  const rows = db.prepare(`
    SELECT jid, name, warn
    FROM users_v2
    WHERE warn > 0
    ORDER BY warn DESC, countMsg DESC
    LIMIT ?
  `).all(limit);

  console.log(`  [buildWarns] Found: ${rows.length} warns`);
  if (!rows.length) return '✅ <b>No hay warns activos.</b>';

  const lines = rows.map((r, i) => {
    const who = esc(r.name || numFromJid(r.jid));
    return `${i + 1}. ${who} · ${numFromJid(r.jid)} · warns:<code>${r.warn}</code>`;
  });

  return [`🧯 <b>Top warns (${rows.length})</b>`, '', ...lines].join('\n');
}

function buildMutes(db, limit) {
  console.log(`  [buildMutes] Limit: ${limit}`);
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

  console.log(`  [buildMutes] Found: ${items.length} mutes`);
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

function buildGroupInfo(db, groupName) {
  console.log(`  [buildGroupInfo] Searching for: "${groupName}"`);
  const row = db.prepare(`
    SELECT id, name, antigp, antilink, antiviewonce, forceviewonce, mutedUsers, warns
    FROM groups_v2
    WHERE name LIKE ?
    LIMIT 1
  `).get(`%${groupName}%`);

  if (!row) {
    console.log(`  [buildGroupInfo] Not found`);
    return '❌ <b>Grupo no encontrado.</b>';
  }

  console.log(`  [buildGroupInfo] Found: ${row.name}`);
  const name = esc(row.name || 'Grupo');
  const gid = String(row.id || '').replace(/@g.us|@lid/g, '');
  let prot = [];
  if (row.antigp) prot.push('🚫 Anti-GP');
  if (row.antilink) prot.push('🔗 Anti-Link');
  if (row.antiviewonce) prot.push('👀 Anti-ViewOnce');
  if (row.forceviewonce) prot.push('📌 Force-ViewOnce');
  const protStr = prot.length > 0 ? prot.join('\n') : '<i>Sin protecciones</i>';
  
  let muted = [];
  try { muted = JSON.parse(row.mutedUsers || '[]'); } catch { muted = []; }
  
  let warnObj = {};
  try { warnObj = JSON.parse(row.warns || '{}'); } catch { warnObj = {}; }

  return [
    `👨‍👩‍👧‍👦 <b>${name}</b>`,
    `<code>${gid}</code>`,
    '',
    '<b>Protecciones:</b>',
    protStr,
    '',
    '<b>Estadísticas:</b>',
    `🔇 Muteados: <code>${muted.length}</code>`,
    `🧯 Warns únicos: <code>${Object.keys(warnObj).length}</code>`,
    `📊 Total warns: <code>${Object.values(warnObj).reduce((a, b) => a + b, 0)}</code>`
  ].join('\n');
}

function buildGroups(db, limit) {
  console.log(`  [buildGroups] Limit: ${limit}`);
  const rows = db.prepare(`
    SELECT name
    FROM groups_v2
    ORDER BY name ASC
    LIMIT ?
  `).all(limit);

  console.log(`  [buildGroups] Found: ${rows.length} groups`);
  if (!rows.length) return '✅ <b>No hay grupos registrados.</b>';

  const lines = rows.map((r, i) => `${i + 1}. ${esc(r.name || 'Grupo')}`);

  return [
    `👨‍👩‍👧‍👦 <b>Grupos (${rows.length})</b>`,
    '',
    ...lines,
    '',
    '<i>Usa /grup nombre para ver detalles</i>'
  ].join('\n');
}

function routeCommand(db, text) {
  console.log(`  [routeCommand] Input: "${text}"`);
  const cmd = String(text || '').trim().toLowerCase();
  
  if (cmd.startsWith('/help') || cmd.startsWith('/start')) {
    console.log(`  [routeCommand] → /help matched`);
    return buildHelp();
  }
  if (cmd.startsWith('/stats')) {
    console.log(`  [routeCommand] → /stats matched`);
    return buildStats(db);
  }
  if (cmd.startsWith('/groups')) {
    console.log(`  [routeCommand] → /groups matched`);
    return buildGroups(db, parseLimit(text));
  }
  if (cmd.startsWith('/grup ')) {
    const groupName = String(text || '').slice(6).trim();
    console.log(`  [routeCommand] → /grup matched, name: "${groupName}"`);
    return groupName ? buildGroupInfo(db, groupName) : '❌ <b>Uso:</b> <code>/grup nombre</code>';
  }
  if (cmd.startsWith('/bans') || cmd.startsWith('/banlist')) {
    console.log(`  [routeCommand] → /bans matched`);
    return buildBans(db, parseLimit(text));
  }
  if (cmd.startsWith('/warns')) {
    console.log(`  [routeCommand] → /warns matched`);
    return buildWarns(db, parseLimit(text));
  }
  if (cmd.startsWith('/mutes')) {
    console.log(`  [routeCommand] → /mutes matched`);
    return buildMutes(db, parseLimit(text));
  }
  
  console.log(`  [routeCommand] → No match`);
  return '';
}

async function tgApi(token, method, params) {
  console.log(`  [tgApi] ${method} with params:`, Object.keys(params));
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) body.append(k, String(v));
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body
  });
  const result = await res.json();
  console.log(`  [tgApi] Response ok=${result.ok}`);
  return result;
}

async function sendMessage(token, chatId, text) {
  console.log(`  [sendMessage] To chat ${chatId}, length: ${text.length}`);
  return tgApi(token, 'sendMessage', {
    chat_id: chatId,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    text
  });
}

async function main() {
  console.log('🧪 FULL TEST - Simulating tg_commands execution\n');

  const env = readEnvFile(ENV_PATH);
  const TG_TOKEN = env.TG_TOKEN;
  const TG_CHAT_ID = String(env.TG_CHAT_ID || '');

  console.log(`[main] TG_TOKEN: ${TG_TOKEN ? '✅' : '❌'}`);
  console.log(`[main] TG_CHAT_ID: ${TG_CHAT_ID}`);

  if (!TG_TOKEN || !TG_CHAT_ID) {
    console.error('[main] Missing credentials');
    process.exit(1);
  }

  try {
    console.log('\n[main] Opening database...');
    const db = new Database(DB_PATH, { readonly: true });
    
    console.log('[main] Reading offset...');
    const currentOffset = readOffset();
    console.log(`[main] Current offset: ${currentOffset}`);

    console.log('\n[main] Calling getUpdates...');
    const updates = await tgApi(TG_TOKEN, 'getUpdates', {
      timeout: 0,
      offset: currentOffset + 1
    });

    if (!updates?.ok) {
      console.error(`[main] API Error: ${updates?.description}`);
      db.close();
      process.exit(0);
    }

    console.log(`\n[main] Got ${updates.result.length} updates`);

    if (!Array.isArray(updates.result) || updates.result.length === 0) {
      console.log('[main] No new updates');
      db.close();
      process.exit(0);
    }

    let maxUpdateId = currentOffset;

    for (const upd of updates.result) {
      if (upd.update_id > maxUpdateId) maxUpdateId = upd.update_id;

      const msg = upd.message;
      console.log(`\n[update] ID: ${upd.update_id}`);
      
      if (!msg?.text) {
        console.log('[update] → No text, skip');
        continue;
      }
      
      const chatId = String(msg.chat?.id || '');
      console.log(`[update] Text: "${msg.text}"`);
      console.log(`[update] Chat: ${chatId} (expected: ${TG_CHAT_ID})`);
      
      if (chatId !== TG_CHAT_ID) {
        console.log('[update] → Wrong chat, skip');
        continue;
      }

      console.log('[update] → Processing command...');
      const reply = routeCommand(db, msg.text);
      
      if (!reply) {
        console.log('[update] → No reply generated, skip');
        continue;
      }

      console.log(`[update] → Reply (${reply.length} chars):`);
      console.log('  ' + reply.slice(0, 100).replace(/\n/g, '\n  '));

      console.log('[update] → Sending message...');
      const sendResult = await sendMessage(TG_TOKEN, chatId, reply);
      
      if (sendResult.ok) {
        console.log(`[update] ✅ Sent! Message ID: ${sendResult.result.message_id}`);
      } else {
        console.log(`[update] ❌ Failed: ${sendResult.description}`);
      }
    }

    console.log(`\n[main] Max update ID: ${maxUpdateId}`);
    if (maxUpdateId > currentOffset) {
      console.log('[main] Writing new offset...');
      writeOffset(maxUpdateId);
      console.log(`[main] ✅ Offset saved: ${maxUpdateId}`);
    }
    
    db.close();
    console.log('\n[main] ✅ Complete');
  } catch (err) {
    console.error(`[main] Error: ${err.message}`);
    console.error(err.stack);
    process.exit(1);
  }
}

main();
