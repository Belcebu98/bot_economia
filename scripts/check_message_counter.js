const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, '../src/database/database.db');
const db = new Database(dbPath);

console.log('🔍 ANALIZANDO TABLA "data"\n');

try {
    // Ver estructura de la tabla
    const schema = db.prepare("PRAGMA table_info(data)").all();
    console.log('📋 ESTRUCTURA:');
    schema.forEach(col => {
        console.log(`   - ${col.name} (${col.type})`);
    });

    // Ver top usuarios
    const topUsers = db.prepare(`
        SELECT id, name, countMsg FROM data 
        ORDER BY CAST(countMsg as INTEGER) DESC 
        LIMIT 10
    `).all();

    console.log(`\n📊 TOP 10 USUARIOS POR MENSAJES:\n`);
    topUsers.forEach((user, i) => {
        const displayName = user.name || user.id.split('@')[0] || 'Unknown';
        console.log(`${i + 1}. ${displayName}: ${user.countMsg || 0} mensajes`);
    });

    // Estadísticas
    const stats = db.prepare(`
        SELECT 
            COUNT(*) as totalUsers,
            SUM(CAST(countMsg as INTEGER)) as totalMessages,
            AVG(CAST(countMsg as INTEGER)) as avgMessages,
            MAX(CAST(countMsg as INTEGER)) as maxMessages
        FROM data
    `).get();

    console.log(`\n📈 ESTADÍSTICAS GLOBALES:`);
    console.log(`   Total usuarios: ${stats.totalUsers}`);
    console.log(`   Total de mensajes: ${stats.totalMessages || 0}`);
    console.log(`   Promedio por usuario: ${Math.round(stats.avgMessages || 0)}`);
    console.log(`   Máximo: ${stats.maxMessages || 0}`);

    // Ver mi usuario (el primero o buscar por tu número)
    const myData = db.prepare("SELECT * FROM data LIMIT 1").all();
    if (myData.length > 0) {
        console.log(`\n👤 PRIMER USUARIO:`);
        console.log(JSON.stringify(myData[0], null, 2));
    }

} catch (e) {
    console.error('❌ Error:', e.message);
} finally {
    db.close();
}
