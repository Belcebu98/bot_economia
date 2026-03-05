/**
 * Script de Limpieza de Usuarios Duplicados
 * OBSOLETO: Este script ya no es necesario después de la migración a jid como PRIMARY KEY
 * La nueva estructura elimina la redundancia de id/jid/lid
 */

const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(process.cwd(), 'src', 'database', 'database.db');
const db = new Database(dbPath);

console.log('🔍 Analizando estado de la base de datos...\n');

// Verificar estructura actual
const tableInfo = db.prepare(`PRAGMA table_info(users_v2)`).all();
console.log('📋 Estructura de users_v2:');
tableInfo.forEach(col => {
    console.log(`  - ${col.name} (${col.type}) ${col.pk ? '[PRIMARY KEY]' : ''}`);
});

// Contar usuarios
const totalUsers = db.prepare(`SELECT COUNT(*) as count FROM users_v2`).get();
console.log(`\n📊 Total de usuarios: ${totalUsers.count}`);

// Usuarios con JID
const withJid = db.prepare(`SELECT COUNT(*) as count FROM users_v2 WHERE jid IS NOT NULL`).get();
console.log(`✅ Con JID: ${withJid.count}`);

// Usuarios con LID
const withLid = db.prepare(`SELECT COUNT(*) as count FROM users_v2 WHERE lid IS NOT NULL`).get();
console.log(`🔗 Con LID: ${withLid.count}`);

// Ver primeros 10 ejemplos
const examples = db.prepare(`
    SELECT jid, lid, name 
    FROM users_v2 
    LIMIT 10
`).all();

console.log('\n📋 Primeros 10 usuarios:\n');
examples.forEach((u, i) => {
    console.log(`${i + 1}. Nombre: ${u.name}`);
    console.log(`   JID: ${u.jid}`);
    console.log(`   LID: ${u.lid || '(ninguno)'}`);
    console.log('');
}); 
    FROM users_v2 
    WHERE lid IS NOT NULL 
    AND jid IS NOT NULL 
    AND lid = jid
`).get();

console.log(`📊 Usuarios aún con LID === JID después de limpiar: ${afterClean.count}`);

// Opción 5: Ver distribución actual
const distribution = db.prepare(`
    SELECT 
        SUM(CASE WHEN lid IS NOT NULL THEN 1 ELSE 0 END) as con_lid,
        SUM(CASE WHEN jid IS NOT NULL THEN 1 ELSE 0 END) as con_jid,
        SUM(CASE WHEN lid IS NOT NULL AND jid IS NOT NULL THEN 1 ELSE 0 END) as con_ambos,
        COUNT(*) as total
    FROM users_v2
`).get();

console.log('\n📈 Distribución actual:');
console.log(`   Con LID: ${distribution.con_lid}`);
console.log(`   Con JID: ${distribution.con_jid}`);
console.log(`   Con ambos: ${distribution.con_ambos}`);
console.log(`   Total usuarios: ${distribution.total}`);

db.close();
console.log('\n✨ Limpieza completada');
