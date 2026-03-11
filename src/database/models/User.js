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
                lid TEXT UNIQUE,
                name TEXT DEFAULT 'Usuario',
                wallet INTEGER DEFAULT 0,
                bank INTEGER DEFAULT 0,
                gems INTEGER DEFAULT 0,
                countMsg INTEGER DEFAULT 0,
                warn INTEGER DEFAULT 0,
                ban INTEGER DEFAULT 0,
                "limit" INTEGER DEFAULT 100,
                cooldowns TEXT DEFAULT '{}',
                lastMsg INTEGER DEFAULT 0,
                lastMerge INTEGER DEFAULT 0
            );
            /*
             * NOTA: sticker_packs y sticker_favorites NO tienen FK a users_v2.
             * La integridad referencial se maneja manualmente en deleteUser() de db.js.
             * Esto evita conflictos con el merge de LID/JID (INSERT OR REPLACE).
             */
            CREATE TABLE IF NOT EXISTS sticker_packs (
                packId TEXT PRIMARY KEY,
                userId TEXT NOT NULL,
                packName TEXT DEFAULT 'Mi Paquete',
                author TEXT DEFAULT 'Bot',
                stickersCount INTEGER DEFAULT 0,
                maxStickers INTEGER DEFAULT 30,
                isActive INTEGER DEFAULT 1,
                createdAt INTEGER DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS sticker_favorites (
                id TEXT PRIMARY KEY,
                userId TEXT NOT NULL,
                packId TEXT NOT NULL,
                stickerBuffer BLOB,
                position INTEGER DEFAULT 0,
                createdAt INTEGER DEFAULT 0
            );
        `);

        // Migraciones para bases de datos existentes
        const existingCols = db.pragma('table_info(users_v2)').map(c => c.name);
        const migrations = [
            { col: 'cooldowns', def: "ALTER TABLE users_v2 ADD COLUMN cooldowns TEXT DEFAULT '{}'" },
            { col: 'lastMsg', def: 'ALTER TABLE users_v2 ADD COLUMN lastMsg INTEGER DEFAULT 0' },
            { col: 'lastMerge', def: 'ALTER TABLE users_v2 ADD COLUMN lastMerge INTEGER DEFAULT 0' },
        ];
        for (const m of migrations) {
            if (!existingCols.includes(m.col)) {
                try {
                    db.exec(m.def);
                } catch (e) {
                    logger.error(`[User] Migration ${m.col} failed: ${e.message}`);
                }
            }
        }
        // Deduplicate LIDs before creating unique index
        try {
            const duplicates = db.prepare(`
                SELECT lid, COUNT(*) as cnt FROM users_v2 
                WHERE lid IS NOT NULL AND lid != '' 
                GROUP BY lid HAVING cnt > 1
            `).all();
            if (duplicates.length > 0) {
                logger.warn(`[User] Found ${duplicates.length} duplicate LIDs, merging...`);
                for (const dup of duplicates) {
                    const users = db.prepare(`
                        SELECT jid, wallet, bank FROM users_v2 WHERE lid = ? 
                        ORDER BY (wallet + bank) DESC
                    `).all(dup.lid);
                    if (users.length > 1) {
                        const primary = users[0];
                        const toDelete = users.slice(1);
                        for (const u of toDelete) {
                            db.prepare('DELETE FROM users_v2 WHERE lid = ? AND jid = ?').run(dup.lid, u.jid);
                            logger.info(`[User] Merged duplicate LID ${dup.lid}: kept ${primary.jid}, removed ${u.jid}`);
                        }
                    }
                }
            }
        } catch (e) {
            logger.error(`[User] Error deduplicating LIDs: ${e.message}`);
        }
        // Índice único en lid (no se puede hacer con ALTER TABLE, solo con índice)
        try {
            const versionStmt = db.prepare('SELECT sqlite_version() as version').get();
            const [major, minor] = versionStmt.version.split('.').map(Number);
            const isVersionOk = major > 3 || (major === 3 && minor >= 31);

            if (isVersionOk) {
                db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_v2_lid ON users_v2(lid) WHERE lid IS NOT NULL AND lid != ''");
            } else {
                try {
                    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_v2_lid_legacy ON users_v2(lid) WHERE lid IS NOT NULL');
                } catch (legacyErr) {
                    logger.error(`[User] CRÍTICO: No se pudo crear índice único en lid (SQLite ${versionStmt.version}). Duplicados de LID pueden ocurrir.`);
                }
            }
        } catch (e) {
            logger.error(`[User] Error creando índice idx_users_v2_lid: ${e.message}`);
        }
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
        // Asegurar que jid tenga un valor (usar lid como fallback si jid es null)
        const finalJid = u.jid || u.lid;
        if (!finalJid) {
            logger.error('[User] upsert: No identifier provided (jid/lid null)');
            return null;
        }

        const stmt = db.prepare(`
            INSERT OR REPLACE INTO users_v2 (jid, lid, name, wallet, bank, gems, countMsg, warn, ban, "limit", cooldowns, lastMsg, lastMerge)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        return stmt.run(
            finalJid,
            u.lid || (finalJid.includes('@lid') ? finalJid : null),
            u.name || 'Usuario',
            u.economy?.wallet || u.wallet || 0,
            u.economy?.bank || u.bank || 0,
            u.economy?.gems || u.gems || 0,
            u.countMsg || 0,
            u.warn || 0,
            u.ban ? 1 : 0,
            u.limit || 100,
            JSON.stringify(u.cooldowns || {}),
            u.lastMsg || Date.now(),
            u.lastMerge || 0
        );
    },

    add(identifier, field, amount) {
        const allowed = ['wallet', 'bank', 'gems', 'countMsg', 'warn', 'limit'];
        if (!allowed.includes(field)) return null;
        try {
            const stmt = db.prepare(`UPDATE users_v2 SET ${field} = ${field} + ? WHERE jid = ? OR lid = ?`);
            return stmt.run(amount, identifier, identifier);
        } catch (e) {
            logger.error(`[User] Error add: ${e.message}`);
            return null;
        }
    },

    /**
     * Fusión automática de usuarios cuando se tienen tanto LID como JID.
     * Resuelve el problema de usuarios duplicados con lid y jid separados.
     */
    upsertUserByLidAndJid(lid, jid, data = {}) {
        if (!lid && !jid) return null;

        if (data && typeof data !== 'object') {
            logger.warn(`[User] upsertUserByLidAndJid: invalid data type, expected object`);
            data = {};
        }

        const sanitizedData = {
            name: (data.name && typeof data.name === 'string') ? data.name.slice(0, 100) : undefined,
            wallet: typeof data.wallet === 'number' && data.wallet >= 0 ? Math.floor(data.wallet) : 0,
            bank: typeof data.bank === 'number' && data.bank >= 0 ? Math.floor(data.bank) : 0,
            gems: typeof data.gems === 'number' && data.gems >= 0 ? Math.floor(data.gems) : 0,
            countMsg: typeof data.countMsg === 'number' && data.countMsg >= 0 ? Math.floor(data.countMsg) : 0,
            warn: typeof data.warn === 'number' && data.warn >= 0 ? Math.floor(data.warn) : 0,
            ban: data.ban ? 1 : 0,
            limit: typeof data.limit === 'number' && data.limit > 0 ? Math.floor(data.limit) : 100,
            cooldowns: data.cooldowns || {},
            lastMsg: data.lastMsg || Date.now()
        };

        try {
            let validJid = jid;
            if (jid && /^\d+$/.test(jid)) {
                validJid = jid + '@s.whatsapp.net';
            } else if (jid && /@lid$/.test(jid)) {
                validJid = null;
            } else if (jid && !jid.includes('@')) {
                validJid = jid + '@s.whatsapp.net';
            }

            let validLid = lid && lid.endsWith('@lid') ? lid : null;

            const doMerge = db.transaction(() => {
                const recentMerge = db.prepare(`
                    SELECT lastMerge FROM users_v2 
                    WHERE ((lid = ? AND lid IS NOT NULL) OR (jid = ? AND jid IS NOT NULL)) 
                    AND lastMerge > ?
                `).get(validLid, validJid, Date.now() - 86400000); // 24 hours

                if (recentMerge) {
                    logger.debug(`[User] Skipping merge - recently merged for lid=${validLid}, jid=${validJid}`);
                    return db.prepare('SELECT * FROM users_v2 WHERE jid = ? OR lid = ?').get(validJid, validLid);
                }

                const userByLid = validLid ? db.prepare('SELECT * FROM users_v2 WHERE lid = ?').get(validLid) : null;
                const userByJid = validJid ? db.prepare('SELECT * FROM users_v2 WHERE jid = ?').get(validJid) : null;

                let merged;

                if (userByLid && userByJid && userByLid.jid && userByJid.jid && userByLid.jid !== userByJid.jid) {
                    // IMPORTANTE: No sobrescribir el JID real con el LID malformado
                    // El JID real siempre tiene más dígitos que el LID malformado
                    // Elegir el JID más largo como el real
                    const lidJidLength = (userByLid.jid || '').split('@')[0].length;
                    const jidJidLength = (userByJid.jid || '').split('@')[0].length;
                    const finalJid = jidJidLength > lidJidLength ? userByJid.jid : userByLid.jid;

                    const mergedWallet = (userByLid.wallet || 0) + (userByJid.wallet || 0);
                    const mergedBank = (userByLid.bank || 0) + (userByJid.bank || 0);
                    const mergedGems = (userByLid.gems || 0) + (userByJid.gems || 0);
                    const mergedCountMsg = (userByLid.countMsg || 0) + (userByJid.countMsg || 0);
                    const mergedLastMsg = Math.max(userByLid.lastMsg || 0, userByJid.lastMsg || 0);

                    logger.info(`[User] Fusión de duplicados: ${userByLid.jid} + ${userByJid.jid} → ${finalJid} | wallet ${userByLid.wallet || 0}+${userByJid.wallet || 0}=${mergedWallet} bank ${userByLid.bank || 0}+${userByJid.bank || 0}=${mergedBank} gems ${userByLid.gems || 0}+${userByJid.gems || 0}=${mergedGems}`);
                    merged = {
                        jid: finalJid,
                        lid: validLid,
                        name: sanitizedData.name || userByJid.name || userByLid.name || 'Usuario',
                        wallet: mergedWallet,
                        bank: mergedBank,
                        gems: mergedGems,
                        countMsg: mergedCountMsg,
                        warn: Math.max(userByLid.warn || 0, userByJid.warn || 0),
                        ban: userByLid.ban || userByJid.ban || 0,
                        limit: Math.max(userByLid.limit || 100, userByJid.limit || 100),
                        cooldowns: userByJid.cooldowns || userByLid.cooldowns || '{}',
                        lastMsg: mergedLastMsg,
                        lastMerge: Date.now()
                    };
                    if (userByLid.jid && userByLid.jid !== validJid && userByLid.jid !== null) {
                        try {
                            // Verificar si hay stickers antes de migrar
                            const stickersExist = db.prepare('SELECT COUNT(*) as cnt FROM sticker_packs WHERE userId = ?').get(userByLid.jid);
                            if (stickersExist && stickersExist.cnt > 0) {
                                db.prepare('UPDATE sticker_packs SET userId = ? WHERE userId = ?').run(validJid, userByLid.jid);
                                db.prepare('UPDATE sticker_favorites SET userId = ? WHERE userId = ?').run(validJid, userByLid.jid);
                                logger.info(`[User] Migrated stickers from ${userByLid.jid} to ${validJid}`);
                            }
                        } catch (e) {
                            // Ignorar error de foreign key - la migración de usuarios es más importante
                            if (!e.message.includes('foreign key mismatch')) {
                                logger.warn(`[User] Error migrating stickers during merge: ${e.message}`);
                            }
                        }
                    }
                    db.prepare('DELETE FROM users_v2 WHERE jid = ?').run(userByLid.jid);
                } else if (userByLid) {
                    // IMPORTANTE: No sobrescribir JID real con LID malformado
                    // Si hay un JID válido en el perfil existente, usarlo
                    const existingJid = userByLid.jid;
                    const existingJidLength = (existingJid || '').split('@')[0].length;
                    const newJidLength = (validJid || '').split('@')[0].length;
                    const finalJid = (existingJid && existingJidLength >= newJidLength) ? existingJid : validJid;

                    merged = {
                        ...userByLid,
                        jid: finalJid,
                        lid: validLid,
                        name: sanitizedData.name || userByLid.name,
                        wallet: Math.max(0, userByLid.wallet || 0),
                        bank: Math.max(0, userByLid.bank || 0),
                        gems: Math.max(0, userByLid.gems || 0),
                        lastMerge: Date.now()
                    };
                } else if (userByJid) {
                    merged = {
                        ...userByJid,
                        lid: validLid || userByJid.lid,
                        name: sanitizedData.name || userByJid.name,
                        wallet: Math.max(0, userByJid.wallet || 0),
                        bank: Math.max(0, userByJid.bank || 0),
                        gems: Math.max(0, userByJid.gems || 0),
                        lastMerge: Date.now()
                    };
                } else {
                    merged = {
                        jid: validJid || null,
                        lid: validLid || null,
                        name: sanitizedData.name || 'Usuario',
                        wallet: sanitizedData.wallet,
                        bank: sanitizedData.bank,
                        gems: sanitizedData.gems,
                        countMsg: sanitizedData.countMsg,
                        warn: sanitizedData.warn,
                        ban: sanitizedData.ban,
                        limit: sanitizedData.limit,
                        cooldowns: JSON.stringify(sanitizedData.cooldowns),
                        lastMsg: sanitizedData.lastMsg,
                        lastMerge: Date.now()
                    };
                }

                if (!merged.jid && !merged.lid) {
                    logger.warn(`[User] upsertUserByLidAndJid: identifiers are null, skipping`);
                } else {
                    const finalJid = merged.jid || merged.lid;
                    const finalLid = merged.lid || (finalJid.includes('@lid') ? finalJid : null);

                    const upsertStmt = db.prepare(`
                        INSERT OR REPLACE INTO users_v2 (jid, lid, name, wallet, bank, gems, countMsg, warn, ban, "limit", cooldowns, lastMsg, lastMerge)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    `);
                    const result = upsertStmt.run(
                        finalJid,
                        finalLid,
                        merged.name || 'Usuario',
                        merged.wallet || 0,
                        merged.bank || 0,
                        merged.gems || 0,
                        merged.countMsg || 0,
                        merged.warn || 0,
                        merged.ban ? 1 : 0,
                        merged.limit || 100,
                        typeof merged.cooldowns === 'string' ? merged.cooldowns : JSON.stringify(merged.cooldowns || {}),
                        merged.lastMsg || Date.now(),
                        merged.lastMerge || Date.now()
                    );
                    if (!result) throw new Error(`[User] upsert falló en transacción de fusión para jid=${finalJid}`);
                }
                return merged;
            });

            return doMerge();
        } catch (e) {
            logger.error(`[User] Error upsertUserByLidAndJid: ${e.message}`);
            return null;
        }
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
