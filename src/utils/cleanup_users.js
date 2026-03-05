/**
 * Script de Limpieza de Usuarios Duplicados
 * Identifica y corrige registros donde LID === JID (no mapeados correctamente)
 */

const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(process.cwd(), 'src', 'database', 'database.db');
const db = new Database(dbPath);

console.log('🔍 Analizando usuarios con LID === JID...\n');

// Opción 1: Contar problemas
const countProblems = db.prepare(`
    SELECT COUNT(*) as count 
    FROM users_v2 
    WHERE lid IS NOT NULL 
    AND jid IS NOT NULL 
    AND lid = jid
`).get();

console.log(`📊 Total de usuarios con LID === JID: ${countProblems.count}`);

// Opción 2: Ver primeros 10 ejemplos
const examples = db.prepare(`
    SELECT id, lid, jid, name 
    FROM users_v2 
    WHERE lid IS NOT NULL 
    AND jid IS NOT NULL 
    AND lid = jid
    LIMIT 10
`).all();

console.log('\n📋 Primeros 10 ejemplos:\n');
examples.forEach((u, i) => {
    console.log(`${i + 1}. ID: ${u.id}`);
    console.log(`   Nombre: ${u.name}`);
    console.log(`   LID: ${u.lid}`);
    console.log(`   JID: ${u.jid}`);
    console.log('');
});

// Opción 3: LIMPIAR - Poner JID a NULL cuando son iguales
console.log('\n⚙️ LIMPIEZA: Poniendo JID a NULL cuando LID = JID...');

const updateStmt = db.prepare(`
    UPDATE users_v2 
    SET jid = NULL 
    WHERE lid IS NOT NULL 
    AND jid IS NOT NULL 
    AND lid = jid
`);

const result = updateStmt.run();
console.log(`✅ ${result.changes} registros limpios\n`);

// Opción 4: Verificar después
const afterClean = db.prepare(`
    SELECT COUNT(*) as count 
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
