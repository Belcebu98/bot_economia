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

    console.log(`❌ Usuarios sin JID: ${sinJid.count}`);

    if (sinJid.count === 0) {
        console.log('✅ ¡Todos los usuarios tienen JID! BD perfecta.\n');
        db.close();
        process.exit(0);
    }

    const soloLid = db.prepare(`
        SELECT COUNT(*) as count 
        FROM users_v2 
        WHERE lid IS NOT NULL 
        AND (jid IS NULL OR jid = '')
    `).get();

    console.log(`🗺️  Solo con LID: ${soloLid.count}`);

    const distribution = db.prepare(`
        SELECT 
            SUM(CASE WHEN jid IS NOT NULL AND jid != '' THEN 1 ELSE 0 END) as con_jid,
            SUM(CASE WHEN jid IS NULL OR jid = '' THEN 1 ELSE 0 END) as sin_jid,
            COUNT(*) as total
        FROM users_v2
    `).get();

    console.log(`\n📈 Distribución:
   • Total usuarios: ${distribution.total}
   • Con JID: ${distribution.con_jid}
   • Sin JID: ${distribution.sin_jid}\n`);

    // 2. Mostrar ejemplos
    const examples = db.prepare(`
        SELECT id, lid, jid, name, countMsg
        FROM users_v2 
        WHERE jid IS NULL OR jid = ''
        ORDER BY countMsg DESC
        LIMIT 10
    `).all();

    console.log(`📋 Primeros 10 usuarios sin JID:\n`);
    examples.forEach((u, i) => {
        console.log(`${i + 1}. ${u.name || '(sin nombre)'} | ID: ${u.id} | LID: ${u.lid ? '✅' : '❌'} | Mensajes: ${u.countMsg}`);
    });

    // 3. Mapear
    console.log('\n' + '═'.repeat(60));
    console.log('\n⚙️  PROCEDIMIENTO DE MAPEO:');
    console.log('Resolviendo LID → JID para todos los usuarios\n');

    // Cargar jidMap
    const dataRow = db.prepare('SELECT content FROM data WHERE section = ?').get('jidMap');
    const jidMap = dataRow ? JSON.parse(dataRow.content) : {};
    console.log(`📍 jidMap cargado con ${Object.keys(jidMap).length} entradas\n`);

    // Obtener usuarios a resolver
    const toFix = db.prepare(`
        SELECT id, lid, jid, name 
        FROM users_v2 
        WHERE jid IS NULL OR jid = ''
    `).all();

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

        // 1. Intentar resolver desde jidMap
        if (user.lid && jidMap[user.lid]) {
            resolvedJid = jidMap[user.lid];
            mapped++;
        }
        // 2. Si es un número limpio, formar el JID
        else if (user.id && user.id.length >= 7 && user.id.includes('@s.whatsapp.net')) {
            resolvedJid = user.id;
            mapped++;
        }
        // 3. Si tiene ID numérico limpio
        else if (user.id && user.id.replace(/\D/g, '').length >= 7) {
            const clean = getCleanNumber(user.id);
            resolvedJid = `${clean}@s.whatsapp.net`;
            mapped++;
        }
        // 4. Si tiene LID, intentar extraer el número
        else if (user.lid && user.lid.includes('@lid')) {
            const clean = getCleanNumber(user.lid);
            if (clean.length >= 7) {
                resolvedJid = `${clean}@s.whatsapp.net`;
                mapped++;
            }
        }

        if (resolvedJid) {
            updateStmt.run(resolvedJid, user.id);
            console.log(`  ✅ ${user.name || user.id} → ${resolvedJid}`);
        } else {
            noResolved++;
            console.log(`  ❌ ${user.name || user.id} - No se pudo resolver`);
        }
    }

    console.log(`\n✅ Usuarios mapeados: ${mapped}`);
    console.log(`❌ No pudieron resolverse: ${noResolved}\n`);

    // 4. Verificar resultado
    const after = db.prepare(`
        SELECT COUNT(*) as count 
        FROM users_v2 
        WHERE jid IS NULL OR jid = ''
    `).get();

    const finalDist = db.prepare(`
        SELECT 
            SUM(CASE WHEN jid IS NOT NULL AND jid != '' THEN 1 ELSE 0 END) as con_jid,
            COUNT(*) as total
        FROM users_v2
    `).get();

    console.log('📈 Resultado final:');
    console.log(`   • Con JID: ${finalDist.con_jid}/${finalDist.total}`);
    console.log(`   • Sin JID: ${after.count}`);
    console.log(`   • Progreso: ${Math.round((finalDist.con_jid / finalDist.total) * 100)}%\n`);

    console.log('═'.repeat(60));
    console.log(`✨ ${after.count === 0 ? '✅ TODOS LOS USUARIOS MAPEADOS' : '⚠️  Algunos usuarios aún sin JID'}\n`);

} catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
} finally {
    db.close();
}
