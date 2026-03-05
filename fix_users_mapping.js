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

    const sinJid = db.prepare(`
        SELECT COUNT(*) as count 
        FROM users_v2 
        WHERE jid IS NULL OR jid = ''
    `).get();

    const jidInvalido = db.prepare(`
        SELECT COUNT(*) as count 
        FROM users_v2 
        WHERE jid IS NOT NULL AND jid != '' AND jid NOT LIKE '%@s.whatsapp.net'
    `).get();

    const lidIgualJid = db.prepare(`
        SELECT COUNT(*) as count 
        FROM users_v2 
        WHERE lid IS NOT NULL 
        AND jid IS NOT NULL 
        AND lid = jid
    `).get();

    // Determinar qué problema resolver primero
    let problemCount = 0;
    let problemType = '';
    
    if (sinJid.count > 0) {
        problemCount = sinJid.count;
        problemType = 'Sin JID';
    } else if (jidInvalido.count > 0) {
        problemCount = jidInvalido.count;
        problemType = 'JID inválido';
    } else if (lidIgualJid.count > 0) {
        problemCount = lidIgualJid.count;
        problemType = 'LID === JID';
    }

    console.log(`⚠️  Usuarios con ${problemType}: ${problemCount}`);

    if (problemCount === 0) {
        console.log('✅ ¡Todos los usuarios están correctamente mapeados!\n');
        db.close();
        process.exit(0);
    }

    const distribution = db.prepare(`
        SELECT 
            SUM(CASE WHEN jid LIKE '%@s.whatsapp.net' THEN 1 ELSE 0 END) as con_jid_valido,
            SUM(CASE WHEN jid IS NULL OR jid = '' THEN 1 ELSE 0 END) as sin_jid,
            SUM(CASE WHEN jid IS NOT NULL AND jid != '' AND jid NOT LIKE '%@s.whatsapp.net' THEN 1 ELSE 0 END) as jid_invalido,
            SUM(CASE WHEN lid IS NOT NULL AND jid IS NOT NULL AND lid = jid THEN 1 ELSE 0 END) as lid_igual_jid,
            COUNT(*) as total
        FROM users_v2
    `).get();

    console.log(`\n📈 Distribución:
   • Total usuarios: ${distribution.total}
   • Con JID válido: ${distribution.con_jid_valido}
   • Sin JID: ${distribution.sin_jid}
   • JID inválido: ${distribution.jid_invalido}
   • LID === JID: ${distribution.lid_igual_jid}\n`);

    // 2. Mostrar ejemplos
    let examples;
    if (sinJid.count > 0) {
        examples = db.prepare(`
            SELECT id, lid, jid, name, countMsg
            FROM users_v2 
            WHERE jid IS NULL OR jid = ''
            ORDER BY countMsg DESC
            LIMIT 10
        `).all();
        console.log(`📋 Primeros 10 usuarios sin JID:\n`);
    } else if (jidInvalido.count > 0) {
        examples = db.prepare(`
            SELECT id, lid, jid, name, countMsg
            FROM users_v2 
            WHERE jid IS NOT NULL AND jid != '' AND jid NOT LIKE '%@s.whatsapp.net'
            ORDER BY countMsg DESC
            LIMIT 10
        `).all();
        console.log(`📋 Primeros 10 usuarios con JID inválido:\n`);
    } else {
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
    }

    examples.forEach((u, i) => {
        console.log(`${i + 1}. ${u.name || '(sin nombre)'} | JID: ${u.jid || 'N/A'} | LID: ${u.lid || 'N/A'} (${u.countMsg} msgs)`);
    });

    // 3. Mapear
    console.log('\n' + '═'.repeat(60));
    console.log('\n⚙️  PROCEDIMIENTO DE MAPEO:');
    console.log(`Convirtiendo ${problemCount} usuarios con ${problemType}\n`);

    // Obtener usuarios a resolver
    let toFix;
    if (sinJid.count > 0) {
        toFix = db.prepare(`
            SELECT id, lid, jid, name 
            FROM users_v2 
            WHERE jid IS NULL OR jid = ''
        `).all();
    } else if (jidInvalido.count > 0) {
        toFix = db.prepare(`
            SELECT id, lid, jid, name 
            FROM users_v2 
            WHERE jid IS NOT NULL AND jid != '' AND jid NOT LIKE '%@s.whatsapp.net'
        `).all();
    } else {
        toFix = db.prepare(`
            SELECT id, lid, jid, name 
            FROM users_v2 
            WHERE lid IS NOT NULL 
            AND jid IS NOT NULL 
            AND lid = jid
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
            SUM(CASE WHEN jid LIKE '%@s.whatsapp.net' THEN 1 ELSE 0 END) as con_jid,
            SUM(CASE WHEN jid IS NULL OR jid = '' THEN 1 ELSE 0 END) as sin_jid,
            SUM(CASE WHEN jid IS NOT NULL AND jid != '' AND jid NOT LIKE '%@s.whatsapp.net' THEN 1 ELSE 0 END) as jid_invalido,
            SUM(CASE WHEN lid IS NOT NULL AND jid IS NOT NULL AND lid = jid THEN 1 ELSE 0 END) as lid_igual_jid,
            COUNT(*) as total
        FROM users_v2
    `).get();

    console.log('📈 Resultado final:');
    console.log(`   • Total: ${after.total}`);
    console.log(`   • Con JID válido: ${after.con_jid}/${after.total}`);
    if (after.sin_jid > 0) {
        console.log(`   • Sin JID: ${after.sin_jid}`);
    }
    if (after.jid_invalido > 0) {
        console.log(`   • JID inválido: ${after.jid_invalido}`);
    }
    if (after.lid_igual_jid > 0) {
        console.log(`   • LID === JID: ${after.lid_igual_jid}`);
    }
    console.log(`   • Progreso: ${Math.round((after.con_jid / after.total) * 100)}%\n`);

    console.log('═'.repeat(60));
    const allFixed = after.sin_jid === 0 && after.jid_invalido === 0 && after.lid_igual_jid === 0;
    console.log(`✨ ${allFixed ? '✅ TODOS LOS USUARIOS CORRECTAMENTE MAPEADOS' : '⚠️  Algunos usuarios aún requieren mapeo'}\n`);

} catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
} finally {
    db.close();
}
