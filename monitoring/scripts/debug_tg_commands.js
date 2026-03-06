#!/usr/bin/env node
// DEBUG script para diagnosticar tg_commands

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

const ENV_PATH = path.join(ROOT, 'monitoring', 'config', 'monitor.env');
const STATE_DIR = path.join(ROOT, 'monitoring', 'state');
const OFFSET_PATH = path.join(STATE_DIR, 'tg_commands_offset.env');
const DB_PATH = path.join(ROOT, 'src', 'database', 'database.db');

console.log('🔍 DEBUG tg_commands');
console.log('═'.repeat(50));

// 1. Check ROOT
console.log('\n✓ ROOT DIRECTORY:');
console.log(`  Path: ${ROOT}`);
console.log(`  Exists: ${fs.existsSync(ROOT) ? '✅' : '❌'}`);

// 2. Check ENV file
console.log('\n✓ MONITOR.ENV:');
console.log(`  Path: ${ENV_PATH}`);
console.log(`  Exists: ${fs.existsSync(ENV_PATH) ? '✅' : '❌'}`);

if (fs.existsSync(ENV_PATH)) {
  const content = fs.readFileSync(ENV_PATH, 'utf8');
  const lines = content.split('\n').filter(l => l.trim() && !l.startsWith('#'));
  console.log(`  Lines: ${lines.length}`);
  lines.forEach(line => {
    const [key, val] = line.split('=');
    if (key === 'TG_TOKEN') {
      const masked = val.replace(/./g, '*').slice(0, 10) + '...' + val.slice(-5);
      console.log(`    TG_TOKEN: ${masked}`);
    } else if (key === 'TG_CHAT_ID') {
      console.log(`    TG_CHAT_ID: ${val}`);
    } else {
      console.log(`    ${key}: ${val}`);
    }
  });
}

// 3. Check STATE directory
console.log('\n✓ STATE DIRECTORY:');
console.log(`  Path: ${STATE_DIR}`);
console.log(`  Exists: ${fs.existsSync(STATE_DIR) ? '✅' : '❌'}`);

if (fs.existsSync(STATE_DIR)) {
  const files = fs.readdirSync(STATE_DIR);
  console.log(`  Files: ${files.length}`);
  files.forEach(f => console.log(`    - ${f}`));
} else {
  console.log(`  Will be created on first run`);
}

// 4. Check OFFSET file
console.log('\n✓ OFFSET FILE:');
console.log(`  Path: ${OFFSET_PATH}`);
console.log(`  Exists: ${fs.existsSync(OFFSET_PATH) ? '✅' : '❌'}`);

if (fs.existsSync(OFFSET_PATH)) {
  const offset = fs.readFileSync(OFFSET_PATH, 'utf8');
  console.log(`  Content: ${offset.trim()}`);
}

// 5. Check Database
console.log('\n✓ DATABASE:');
console.log(`  Path: ${DB_PATH}`);
console.log(`  Exists: ${fs.existsSync(DB_PATH) ? '✅' : '❌'}`);

if (fs.existsSync(DB_PATH)) {
  try {
    const db = new Database(DB_PATH, { readonly: true });
    
    // Check tables
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
    console.log(`  Tables: ${tables.length}`);
    tables.forEach(t => {
      const count = db.prepare(`SELECT COUNT(*) c FROM ${t.name}`).get().c;
      console.log(`    - ${t.name} (${count} rows)`);
    });
    
    db.close();
  } catch (err) {
    console.log(`  ❌ Error reading DB: ${err.message}`);
  }
}

// 6. Test Telegram API
console.log('\n✓ TELEGRAM API TEST:');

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

async function testTelegram() {
  const env = readEnvFile(ENV_PATH);
  const TG_TOKEN = env.TG_TOKEN;
  const TG_CHAT_ID = env.TG_CHAT_ID;

  if (!TG_TOKEN) {
    console.log(`  ❌ TG_TOKEN missing`);
    return;
  }

  if (!TG_CHAT_ID) {
    console.log(`  ❌ TG_CHAT_ID missing`);
    return;
  }

  try {
    // Test getMe
    const me = await tgApi(TG_TOKEN, 'getMe', {});
    if (me.ok) {
      console.log(`  ✅ Bot connected: @${me.result.username}`);
      console.log(`    ID: ${me.result.id}`);
      console.log(`    Name: ${me.result.first_name}`);
    } else {
      console.log(`  ❌ getMe failed: ${me.description}`);
      return;
    }

    // Test getUpdates
    const updates = await tgApi(TG_TOKEN, 'getUpdates', { timeout: 0, offset: 0 });
    if (updates.ok) {
      console.log(`  ✅ getUpdates working`);
      console.log(`    Total updates: ${updates.result.length}`);
      
      if (updates.result.length > 0) {
        const latest = updates.result[updates.result.length - 1];
        console.log(`    Latest update ID: ${latest.update_id}`);
        if (latest.message) {
          console.log(`    Latest message: "${latest.message.text}"`);
          console.log(`    From chat: ${latest.message.chat.id}`);
          console.log(`    Expected chat: ${TG_CHAT_ID}`);
          console.log(`    Match: ${latest.message.chat.id === Number(TG_CHAT_ID) ? '✅' : '❌'}`);
        }
      } else {
        console.log(`    ⚠️  No updates received. Send a message to @${me.result.username}`);
      }
    } else {
      console.log(`  ❌ getUpdates failed: ${updates.description}`);
    }
  } catch (err) {
    console.log(`  ❌ Error: ${err.message}`);
  }
}

testTelegram().then(() => {
  console.log('\n' + '═'.repeat(50));
  console.log('✓ Debug complete');
});
