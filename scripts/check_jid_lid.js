const db = require('better-sqlite3')('./src/database/database.db');

const total = db.prepare('SELECT COUNT(*) as c FROM users_v2').get().c;
const badJid = db.prepare("SELECT COUNT(*) as c FROM users_v2 WHERE jid NOT LIKE '%@s.whatsapp.net'").get().c;
const noLid = db.prepare("SELECT COUNT(*) as c FROM users_v2 WHERE lid IS NULL OR lid = ''").get().c;
const badLid = db.prepare("SELECT COUNT(*) as c FROM users_v2 WHERE lid IS NOT NULL AND lid != '' AND lid NOT LIKE '%@lid'").get().c;

console.log('=== VERIFICACIÓN DE BASE DE DATOS ===\n');
console.log('Total usuarios:', total);
console.log('');
console.log('JID (teléfono):');
console.log('  ✅ Correctos:', total - badJid);
console.log('  ❌ Incorrectos:', badJid);
console.log('');
console.log('LID (ID interno):');
console.log('  ✅ Correctos:', total - noLid - badLid);
console.log('  ❌ Sin LID:', noLid);
console.log('  ❌ Incorrectos:', badLid);

if (badJid > 0) {
    console.log('\nEjemplos de JID incorrectos:');
    const examples = db.prepare("SELECT jid FROM users_v2 WHERE jid NOT LIKE '%@s.whatsapp.net' LIMIT 5").all();
    examples.forEach(u => console.log('  -', u.jid));
}

if (badLid > 0) {
    console.log('\nEjemplos de LID incorrectos:');
    const examples = db.prepare("SELECT lid FROM users_v2 WHERE lid IS NOT NULL AND lid != '' AND lid NOT LIKE '%@lid' LIMIT 5").all();
    examples.forEach(u => console.log('  -', u.lid));
}

db.close();
