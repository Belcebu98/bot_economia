/**
 * Script para verificar la salud de la base de datos de usuarios
 */

const Database = require('better-sqlite3');

function main() {
    const dbPath = './src/database/database.db';
    const db = new Database(dbPath);

    console.log('=== VERIFICACIÓN DE SALUD DE LA DB ===\n');

    // 1. Usuarios con JID en formato LID (incorrecto)
    const lidAsJid = db.prepare(`
        SELECT COUNT(*) as cnt FROM users_v2 WHERE jid LIKE '%@lid'
    `).get();
    console.log(`1. Usuarios con JID en formato LID: ${lidAsJid.cnt}`);

    // 2. Usuarios sin JID ni LID
    const noIds = db.prepare(`
        SELECT COUNT(*) as cnt FROM users_v2 WHERE (jid IS NULL OR jid = '') AND (lid IS NULL OR lid = '')
    `).get();
    console.log(`2. Usuarios sin JID ni LID: ${noIds.cnt}`);

    // 3. Usuarios con JID válido
    const validJid = db.prepare(`
        SELECT COUNT(*) as cnt FROM users_v2 WHERE jid LIKE '%@s.whatsapp.net'
    `).get();
    console.log(`3. Usuarios con JID válido: ${validJid.cnt}`);

    // 4. Usuarios solo con LID
    const onlyLid = db.prepare(`
        SELECT COUNT(*) as cnt FROM users_v2 WHERE (jid IS NULL OR jid = '') AND lid LIKE '%@lid'
    `).get();
    console.log(`4. Usuarios solo con LID: ${onlyLid.cnt}`);

    // 5. Posibles duplicados (mismo LID pero diferentes JIDs)
    const duplicates = db.prepare(`
        SELECT lid, COUNT(*) as cnt FROM users_v2 
        WHERE lid IS NOT NULL AND lid != ''
        GROUP BY lid HAVING cnt > 1
    `).all();
    console.log(`5. LIDs duplicados: ${duplicates.length}`);

    // 6. Total de usuarios
    const total = db.prepare(`SELECT COUNT(*) as cnt FROM users_v2`).get();
    console.log(`\nTotal de usuarios: ${total.cnt}`);

    // Resumen
    console.log('\n=== RESUMEN ===');
    if (lidAsJid.cnt === 0 && duplicates.length === 0) {
        console.log('✅ Base de datos saludable');
    } else {
        console.log('⚠️ Hay problemas que necesitan atención');
    }

    db.close();
}

if (require.main === module) {
    main();
}

module.exports = { main };
