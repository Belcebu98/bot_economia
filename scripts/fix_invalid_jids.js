/**
 * Script para corregir usuarios con JIDs inválidos
 * 
 * Problema: Usuarios que tienen JID = "número@s.whatsapp.net" pero el número es en realidad un LID
 * Solución: Establecer jid = null y mantener solo el LID
 */

const Database = require('better-sqlite3');

const dbPath = './src/database/database.db';
const db = new Database(dbPath);

console.log('=== CORRIGIENDO JIDs INVÁLIDOS ===\n');

// Identificar JIDs que parecen ser LIDs convertidos incorrectamente
// Un JID inválido es cuando el número antes de @s.whatsapp.net tiene 15+ dígitos (como un LID)
const invalidUsers = db.prepare(`
    SELECT jid, lid, name, wallet, bank 
    FROM users_v2 
    WHERE jid LIKE '%@s.whatsapp.net'
    AND length(replace(jid, '@s.whatsapp.net', '')) >= 15
    AND lid IS NOT NULL
    AND lid != ''
`).all();

console.log(`Usuarios con JIDs potencialmente inválidos: ${invalidUsers.length}\n`);

if (invalidUsers.length === 0) {
    console.log('✓ No hay usuarios con JIDs inválidos para corregir');
    db.close();
    process.exit(0);
}

// Mostrar ejemplos
console.log('Ejemplos de JIDs inválidos:');
invalidUsers.slice(0, 5).forEach(u => {
    console.log(`  JID: ${u.jid}`);
    console.log(`  LID: ${u.lid}`);
    console.log(`  Name: ${u.name}`);
    console.log('');
});

// Corregir: establecer jid = null para estos usuarios
const updateStmt = db.prepare(`
    UPDATE users_v2 
    SET jid = NULL 
    WHERE jid LIKE '%@s.whatsapp.net'
    AND length(replace(jid, '@s.whatsapp.net', '')) >= 15
    AND lid IS NOT NULL
    AND lid != ''
`);

const result = updateStmt.run();
console.log(`✓ Corregidos ${result.changes} usuarios`);
console.log('\nAhora estos usuarios tienen:');
console.log('  - jid = null');
console.log('  - lid = valor original');

// Verificar el resultado
const remaining = db.prepare(`
    SELECT COUNT(*) as c FROM users_v2 
    WHERE jid LIKE '%@s.whatsapp.net'
    AND length(replace(jid, '@s.whatsapp.net', '')) >= 15
    AND lid IS NOT NULL
`).get();

console.log(`\nJIDs potencialmente inválidos restantes: ${remaining.c}`);

db.close();
console.log('\n=== COMPLETADO ===');
