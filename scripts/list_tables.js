const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, '../src/database/database.db');
const db = new Database(dbPath);

console.log('📋 TABLAS EN LA BD:\n');

try {
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
    
    if (tables.length === 0) {
        console.log('❌ No hay tablas en la BD\n');
    } else {
        tables.forEach(t => {
            const count = db.prepare(`SELECT COUNT(*) as cnt FROM ${t.name}`).get();
            console.log(`   📊 ${t.name}: ${count.cnt} registros`);
        });
    }

} catch (e) {
    console.error('❌ Error:', e.message);
} finally {
    db.close();
}
