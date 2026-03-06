#!/usr/bin/env node
/**
 * Script para limpiar usuarios duplicados
 * Ejecutar: node deduplicate_users.js
 */

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dbPath = path.join(__dirname, 'src/database/database.db');
const backupDir = path.join(__dirname, 'src/database/backups');

try {
    // Crear backup
    if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir, { recursive: true });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = path.join(backupDir, `database_dedup_${timestamp}.db`);
    fs.copyFileSync(dbPath, backupPath);
    
    console.log('\n🧹 LIMPIEZA DE USUARIOS DUPLICADOS');
    console.log('===================================\n');
    console.log(`✅ Backup creado: ${backupPath}\n`);

    const db = new Database(dbPath);

    // Encontrar JIDs duplicados
    const dupes = db.prepare(`
        SELECT jid, COUNT(*) as count FROM users_v2 
        WHERE jid IS NOT NULL AND jid != ''
        GROUP BY jid HAVING COUNT(*) > 1
    `).all();

    if (dupes.length === 0) {
        console.log('✨ No hay JIDs duplicados');
        db.close();
        process.exit(0);
    }

    console.log(`🔍 JIDs duplicados encontrados: ${dupes.length}`);
    dupes.forEach(d => {
        console.log(`   • ${d.jid}: ${d.count} registros`);
    });
    console.log('');

    // Estrategia: Mantener el registro con más mensajes (más activo)
    console.log('🔄 Deduplicando... (manteniendo el usuario más activo)\n');

    db.exec('BEGIN TRANSACTION;');

    // Crear tabla limpia
    db.exec(`
        CREATE TABLE users_v2_clean AS
        SELECT u1.*
        FROM users_v2 u1
        WHERE u1.id IN (
            -- Para cada JID, mantener el registro con más mensajes
            SELECT id FROM (
                SELECT id, ROW_NUMBER() OVER (PARTITION BY jid ORDER BY countMsg DESC) as rn
                FROM users_v2
                WHERE jid IS NOT NULL AND jid != ''
            )
            WHERE rn = 1
        )
        -- Incluir también usuarios sin JID
        UNION ALL
        SELECT *
        FROM users_v2
        WHERE jid IS NULL OR jid = '';
    `);

    const cleanCount = db.prepare('SELECT COUNT(*) as count FROM users_v2_clean').get();
    console.log(`   ✅ Registros limpios preparados: ${cleanCount.count}`);

    // Renombrar tablas
    db.exec('ALTER TABLE users_v2 RENAME TO users_v2_old;');
    db.exec('ALTER TABLE users_v2_clean RENAME TO users_v2;');

    // Recrear indices
    db.exec(`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_users_jid ON users_v2(jid);
        CREATE UNIQUE INDEX IF NOT EXISTS idx_users_lid ON users_v2(lid);
    `);

    db.exec('COMMIT;');

    console.log(`   ✅ Tabla original reemplazada\n`);

    // Estadísticas finales
    console.log('📊 RESULTADO FINAL:');
    
    const finalTotal = db.prepare('SELECT COUNT(*) as count FROM users_v2').get();
    const finalUnique = db.prepare(`
        SELECT COUNT(*) as count FROM (
            SELECT DISTINCT COALESCE(jid, lid) as id 
            FROM users_v2 
            WHERE (jid IS NOT NULL AND jid != '') OR (lid IS NOT NULL AND lid != '')
        )
    `).get();

    console.log(`   📋 Total de registros: ${finalTotal.count}`);
    console.log(`   ✨ Usuarios únicos: ${finalUnique.count}`);
    console.log(`   🗑️  Eliminados: ${dupes.reduce((s, d) => s + (d.count - 1), 0)} duplicados\n`);

    // Verificar resultados
    const stillDupes = db.prepare(`
        SELECT COUNT(*) as count FROM (
            SELECT jid FROM users_v2 
            WHERE jid IS NOT NULL AND jid != ''
            GROUP BY jid HAVING COUNT(*) > 1
        )
    `).get();

    if (stillDupes.count === 0) {
        console.log('✅ ¡Deduplicación completada correctamente!');
    } else {
        console.log(`⚠️  Aún hay ${stillDupes.count} JIDs duplicados`);
    }

    db.close();
    console.log('');

} catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
}
