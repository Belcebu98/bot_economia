/**
 * Debug: Ver qué está pasando con los usuarios JID = LID
 */

const Database = require('better-sqlite3');

const dbPath = './src/database/database.db';
const db = new Database(dbPath);

// Ver los primeros 5 usuarios con mismo número
const users = db.prepare(`
    SELECT jid, lid, name, length(replace(jid, '@s.whatsapp.net', '')) as jid_len, 
           length(replace(lid, '@lid', '')) as lid_len
    FROM users_v2 
    WHERE jid IS NOT NULL 
    AND lid IS NOT NULL
    AND jid != ''
    AND lid != ''
    AND replace(jid, '@s.whatsapp.net', '') = replace(lid, '@lid', '')
    LIMIT 5
`).all();

console.log('Usuarios con JID = LID:');
users.forEach(u => {
    console.log('---');
    console.log('jid:', JSON.stringify(u.jid));
    console.log('lid:', JSON.stringify(u.lid));
    console.log('jid_len:', u.jid_len);
    console.log('lid_len:', u.lid_len);
    console.log('name:', u.name);
});

db.close();
