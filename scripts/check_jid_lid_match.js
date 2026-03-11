const db = require('better-sqlite3')('./src/database/database.db');

const users = db.prepare('SELECT jid, lid FROM users_v2 WHERE lid IS NOT NULL').all();

let same = 0;
let different = 0;
let noJid = 0;
let examplesSame = [];
let examplesDiff = [];
let examplesNoJid = [];

users.forEach(u => {
    if (!u.jid || !u.jid.includes('@s.whatsapp.net')) {
        noJid++;
        if (examplesNoJid.length < 3) examplesNoJid.push(u);
        return;
    }

    const jidNum = u.jid.replace('@s.whatsapp.net', '');
    const lidNum = u.lid.replace('@lid', '');

    if (jidNum === lidNum) {
        same++;
        if (examplesSame.length < 5) examplesSame.push(u);
    } else {
        different++;
        if (examplesDiff.length < 5) examplesDiff.push(u);
    }
});

console.log('=== COMPARANDO JID vs LID ===\n');
console.log('Total con LID:', users.length);
console.log('Sin JID valido:', noJid);
console.log('Mismo numero (MAL):', same);
console.log('Numeros diferentes (BIEN):', different);
console.log('');

if (examplesDiff.length > 0) {
    console.log('Ejemplos de JID != LID (BIEN):');
    examplesDiff.forEach(e => console.log('  JID:', e.jid, '| LID:', e.lid));
    console.log('');
}

if (examplesSame.length > 0) {
    console.log('Ejemplos de JID = LID (MAL):');
    examplesSame.forEach(e => console.log('  JID:', e.jid, '| LID:', e.lid));
    console.log('');
}

if (examplesNoJid.length > 0) {
    console.log('Ejemplos sin JID valido:');
    examplesNoJid.forEach(e => console.log('  JID:', e.jid, '| LID:', e.lid));
}

db.close();
