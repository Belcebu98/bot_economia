#!/usr/bin/env node
/**
 * Script de Mapeo LID → JID
 * Ejecutar en el VPS: node fix_users_mapping.js
 * 
 * Resuelve todos los usuarios que solo tienen LID a su verdadero JID
 */

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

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
console.log('═'.repeat(60));

const db = new Database(dbPath);

try {
    // 1. Análisis inicial
    console.log('\n📊 ANÁLISIS INICIAL:\n');

    const lidIgualJid = db.prepare(`
        SELECT COUNT(*) as count 
        FROM users_v2 
        WHERE lid IS NOT NULL 
        AND jid IS NOT NULL 
        AND lid = jid
    `).get();

    const sinJid = db.prepare(`
        SELECT COUNT(*) as count 
        FROM users_v2 
        WHERE jid IS NULL OR jid = ''
    `).get();

    const problemCount = Math.max(lidIgualJid.count, sinJid.count);
    const problemType = lidIgualJid.count > 0 ? 'LID === JID' : 'Sin JID';

    console.log(`⚠️  Usuarios con ${problemType}: ${problemCount}`);

    if (problemCount === 0) {
        console.log('✅ ¡Todos los usuarios están correctamente mapeados!\n');
        db.close();
        process.exit(0);
    }

    const distribution = db.prepare(`
        SELECT 
            SUM(CASE WHEN jid IS NOT NULL AND jid != '' AND (lid IS NULL OR lid != jid) THEN 1 ELSE 0 END) as con_jid_valido,
            SUM(CASE WHEN jid IS NOT NULL AND jid != '' AND lid = jid THEN 1 ELSE 0 END) as lid_igual_jid,
            SUM(CASE WHEN jid IS NULL OR jid = '' THEN 1 ELSE 0 END) as sin_jid,
            COUNT(*) as total
        FROM users_v2
    `).get();

    console.log(`\n📈 Distribución:
   • Total usuarios: ${distribution.total}
   • Con JID válido: ${distribution.con_jid_valido}
   • LID === JID: ${distribution.lid_igual_jid}
   • Sin JID: ${distribution.sin_jid}\n`);

    // 2. Mostrar ejemplos
    let examples;
    if (lidIgualJid.count > 0) {
        examples = db.prepare(`
            SELECT id, lid, jid, name, countMsg
            FROM users_v2 
            WHERE lid IS NOT NULL 
            AND jid IS NOT NULL 
            AND lid = jid
            ORDER BY countMsg DESC
            LIMIT 10
        `).all();
        console.log(`📋 Primeros 10 usuarios con LID === JID:\n`);
    } else {
        examples = db.prepare(`
            SELECT id, lid, jid, name, countMsg
            FROM users_v2 
            WHERE jid IS NULL OR jid = ''
            ORDER BY countMsg DESC
            LIMIT 10
        `).all();
        console.log(`📋 Primeros 10 usuarios sin JID:\n`);
    }

    examples.forEach((u, i) => {
        if (lidIgualJid.count > 0) {
            console.log(`${i + 1}. ${u.name || '(sin nombre)'} | LID/JID: ${u.lid}`);
        } else {
            console.log(`${i + 1}. ${u.name || '(sin nombre)'} | ID: ${u.id} | LID: ${u.lid || 'N/A'}`);
        }
    });

    // 3. Mapear
    console.log('\n' + '═'.repeat(60));
    console.log('\n⚙️  PROCEDIMIENTO DE MAPEO:');
    console.log(`Convirtiendo ${problemCount} usuarios con ${problemType}\n`);

    // Obtener usuarios a resolver
    let toFix;
    if (lidIgualJid.count > 0) {
        toFix = db.prepare(`
            SELECT id, lid, jid, name 
            FROM users_v2 
            WHERE lid IS NOT NULL 
            AND jid IS NOT NULL 
            AND lid = jid
        `).all();
    } else {
        toFix = db.prepare(`
            SELECT id, lid, jid, name 
            FROM users_v2 
            WHERE jid IS NULL OR jid = ''
        `).all();
    }

    let mapped = 0;
    let noResolved = 0;
    const updateStmt = db.prepare(`
        UPDATE users_v2 
        SET jid = ? 
        WHERE id = ?
    `);

    const getCleanNumber = (jid) => {
        if (!jid) return '';
        const raw = jid.toString();
        return raw.split('@')[0].split(':')[0].replace(/\D/g, '');
    };

    for (const user of toFix) {
        let resolvedJid = null;

        // Extraer número limpio y convertir a JID válido
        let source = user.jid || user.lid || user.id;
        const clean = getCleanNumber(source);
        if (clean.length >= 7) {
            resolvedJid = `${clean}@s.whatsapp.net`;
            mapped++;
        } else {
            noResolved++;
        }

        if (resolvedJid) {
            updateStmt.run(resolvedJid, user.id);
            console.log(`  ✅ ${user.name || user.id} | ${user.jid || '(sin JID)'} → ${resolvedJid}`);
        } else {
            console.log(`  ❌ ${user.name || user.id} - No se pudo resolver (JID: ${user.jid}, LID: ${user.lid})`);
        }
    }

    console.log(`\n✅ Usuarios mapeados: ${mapped}`);
    console.log(`❌ No pudieron resolverse: ${noResolved}\n`);

    // 4. Verificar resultado
    const after = db.prepare(`
        SELECT 
            SUM(CASE WHEN lid IS NOT NULL AND jid IS NOT NULL AND lid = jid THEN 1 ELSE 0 END) as lid_igual_jid,
            SUM(CASE WHEN jid IS NULL OR jid = '' THEN 1 ELSE 0 END) as sin_jid,
            SUM(CASE WHEN jid IS NOT NULL AND jid != '' THEN 1 ELSE 0 END) as con_jid,
            COUNT(*) as total
        FROM users_v2
    `).get();

    const finalDist = db.prepare(`
        SELECT 
            SUM(CASE WHEN jid IS NOT NULL AND jid != '' THEN 1 ELSE 0 END) as con_jid,
            COUNT(*) as total
        FROM users_v2
    `).get();

    console.log('📈 Resultado final:');
    console.log(`   • Total: ${finalDist.total}`);
    console.log(`   • Con JID: ${finalDist.con_jid}/${finalDist.total}`);
    if (after.lid_igual_jid > 0) {
        console.log(`   • LID === JID: ${after.lid_igual_jid}`);
    }
    if (after.sin_jid > 0) {
        console.log(`   • Sin JID: ${after.sin_jid}`);
    }
    console.log(`   • Progreso: ${Math.round((finalDist.con_jid / finalDist.total) * 100)}%\n`);

    console.log('═'.repeat(60));
    const allFixed = after.lid_igual_jid === 0 && after.sin_jid === 0;
    console.log(`✨ ${allFixed ? '✅ TODOS LOS USUARIOS CORRECTAMENTE MAPEADOS' : '⚠️  Algunos usuarios aún requieren mapeo'}\n`);

} catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
} finally {
    db.close();
}
