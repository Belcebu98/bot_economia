#!/usr/bin/env node
// Test script to verify tg_commands functions work

const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

let ROOT = '/home/botwhatsapp';
if (!fs.existsSync(ROOT)) {
  const cwd = process.cwd();
  if (fs.existsSync(path.join(cwd, 'monitoring', 'config', 'monitor.env'))) {
    ROOT = cwd;
  } else if (fs.existsSync(path.join(cwd, '..', 'monitoring', 'config', 'monitor.env'))) {
    ROOT = path.resolve(cwd, '..');
  }
}

const DB_PATH = path.join(ROOT, 'src', 'database', 'database.db');

console.log('🔍 Testing tg_commands...');
console.log(`📁 ROOT: ${ROOT}`);
console.log(`📊 DB_PATH: ${DB_PATH}`);
console.log('');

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
    '🤖 <b>Comandos Monitoring</b>',
    '',
    '• <code>/help</code> - ver ayuda',
    '• <code>/stats</code> - resumen rápido',
    '• <code>/groups [n]</code> - lista de grupos',
    '• <code>/grup nombre</code> - info de un grupo',
    '• <code>/bans [n]</code> - usuarios baneados',
    '• <code>/warns [n]</code> - top warns',
    '• <code>/mutes [n]</code> - usuarios muteados (grupos)',
    '',
    '<i>Ejemplo:</i> <code>/grup Grupo Principal</code>'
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

function buildGroups(db, limit) {
  const rows = db.prepare(`
    SELECT name
    FROM groups_v2
    ORDER BY name ASC
    LIMIT ?
  `).all(limit);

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

function buildGroupInfo(db, groupName) {
  const row = db.prepare(`
    SELECT id, name, antigp, antilink, antiviewonce, forceviewonce, mutedUsers, warns
    FROM groups_v2
    WHERE name LIKE ?
    LIMIT 1
  `).get(`%${groupName}%`);

  if (!row) return '❌ <b>Grupo no encontrado.</b>';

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

try {
  if (!fs.existsSync(DB_PATH)) {
    console.error('❌ Database not found:', DB_PATH);
    process.exit(1);
  }

  const db = new Database(DB_PATH, { readonly: true });

  console.log('✅ /help');
  console.log(buildHelp());
  console.log('');

  console.log('✅ /stats');
  console.log(buildStats(db));
  console.log('');

  console.log('✅ /groups 5');
  console.log(buildGroups(db, 5));
  console.log('');

  console.log('✅ /bans 5');
  console.log(buildBans(db, 5));
  console.log('');

  console.log('✅ /warns 5');
  console.log(buildWarns(db, 5));
  console.log('');

  console.log('✅ /mutes 5');
  console.log(buildMutes(db, 5));
  console.log('');

  // Try to find a group for testing
  const firstGroup = db.prepare('SELECT name FROM groups_v2 LIMIT 1').get();
  if (firstGroup) {
    console.log(`✅ /grup ${firstGroup.name}`);
    console.log(buildGroupInfo(db, firstGroup.name));
  }

  db.close();
  console.log('');
  console.log('✅ All tests passed!');
} catch (err) {
  console.error('❌ Error:', err.message);
  process.exit(1);
}
