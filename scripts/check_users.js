#!/usr/bin/env node
/**
 * Script para diagnosticar conteo de usuarios
 * Ejecutar: node check_users.js
 */

const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, 'src/database/database.db');

try {
    const db = new Database(dbPath);

    console.log('\n🔍 ANÁLISIS DE CONTEO DE USUARIOS');
    console.log('==================================\n');

    // Total de filas
    const totalRows = db.prepare('SELECT COUNT(*) as count FROM users_v2').get();
    console.log(`📋 Total de FILAS en users_v2: ${totalRows.count}`);

    // Usuarios únicos por JID
    const uniqueJid = db.prepare(
        "SELECT COUNT(DISTINCT jid) as count FROM users_v2 WHERE jid IS NOT NULL AND jid != ''"
    ).get();
    console.log(`🔗 Usuarios ÚNICOS por JID: ${uniqueJid.count}`);

    // Usuarios únicos por LID
    const uniqueLid = db.prepare(
        "SELECT COUNT(DISTINCT lid) as count FROM users_v2 WHERE lid IS NOT NULL AND lid != ''"
    ).get();
    console.log(`📌 Usuarios ÚNICOS por LID: ${uniqueLid.count}`);

    // Usuarios únicos combinados (JID O LID)
    const uniqueCombined = db.prepare(`
        SELECT COUNT(*) as count FROM (
            SELECT DISTINCT COALESCE(jid, lid) as id 
            FROM users_v2 
            WHERE (jid IS NOT NULL AND jid != '') OR (lid IS NOT NULL AND lid != '')
        )
    `).get();
    console.log(`✨ Usuarios ÚNICOS (JID O LID): ${uniqueCombined.count}`);

    console.log('\n📊 DESGLOSE:');

    // Con JID válido
    const withJid = db.prepare(
        "SELECT COUNT(*) as count FROM users_v2 WHERE jid IS NOT NULL AND jid LIKE '%@s.whatsapp.net'"
    ).get();
    console.log(`   • Con JID válido (@s.whatsapp.net): ${withJid.count}`);

    // Con LID pero sin JID
    const withLidNoJid = db.prepare(
        "SELECT COUNT(*) as count FROM users_v2 WHERE lid IS NOT NULL AND (jid IS NULL OR jid = '')"
    ).get();
    console.log(`   • Con LID pero sin JID: ${withLidNoJid.count}`);

    // JIDs duplicados
    const duplicates = db.prepare(`
        SELECT COUNT(*) as count FROM (
            SELECT jid FROM users_v2 
            WHERE jid IS NOT NULL AND jid != ''
            GROUP BY jid HAVING COUNT(*) > 1
        )
    `).get();
    console.log(`   • JIDs duplicados: ${duplicates.count}`);

    console.log('\n✅ RECOMENDACIÓN:');
    
    if (uniqueCombined.count < totalRows.count) {
        const duplicated = totalRows.count - uniqueCombined.count;
        console.log(`   ⚠️  Tienes ${duplicated} filas DUPLICADAS`);
        console.log(`   Ejecuta: node deduplicate_users.js`);
    } else if (duplicates.count > 0) {
        console.log(`   ⚠️  Encontrados ${duplicates.count} JIDs con múltiples registros`);
        console.log(`   Ejecuta: node deduplicate_users.js`);
    } else {
        console.log(`   ✨ Datos limpios, sin duplicados detectados`);
    }

    console.log(`\n📈 RESUMEN FINAL:`);
    console.log(`   Total WhatsApp (para Telegram): ${uniqueCombined.count} usuarios únicos`);
    
    db.close();

} catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
}
