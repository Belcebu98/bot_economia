#!/usr/bin/env node
/**
 * Script de Validación y Backup
 * Ejecutar ANTES de mapear: node validate_and_backup.js
 * 
 * Esto:
 * 1. Hace backup de la BD
 * 2. Valida la integridad
 * 3. Muestra un preview de los cambios (sin ejecutarlos)
 */

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

// Detectar ruta de la BD
let dbPath = path.join(process.cwd(), 'src', 'database', 'database.db');
if (!fs.existsSync(dbPath)) {
    dbPath = path.join(process.cwd(), 'database', 'database.db');
}
if (!fs.existsSync(dbPath)) {
    console.error('❌ No se encontró la base de datos en:', dbPath);
    process.exit(1);
}

console.log('🔍 Base de datos encontrada en:', dbPath);
console.log('═'.repeat(70));

const db = new Database(dbPath);

try {
    // 1. HACER BACKUP
    console.log('\n📦 CREANDO BACKUP...\n');
    
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupDir = path.join(path.dirname(dbPath), 'backups');
    if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir, { recursive: true });
    }
    
    const backupPath = path.join(backupDir, `database_backup_${timestamp}.db`);
    
    // Crear backup ejecutando un dump
    const backupDb = new Database(backupPath);
    db.prepare("VACUUM INTO ?").run(backupPath);
    backupDb.close();
    
    const backupSize = (fs.statSync(backupPath).size / 1024 / 1024).toFixed(2);
    console.log(`✅ Backup creado: ${backupPath}`);
    console.log(`   Tamaño: ${backupSize} MB`);
    console.log(`   Puedes restaurar con: cp ${backupPath} ${dbPath}\n`);

    // 2. VALIDAR INTEGRIDAD
    console.log('🔎 VALIDANDO INTEGRIDAD DE BASE DE DATOS...\n');
    
    try {
        const integrity = db.prepare('PRAGMA integrity_check').all();
        if (integrity[0].integrity_check === 'ok') {
            console.log('✅ Integridad: OK\n');
        } else {
            console.error('❌ PROBLEMA DE INTEGRIDAD:', integrity[0].integrity_check);
            process.exit(1);
        }
    } catch (e) {
        console.error('❌ Error validando integridad:', e.message);
        process.exit(1);
    }

    // 3. ESTADÍSTICAS ACTUALES
    console.log('📊 ESTADO ACTUAL DE LA BASE DE DATOS:\n');
    
    const stats = db.prepare(`
        SELECT 
            COUNT(*) as total_usuarios,
            SUM(CASE WHEN jid LIKE '%@s.whatsapp.net' THEN 1 ELSE 0 END) as con_jid_valido,
            SUM(CASE WHEN jid IS NULL OR jid = '' THEN 1 ELSE 0 END) as sin_jid,
            SUM(CASE WHEN jid IS NOT NULL AND jid != '' AND jid NOT LIKE '%@s.whatsapp.net' THEN 1 ELSE 0 END) as jid_invalido,
            SUM(CASE WHEN lid IS NOT NULL THEN 1 ELSE 0 END) as con_lid,
            SUM(CASE WHEN lid IS NOT NULL AND jid IS NOT NULL AND lid = jid THEN 1 ELSE 0 END) as lid_igual_jid
        FROM users_v2
    `).get();

    console.log(`   Total usuarios: ${stats.total_usuarios}`);
    console.log(`   Con JID válido (@s.whatsapp.net): ${stats.con_jid_valido}`);
    console.log(`   Sin JID: ${stats.sin_jid}`);
    console.log(`   JID inválido (no @s.whatsapp.net): ${stats.jid_invalido}`);
    console.log(`   Con LID: ${stats.con_lid}`);
    console.log(`   ⚠️  LID === JID (necesitan arreglo): ${stats.lid_igual_jid}`);
    console.log(`   📊 Total a mapear: ${stats.sin_jid + stats.jid_invalido + stats.lid_igual_jid}\n`);

    // 4. PREVIEW DE CAMBIOS
    console.log('═'.repeat(70));
    console.log('\n📋 PREVIEW DE CAMBIOS (no se aplicarán):\n');
    
    // Buscar usuarios a mapear (sin JID, JID inválido, o LID === JID)
    let toChange = [];
    let problemType = '';
    let problemCount = 0;
    
    if (stats.sin_jid > 0) {
        problemCount = stats.sin_jid;
        problemType = 'Sin JID';
        toChange = db.prepare(`
            SELECT id, lid, jid, name, countMsg
            FROM users_v2 
            WHERE jid IS NULL OR jid = ''
            ORDER BY countMsg DESC
            LIMIT 20
        `).all();
    } else if (stats.jid_invalido > 0) {
        problemCount = stats.jid_invalido;
        problemType = 'JID inválido';
        toChange = db.prepare(`
            SELECT id, lid, jid, name, countMsg
            FROM users_v2 
            WHERE jid IS NOT NULL AND jid != '' AND jid NOT LIKE '%@s.whatsapp.net'
            ORDER BY countMsg DESC
            LIMIT 20
        `).all();
    } else if (stats.lid_igual_jid > 0) {
        problemCount = stats.lid_igual_jid;
        problemType = 'LID === JID';
        toChange = db.prepare(`
            SELECT id, lid, jid, name, countMsg
            FROM users_v2 
            WHERE lid IS NOT NULL 
            AND jid IS NOT NULL 
            AND lid = jid
            ORDER BY countMsg DESC
            LIMIT 20
        `).all();
    }

    const getCleanNumber = (jid) => {
        if (!jid) return '';
        const raw = jid.toString();
        return raw.split('@')[0].split(':')[0].replace(/\D/g, '');
    };

    console.log(`Mostrando los primeros 20 de ${problemCount} usuarios con ${problemType}:\n`);

    let validChanges = 0;
    toChange.forEach((u, i) => {
        let newJid = null;

        // Extraer número del JID/LID/ID y convertir a JID válido
        let sourceNumber = u.jid || u.lid || u.id;
        const clean = getCleanNumber(sourceNumber);
        if (clean.length >= 7) {
            newJid = `${clean}@s.whatsapp.net`;
            validChanges++;
        }

        const status = newJid ? '✅' : '⚠️ ';
        console.log(`${i + 1}. ${status} ${u.name || u.id} (${u.countMsg} msgs)`);
        if (newJid) {
            console.log(`      ${u.jid || '(sin JID)'} → ${newJid}`);
        } else {
            console.log(`      ❌ No se puede resolver`);
        }
        console.log('');
    });

    console.log(`📊 De ${problemCount} usuarios con ${problemType}:`);
    console.log(`   ✅ Se pueden mapear: ${validChanges}`);
    console.log(`   ⚠️  Problemáticos: ${Math.max(0, problemCount - validChanges)}`);

    // 5. RESULTADO ESPERADO
    console.log('\n═'.repeat(70));
    console.log('\n✨ RESULTADO ESPERADO DESPUÉS DE MAPEAR:\n');
    
    const expected = {
        con_jid: (stats.con_jid_valido || 0) + validChanges,
        sin_jid: Math.max(0, (stats.sin_jid || 0) - validChanges),
        jid_invalido: Math.max(0, (stats.jid_invalido || 0) - validChanges),
        lid_igual_jid: Math.max(0, (stats.lid_igual_jid || 0) - validChanges),
        total: stats.total_usuarios
    };

    console.log(`   Total usuarios: ${expected.total}`);
    console.log(`   Con JID válido: ${expected.con_jid} (↑ +${validChanges})`);
    if (expected.sin_jid > 0) {
        console.log(`   Sin JID: ${expected.sin_jid} (↓ -${validChanges})`);
    }
    if (expected.jid_invalido > 0) {
        console.log(`   JID inválido: ${expected.jid_invalido} (↓ -${validChanges})`);
    }
    if (expected.lid_igual_jid > 0) {
        console.log(`   LID === JID: ${expected.lid_igual_jid} (↓ -${validChanges})`);
    }
    console.log(`   Progreso: ${Math.round((expected.con_jid / expected.total) * 100)}%\n`);

    // 6. INSTRUCCIONES
    console.log('═'.repeat(70));
    console.log('\n📝 PRÓXIMOS PASOS:\n');
    console.log('Si todo se ve bien:');
    console.log(`   1. Ejecuta: node fix_users_mapping.js`);
    console.log('   2. Verifica el resultado');
    console.log('   3. ¡Listo! Los usuarios estarán mapeados a JID\n');
    
    console.log('Si algo sale mal, puedes restaurar:');
    console.log(`   cp ${backupPath} ${dbPath}\n`);

    db.close();

} catch (error) {
    console.error('❌ Error:', error.message);
    db.close();
    process.exit(1);
}
