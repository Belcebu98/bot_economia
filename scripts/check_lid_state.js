const db = require('better-sqlite3')('./src/database/database.db');

// Contar usuarios con JID en formato LID
const lidUsers = db.prepare("SELECT COUNT(*) as count FROM users_v2 WHERE jid LIKE '%@lid'").get();
console.log('Usuarios con JID en formato LID:', lidUsers.count);

// Ver si existe jidMap
const jidMapExists = db.prepare("SELECT COUNT(*) as count FROM data WHERE section = 'jidMap'").get();
console.log('jidMap existe:', jidMapExists.count > 0 ? 'Sí' : 'No');

// Mostrar algunos ejemplos
if (lidUsers.count > 0) {
    console.log('\nEjemplos de usuarios con JID LID:');
    const examples = db.prepare("SELECT jid, lid, name FROM users_v2 WHERE jid LIKE '%@lid' LIMIT 5").all();
    examples.forEach(u => console.log(`  ${u.jid} | ${u.lid} | ${u.name}`));
}

db.close();
