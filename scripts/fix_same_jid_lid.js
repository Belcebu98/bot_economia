/**
 * Script para corregir usuarios donde JID = LID (mismo número)
 * Esto ocurre cuando el LID se convirtió incorrectamente a JID
 */

const Database = require('better-sqlite3');

const dbPath = './src/database/database.db';
const db = new Database(dbPath);

console.log('=== CORRIGIENDO JID = LID ===\n');

// Encontrar usuarios donde el número en JID es igual al número en LID
const sameNumberUsers = db.prepare(`
    SELECT jid, lid, name, wallet, bank 
    FROM users_v2 
    WHERE jid IS NOT NULL 
    AND lid IS NOT NULL
    AND jid != ''
    AND lid != ''
    AND replace(jid, '@s.whatsapp.net', '') = replace(lid, '@lid', '')
`).all();

console.log(`Usuarios con JID = LID: ${sameNumberUsers.length}\n`);

if (sameNumberUsers.length === 0) {
    console.log('✓ No hay usuarios con JID = LID');
    db.close();
    process.exit(0);
}

// Mostrar ejemplos
console.log('Ejemplos:');
sameNumberUsers.slice(0, 5).forEach(u => {
    console.log(`  JID: ${u.jid}`);
    console.log(`  LID: ${u.lid}`);
    console.log(`  Name: ${u.name}`);
    console.log('');
});

// Solución: establecer jid = null para estos usuarios
// ya que el LID es el identificador real
const updateStmt = db.prepare(`
    UPDATE users_v2 
    SET jid = NULL 
    WHERE jid IS NOT NULL 
    AND lid IS NOT NULL
    AND jid != ''
    AND lid != ''
    AND replace(jid, '@s.whatsapp.net', '') = replace(lid, '@lid', '')
`);

const result = updateStmt.run();
console.log(`✓ Corregidos ${result.changes} usuarios`);
console.log('\nAhora estos usuarios tienen:');
console.log('  - jid = null');
console.log('  - lid = valor original');

db.close();
console.log('\n=== COMPLETADO ===');
