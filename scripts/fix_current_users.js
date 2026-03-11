/**
 * Corregir usuarios existentes donde JID = LID
 */

const Database = require('better-sqlite3');

const dbPath = './src/database/database.db';
const db = new Database(dbPath);

console.log('=== CORRIENDO USUARIOS EXISTENTES ===\n');

// Usuarios donde JID = LID
const users = db.prepare(`
    SELECT jid, lid, name 
    FROM users_v2 
    WHERE jid IS NOT NULL 
    AND lid IS NOT NULL
    AND replace(jid, '@s.whatsapp.net', '') = replace(lid, '@lid', '')
`).all();

console.log(`Usuarios con JID = LID: ${users.length}\n`);

if (users.length === 0) {
    console.log('✓ No hay usuarios para corregir');
    db.close();
    process.exit(0);
}

// Mostrar ejemplos
users.slice(0, 5).forEach(u => {
    console.log(`  Name: ${u.name}`);
    console.log(`    ANTES: jid=${u.jid}, lid=${u.lid}`);
});

// Corregir: establecer jid = null
const result = db.prepare(`
    UPDATE users_v2 
    SET jid = NULL 
    WHERE jid IS NOT NULL 
    AND lid IS NOT NULL
    AND replace(jid, '@s.whatsapp.net', '') = replace(lid, '@lid', '')
`).run();

console.log(`\n✓ Corregidos ${result.changes} usuarios`);

// Verificar
const remaining = db.prepare(`
    SELECT COUNT(*) as c FROM users_v2 
    WHERE jid IS NOT NULL 
    AND lid IS NOT NULL
    AND replace(jid, '@s.whatsapp.net', '') = replace(lid, '@lid', '')
`).get();

console.log(`Restantes: ${remaining.c}`);

db.close();
console.log('\n=== COMPLETADO ===');
