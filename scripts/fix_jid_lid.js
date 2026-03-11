/**
 * Script robusto para corregir usuarios donde JID = LID
 */

const Database = require('better-sqlite3');

const dbPath = './src/database/database.db';
const db = new Database(dbPath);

console.log('=== CORRIGIENDO JID = LID (ROBUSTO) ===\n');

// Obtener todos los usuarios
const users = db.prepare('SELECT jid, lid, name FROM users_v2').all();

let fixed = 0;
let problemCount = 0;

for (const user of users) {
    if (!user.jid || !user.lid) continue;

    // Extraer números
    const jidNum = user.jid.replace('@s.whatsapp.net', '');
    const lidNum = user.lid.replace('@lid', '');

    if (jidNum === lidNum) {
        problemCount++;
        console.log(`Problema #${problemCount}: ${user.name}`);
        console.log(`  JID: ${user.jid}`);
        console.log(`  LID: ${user.lid}`);

        // Corregir: establecer jid = null
        db.prepare('UPDATE users_v2 SET jid = NULL WHERE jid = ?').run(user.jid);
        fixed++;
    }
}

console.log(`\n✓ Corregidos: ${fixed}`);
console.log(`Total con problemas: ${problemCount}`);

// Verificar
const check = db.prepare(`
    SELECT COUNT(*) as c FROM users_v2 
    WHERE jid IS NOT NULL 
    AND lid IS NOT NULL
    AND REPLACE(jid, '@s.whatsapp.net', '') = REPLACE(lid, '@lid', '')
`).get();

console.log(`Restantes: ${check.c}`);

db.close();
console.log('\n=== COMPLETADO ===');
