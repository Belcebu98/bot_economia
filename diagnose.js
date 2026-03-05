#!/usr/bin/env node
/**
 * Script diagnóstico simple
 * Muestra exactamente qué hay en la BD
 */

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

let dbPath = path.join(process.cwd(), 'src', 'database', 'database.db');
if (!fs.existsSync(dbPath)) {
    dbPath = path.join(process.cwd(), 'database', 'database.db');
}

if (!fs.existsSync(dbPath)) {
    console.error('❌ BD no encontrada:', dbPath);
    process.exit(1);
}

const db = new Database(dbPath);

console.log('\n🔍 DIAGNÓSTICO COMPLETO:\n');
console.log('═'.repeat(70));

// 1. Contar todas las categorías
console.log('\n📊 ESTADÍSTICAS GLOBALES:\n');

const stats = db.prepare(`
    SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN jid IS NULL OR jid = '' THEN 1 ELSE 0 END) as sin_jid,
        SUM(CASE WHEN jid IS NOT NULL AND jid != '' THEN 1 ELSE 0 END) as con_jid,
        SUM(CASE WHEN jid LIKE '%@s.whatsapp.net' THEN 1 ELSE 0 END) as jid_valido,
        SUM(CASE WHEN jid = lid THEN 1 ELSE 0 END) as jid_igual_lid,
        SUM(CASE WHEN jid != '' AND jid != lid AND jid NOT LIKE '%@s.whatsapp.net' THEN 1 ELSE 0 END) as jid_otro_formato
    FROM users_v2
`).get();

console.log(`Total usuarios: ${stats.total}`);
console.log(`Sin JID (NULL o vacío): ${stats.sin_jid}`);
console.log(`Con JID (cualquier valor): ${stats.con_jid}`);
console.log(`  ├─ JID válido (@s.whatsapp.net): ${stats.jid_valido}`);
console.log(`  ├─ JID = LID: ${stats.jid_igual_lid}`);
console.log(`  └─ JID otro formato: ${stats.jid_otro_formato}`);

console.log('\n═'.repeat(70));
console.log('\n📋 MUESTRA DE USUARIOS SIN JID:\n');

const sinJid = db.prepare(`
    SELECT id, lid, jid, name, countMsg
    FROM users_v2
    WHERE jid IS NULL OR jid = ''
    LIMIT 20
`).all();

if (sinJid.length === 0) {
    console.log('✅ Ninguno sin JID');
} else {
    sinJid.forEach((u, i) => {
        console.log(`${i+1}. ${u.name || u.id}`);
        console.log(`   ID: ${u.id}`);
        console.log(`   LID: ${u.lid || 'N/A'}`);
        console.log(`   JID: ${u.jid || '(vacío)'}`);
        console.log('');
    });
}

console.log('═'.repeat(70));
console.log('\n📋 MUESTRA DE USUARIOS CON JID = LID:\n');

const jidIgualLid = db.prepare(`
    SELECT id, lid, jid, name, countMsg
    FROM users_v2
    WHERE jid = lid AND jid != ''
    LIMIT 20
`).all();

if (jidIgualLid.length === 0) {
    console.log('✅ Ninguno con JID = LID');
} else {
    jidIgualLid.forEach((u, i) => {
        console.log(`${i+1}. ${u.name || u.id}`);
        console.log(`   ID: ${u.id}`);
        console.log(`   LID: ${u.lid}`);
        console.log(`   JID: ${u.jid}`);
        console.log(`   ⚠️ LID === JID: ${u.lid === u.jid ? 'SÍ' : 'NO'}`);
        console.log('');
    });
}

console.log('═'.repeat(70));
console.log('\n📋 MUESTRA DE USUARIOS CON JID OTRO FORMATO:\n');

const jidOtro = db.prepare(`
    SELECT id, lid, jid, name, countMsg
    FROM users_v2
    WHERE jid != '' 
    AND jid != lid 
    AND jid NOT LIKE '%@s.whatsapp.net'
    LIMIT 20
`).all();

if (jidOtro.length === 0) {
    console.log('✅ Ninguno con otro formato');
} else {
    jidOtro.forEach((u, i) => {
        console.log(`${i+1}. ${u.name || u.id}`);
        console.log(`   ID: ${u.id}`);
        console.log(`   LID: ${u.lid || 'N/A'}`);
        console.log(`   JID: ${u.jid}`);
        console.log('');
    });
}

console.log('═'.repeat(70));
console.log('\n✨ FIN DEL DIAGNÓSTICO\n');

db.close();
