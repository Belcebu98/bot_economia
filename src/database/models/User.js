const Database = require('better-sqlite3');
const path = require('path');
const logger = require('../../utils/logger');

const dbPath = path.join(process.cwd(), 'src', 'database', 'database.db');
const db = new Database(dbPath);

const User = {
    init() {
        db.exec(`
            CREATE TABLE IF NOT EXISTS users_v2 (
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
            );
            CREATE TABLE IF NOT EXISTS sticker_packs (
                packId TEXT PRIMARY KEY,
                userId TEXT NOT NULL,
                packName TEXT NOT NULL,
                author TEXT,
                stickersCount INTEGER DEFAULT 0,
                maxStickers INTEGER DEFAULT 30,
                isActive BOOLEAN DEFAULT 1,
                createdAt INTEGER,
                FOREIGN KEY (userId) REFERENCES users_v2(jid) ON DELETE CASCADE
            );
            CREATE TABLE IF NOT EXISTS sticker_favorites (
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
    },

    get(identifier) {
        if (!identifier) return null;
        try {
            // Buscamos por JID o LID
            const row = db.prepare('SELECT * FROM users_v2 WHERE jid = ? OR lid = ?').get(identifier, identifier);
            if (!row) return null;

            return {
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
            INSERT OR REPLACE INTO users_v2 (jid, lid, name, wallet, bank, gems, countMsg, warn, ban, "limit", cooldowns, lastMsg)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        return stmt.run(
            u.jid,
            u.lid || null,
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

    add(identifier, field, amount) {
        const allowed = ['wallet', 'bank', 'gems', 'countMsg', 'warn', 'limit'];
        if (!allowed.includes(field)) return null;
        const stmt = db.prepare(`UPDATE users_v2 SET ${field} = ${field} + ? WHERE jid = ? OR lid = ?`);
        return stmt.run(amount, identifier, identifier);
    },

    // Sistema de Paquetes de Stickers (máximo 30 por paquete)
    getOrCreateStickerPack(userId, packname, author) {
        try {
            // Buscar pack activo del usuario con espacio disponible
            const activePack = db.prepare(`
                SELECT packId, stickersCount, packName, author
                FROM sticker_packs 
                WHERE userId = ? AND isActive = 1 AND stickersCount < maxStickers
                ORDER BY createdAt DESC
                LIMIT 1
            `).get(userId);

            if (activePack) return activePack;

            // Crear nuevo pack si no existe o está lleno
            const packId = `pack_${userId}_${Date.now()}`;
            const stmt = db.prepare(`
                INSERT INTO sticker_packs (packId, userId, packName, author, stickersCount, isActive, createdAt)
                VALUES (?, ?, ?, ?, 0, 1, ?)
            `);
            stmt.run(packId, userId, packname || 'Mi Paquete', author || 'Bot', Date.now());
            return { packId, stickersCount: 0, packName: packname, author };
        } catch (e) {
            logger.error(`[User] Error getOrCreateStickerPack: ${e.message}`);
            return null;
        }
    },

    addFavoriteSticker(userId, stickerBuffer, packname, author) {
        try {
            const pack = this.getOrCreateStickerPack(userId, packname, author);
            if (!pack) return null;

            // Si el pack está lleno (30 stickers), crear uno nuevo
            if (pack.stickersCount >= 30) {
                // Marcar el pack anterior como inactivo
                const updateStmt = db.prepare(`UPDATE sticker_packs SET isActive = 0 WHERE packId = ?`);
                updateStmt.run(pack.packId);
                // Obtener o crear un nuevo pack
                const newPack = this.getOrCreateStickerPack(userId, packname, author);
                if (!newPack) return null;
                pack.packId = newPack.packId;
                pack.stickersCount = 0;
            }

            const id = `fav_${userId}_${Date.now()}`;
            const position = pack.stickersCount + 1;

            const stmt = db.prepare(`
                INSERT INTO sticker_favorites (id, userId, packId, stickerBuffer, position, createdAt)
                VALUES (?, ?, ?, ?, ?, ?)
            `);
            stmt.run(id, userId, pack.packId, stickerBuffer, position, Date.now());

            // Actualizar contador de stickers en el pack
            const updateCountStmt = db.prepare(`UPDATE sticker_packs SET stickersCount = stickersCount + 1 WHERE packId = ?`);
            updateCountStmt.run(pack.packId);

            return { id, packId: pack.packId, position };
        } catch (e) {
            logger.error(`[User] Error addFavoriteSticker: ${e.message}`);
            return null;
        }
    },

    getStickerPacks(userId) {
        try {
            const rows = db.prepare(`
                SELECT packId, packName, author, stickersCount, maxStickers, isActive, createdAt
                FROM sticker_packs
                WHERE userId = ?
                ORDER BY createdAt DESC
            `).all(userId);
            return rows || [];
        } catch (e) {
            logger.error(`[User] Error getStickerPacks: ${e.message}`);
            return [];
        }
    },

    getFavoriteStickersList(userId) {
        try {
            const rows = db.prepare(`
                SELECT id, packId, position, createdAt 
                FROM sticker_favorites 
                WHERE userId = ? 
                ORDER BY packId DESC, position ASC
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
            // Obtener el packId antes de eliminar
            const fav = db.prepare(`SELECT packId FROM sticker_favorites WHERE id = ?`).get(favId);

            const stmt = db.prepare(`DELETE FROM sticker_favorites WHERE id = ?`);
            const result = stmt.run(favId);

            // Actualizar contador del pack
            if (fav?.packId) {
                const updateStmt = db.prepare(`UPDATE sticker_packs SET stickersCount = stickersCount - 1 WHERE packId = ?`);
                updateStmt.run(fav.packId);
            }

            return result;
        } catch (e) {
            logger.error(`[User] Error deleteFavoriteStickerById: ${e.message}`);
            return null;
        }
    },

    /**
     * Obtiene el ranking de riqueza.
     * @param {number} limit 
     * @param {Array} filterJids - Lista de JIDs/LIDs para filtrar (opcional)
     */
    getTop(limit = 10, filterJids = null) {
        try {
            let query = 'SELECT * FROM users_v2';
            let params = [];

            if (Array.isArray(filterJids) && filterJids.length > 0) {
                const placeholders = filterJids.map(() => '?').join(',');
                query += ` WHERE jid IN (${placeholders}) OR lid IN (${placeholders})`;
                params = [...filterJids, ...filterJids];
            }

            query += ' ORDER BY (wallet + bank) DESC LIMIT ?';
            params.push(limit);

            const rows = db.prepare(query).all(...params);
            return rows.map(row => ({
                jid: row.jid,
                lid: row.lid,
                name: row.name,
                economy: {
                    wallet: row.wallet,
                    bank: row.bank,
                    gems: row.gems
                }
            }));
        } catch (e) {
            logger.error(`[User] Error getTop: ${e.message}`);
            return [];
        }
    }
};

module.exports = User;
