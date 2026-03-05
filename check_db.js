const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(process.cwd(), 'src', 'database', 'database.db');
const db = new Database(dbPath);

// Ver tabla users_v2
const info = db.prepare("PRAGMA table_info(users_v2);").all();
console.log('Estructura de users_v2:');
info.forEach(col => {
    console.log('  ', col.name, '(', col.type, ')');
});

// Contar usuarios totales
const count = db.prepare('SELECT COUNT(*) as total FROM users_v2').get();
console.log('\nTotal de usuarios:', count.total);

// Mostrar primeros 3
if (count.total > 0) {
    const users = db.prepare('SELECT * FROM users_v2 LIMIT 3').all();
    console.log('\nPrimeros 3 usuarios:');
    users.forEach(u => {
        console.log('ID:', u.id, '| LID:', u.lid, '| JID:', u.jid, '| Name:', u.name);
    });
}

db.close();
