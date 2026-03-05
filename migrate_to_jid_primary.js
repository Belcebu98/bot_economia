/**
 * Migración: Cambiar PRIMARY KEY de 'id' a 'jid' en users_v2
 * Elimina redundancia del campo 'id' y usa directamente jid/lid como identificadores
 */

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dbPath = path.join(__dirname, 'src', 'database', 'database.db');
const backupPath = path.join(__dirname, 'src', 'database', 'backups');

if (!fs.existsSync(backupPath)) {
    fs.mkdirSync(backupPath, { recursive: true });
}

// Backup antes de migrar
const backupFile = path.join(backupPath, `database_before_jid_migration_${Date.now()}.db`);
fs.copyFileSync(dbPath, backupFile);
console.log(`✅ Backup creado: ${backupFile}`);

const db = new Database(dbPath);

try {
    console.log('🔄 Iniciando migración...');

    // 1. Crear tabla temporal con nuevo esquema
    db.exec(`
        CREATE TABLE IF NOT EXISTS users_v2_new (
            jid TEXT PRIMARY KEY,
            lid TEXT,
            name TEXT,
            wallet INTEGER DEFAULT 0,
            bank INTEGER DEFAULT 0,
            gems INTEGER DEFAULT 0,
            countMsg INTEGER DEFAULT 0,
            warn INTEGER DEFAULT 0,
            ban BOOLEAN DEFAULT 0,
            "limit" INTEGER DEFAULT 100,
            cooldowns TEXT,
            lastMsg INTEGER
        )
    `);

    // 2. Migrar datos de users_v2 → users_v2_new
    const users = db.prepare('SELECT * FROM users_v2').all();
    console.log(`📊 Migrando ${users.length} usuarios...`);

    const insertStmt = db.prepare(`
        INSERT OR REPLACE INTO users_v2_new (jid, lid, name, wallet, bank, gems, countMsg, warn, ban, "limit", cooldowns, lastMsg)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    let migrated = 0;
    let skipped = 0;

    for (const user of users) {
        // Usar jid como clave primaria (si existe), sino construirlo desde id
        const primaryJid = user.jid || (user.id ? `${user.id}@s.whatsapp.net` : null);
        
        if (!primaryJid) {
            console.warn(`⚠️ Usuario sin jid válido: ${JSON.stringify(user)}`);
            skipped++;
            continue;
        }

        insertStmt.run(
            primaryJid,
            user.lid || null,
            user.name || 'Usuario',
            user.wallet || 0,
            user.bank || 0,
            user.gems || 0,
            user.countMsg || 0,
            user.warn || 0,
            user.ban || 0,
            user.limit || 100,
            user.cooldowns || '{}',
            user.lastMsg || Date.now()
        );
        migrated++;
    }

    console.log(`✅ Migrados: ${migrated} usuarios`);
    if (skipped > 0) console.log(`⚠️ Omitidos: ${skipped} usuarios sin jid`);

    // 3. Eliminar tabla antigua y renombrar la nueva
    db.exec(`DROP TABLE users_v2`);
    db.exec(`ALTER TABLE users_v2_new RENAME TO users_v2`);

    // 4. Recrear tablas de stickers con foreign keys actualizadas
    console.log('🔄 Actualizando tablas de stickers...');

    // Backup temporal de sticker_packs
    db.exec(`
        CREATE TABLE IF NOT EXISTS sticker_packs_backup AS SELECT * FROM sticker_packs
    `);
    db.exec(`DROP TABLE sticker_packs`);
    db.exec(`
        CREATE TABLE sticker_packs (
            packId TEXT PRIMARY KEY,
            userId TEXT NOT NULL,
            packName TEXT NOT NULL,
            author TEXT,
            stickersCount INTEGER DEFAULT 0,
            maxStickers INTEGER DEFAULT 30,
            isActive BOOLEAN DEFAULT 1,
            createdAt INTEGER,
            FOREIGN KEY (userId) REFERENCES users_v2(jid) ON DELETE CASCADE
        )
    `);
    db.exec(`INSERT INTO sticker_packs SELECT * FROM sticker_packs_backup`);
    db.exec(`DROP TABLE sticker_packs_backup`);

    // Backup temporal de sticker_favorites
    db.exec(`
        CREATE TABLE IF NOT EXISTS sticker_favorites_backup AS SELECT * FROM sticker_favorites
    `);
    db.exec(`DROP TABLE sticker_favorites`);
    db.exec(`
        CREATE TABLE sticker_favorites (
            id TEXT PRIMARY KEY,
            userId TEXT NOT NULL,
            packId TEXT,
            stickerBuffer BLOB NOT NULL,
            position INTEGER,
            createdAt INTEGER,
            FOREIGN KEY (userId) REFERENCES users_v2(jid) ON DELETE CASCADE,
            FOREIGN KEY (packId) REFERENCES sticker_packs(packId) ON DELETE CASCADE
        )
    `);
    db.exec(`INSERT INTO sticker_favorites SELECT * FROM sticker_favorites_backup`);
    db.exec(`DROP TABLE sticker_favorites_backup`);

    console.log('✅ Tablas de stickers actualizadas');

    // 5. Verificación final
    const finalCount = db.prepare('SELECT COUNT(*) as count FROM users_v2').get();
    console.log(`\n✅ Migración completada exitosamente`);
    console.log(`📊 Total usuarios en nueva estructura: ${finalCount.count}`);
    console.log(`💾 Backup disponible en: ${backupFile}`);

} catch (error) {
    console.error('❌ Error durante la migración:', error.message);
    console.log('🔄 Restaurando desde backup...');
    
    db.close();
    fs.copyFileSync(backupFile, dbPath);
    console.log('✅ Base de datos restaurada desde backup');
    process.exit(1);
} finally {
    db.close();
}
