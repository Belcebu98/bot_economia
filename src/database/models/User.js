const Database = require('better-sqlite3');
const path = require('path');
const logger = require('../../utils/logger');

const dbPath = path.join(process.cwd(), 'src', 'database', 'database.db');
const db = new Database(dbPath);

const User = {
    init() {
        db.exec(`
            CREATE TABLE IF NOT EXISTS users_v2 (
                id TEXT PRIMARY KEY,
                lid TEXT,
                jid TEXT,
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
            );
            CREATE TABLE IF NOT EXISTS sticker_favorites (
                id TEXT PRIMARY KEY,
                userId TEXT NOT NULL,
                stickerBuffer BLOB NOT NULL,
                packname TEXT,
                author TEXT,
                createdAt INTEGER,
                FOREIGN KEY (userId) REFERENCES users_v2(id) ON DELETE CASCADE
            )
        `);
    },

    get(identifier) {
        if (!identifier) return null;
        try {
            // Buscamos por ID (número), LID o JID completo
            const row = db.prepare('SELECT * FROM users_v2 WHERE id = ? OR lid = ? OR jid = ?').get(identifier, identifier, identifier);
            if (!row) return null;

            return {
                id: row.id,
                jid: row.jid,
                lid: row.lid,
                name: row.name,
                ban: Boolean(row.ban),
                warn: row.warn,
                limit: row.limit,
                countMsg: row.countMsg,
                economy: {
                    wallet: row.wallet,
                    bank: row.bank,
                    gems: row.gems
                },
                cooldowns: JSON.parse(row.cooldowns || '{}'),
                lastMsg: row.lastMsg
            };
        } catch (e) {
            logger.error(`[Model User] Error get: ${e.message}`);
            return null;
        }
    },

    upsert(u) {
        const stmt = db.prepare(`
            INSERT OR REPLACE INTO users_v2 (id, lid, jid, name, wallet, bank, gems, countMsg, warn, ban, "limit", cooldowns, lastMsg)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        return stmt.run(
            u.id,
            u.lid || null,
            u.jid || null,
            u.name || 'Usuario',
            u.economy?.wallet || 0,
            u.economy?.bank || 0,
            u.economy?.gems || 0,
            u.countMsg || 0,
            u.warn || 0,
            u.ban ? 1 : 0,
            u.limit || 100,
            JSON.stringify(u.cooldowns || {}),
            u.lastMsg || Date.now()
        );
    },

    add(id, field, amount) {
        const allowed = ['wallet', 'bank', 'gems', 'countMsg', 'warn', 'limit'];
        if (!allowed.includes(field)) return null;
        const stmt = db.prepare(`UPDATE users_v2 SET ${field} = ${field} + ? WHERE id = ? OR lid = ?`);
        return stmt.run(amount, id, id);
    },

    // Favoritos de stickers
    addFavoriteSticker(userId, stickerBuffer, packname, author) {
        const id = `fav_${userId}_${Date.now()}`;
        const stmt = db.prepare(`
            INSERT INTO sticker_favorites (id, userId, stickerBuffer, packname, author, createdAt)
            VALUES (?, ?, ?, ?, ?, ?)
        `);
        return stmt.run(id, userId, stickerBuffer, packname || 'Sin nombre', author || 'Bot', Date.now());
    },

    getFavoriteStickersList(userId) {
        try {
            const rows = db.prepare(`
                SELECT id, packname, author, createdAt 
                FROM sticker_favorites 
                WHERE userId = ? 
                ORDER BY createdAt DESC
            `).all(userId);
            return rows || [];
        } catch (e) {
            logger.error(`[User] Error getFavoriteStickersList: ${e.message}`);
            return [];
        }
    },

    getFavoriteStickerBuffer(favId) {
        try {
            const row = db.prepare(`SELECT stickerBuffer FROM sticker_favorites WHERE id = ?`).get(favId);
            return row?.stickerBuffer || null;
        } catch (e) {
            logger.error(`[User] Error getFavoriteStickerBuffer: ${e.message}`);
            return null;
        }
    },

    deleteFavoriteStickerById(favId) {
        try {
            const stmt = db.prepare(`DELETE FROM sticker_favorites WHERE id = ?`);
            return stmt.run(favId);
        } catch (e) {
            logger.error(`[User] Error deleteFavoriteStickerById: ${e.message}`);
            return null;
        }
    }
};

module.exports = User;
