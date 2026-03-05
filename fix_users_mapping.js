#!/usr/bin/env node
/**
 * Script de Limpieza de Usuarios No Mapeados
 * Ejecutar en el VPS: node fix_users_mapping.js
 * 
 * Identifica y corrige usuarios donde LID === JID (no mapeados correctamente)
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

    const problematic = db.prepare(`
        SELECT COUNT(*) as count 
        FROM users_v2 
        WHERE lid IS NOT NULL 
        AND jid IS NOT NULL 
        AND lid = jid
    `).get();

    console.log(`⚠️  Usuarios con LID === JID: ${problematic.count}`);

    if (problematic.count === 0) {
        console.log('✅ ¡No hay usuarios problemáticos! La BD está limpia.\n');
        db.close();
        process.exit(0);
    }

    const distribution = db.prepare(`
        SELECT 
            SUM(CASE WHEN lid IS NOT NULL THEN 1 ELSE 0 END) as con_lid,
            SUM(CASE WHEN jid IS NOT NULL THEN 1 ELSE 0 END) as con_jid,
            SUM(CASE WHEN lid IS NOT NULL AND jid IS NOT NULL THEN 1 ELSE 0 END) as con_ambos,
            COUNT(*) as total
        FROM users_v2
    `).get();

    console.log(`\n📈 Distribución:
   • Total usuarios: ${distribution.total}
   • Con LID: ${distribution.con_lid}
   • Con JID: ${distribution.con_jid}
   • Con ambos: ${distribution.con_ambos}\n`);

    // 2. Mostrar ejemplos
    const examples = db.prepare(`
        SELECT id, lid, jid, name, countMsg, countMsg as mensajes
        FROM users_v2 
        WHERE lid IS NOT NULL 
        AND jid IS NOT NULL 
        AND lid = jid
        ORDER BY countMsg DESC
        LIMIT 10
    `).all();

    console.log(`📋 Primeros 10 usuarios sin mapear:\n`);
    examples.forEach((u, i) => {
        console.log(`${i + 1}. ${u.name || '(sin nombre)'} | ID: ${u.id} | Mensajes: ${u.mensajes}`);
    });

    // 3. Confirmar limpieza
    console.log('\n' + '═'.repeat(60));
    console.log('\n⚙️  PROCEDIMIENTO DE LIMPIEZA:');
    console.log('Se pondrá JID = NULL para usuarios donde LID === JID\n');

    // 4. Ejecutar limpieza
    const updateStmt = db.prepare(`
        UPDATE users_v2 
        SET jid = NULL 
        WHERE lid IS NOT NULL 
        AND jid IS NOT NULL 
        AND lid = jid
    `);

    const result = updateStmt.run();
    console.log(`✅ ${result.changes} registros actualizados\n`);

    // 5. Verificar resultado
    const after = db.prepare(`
        SELECT COUNT(*) as count 
        FROM users_v2 
        WHERE lid IS NOT NULL 
        AND jid IS NOT NULL 
        AND lid = jid
    `).get();

    console.log(`📊 Usuarios aún con LID === JID: ${after.count}`);
    console.log(`✨ Estado: ${after.count === 0 ? '✅ PERFECTO - BD limpia' : '⚠️  Aún hay ' + after.count + ' por revisar'}\n`);

    // 6. Mostrar nueva distribución
    const newDistribution = db.prepare(`
        SELECT 
            SUM(CASE WHEN lid IS NOT NULL AND jid IS NULL THEN 1 ELSE 0 END) as solo_lid,
            SUM(CASE WHEN lid IS NULL AND jid IS NOT NULL THEN 1 ELSE 0 END) as solo_jid,
            SUM(CASE WHEN lid IS NOT NULL AND jid IS NOT NULL THEN 1 ELSE 0 END) as con_ambos,
            COUNT(*) as total
        FROM users_v2
    `).get();

    console.log('📈 Nueva distribución:');
    console.log(`   • Solo LID: ${newDistribution.solo_lid}`);
    console.log(`   • Solo JID: ${newDistribution.solo_jid}`);
    console.log(`   • Con ambos: ${newDistribution.con_ambos}`);
    console.log(`   • Total: ${newDistribution.total}\n`);

    console.log('═'.repeat(60));
    console.log('✨ Limpieza completada exitosamente\n');

} catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
} finally {
    db.close();
}
