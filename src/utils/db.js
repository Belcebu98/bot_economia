const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const logger = require('./logger');

// Modelos (Tablas Estructurales)
const User = require('../database/models/User');
const Group = require('../database/models/Group');

/**
 * Limpia un JID o número para obtener solo los dígitos.
 */
function getCleanNumber(jid) {
    if (!jid) return '';
    const raw = typeof jid === 'object' ? (jid.id || jid.lid || jid.jid || '') : jid.toString();
    // Retornar solo la parte del ID antes del @, sin :xx
    // No usamos replace(/\D/g, '') aquí porque los LIDs tienen letras
    const idPart = raw.split('@')[0].split(':')[0];
    return idPart;
}

/**
 * Formatea un número o JID a un formato legible por humanos.
 */
function formatPhoneNumber(jid) {
    const num = getCleanNumber(jid);
    if (!num) return 'Desconocido';
    return `+${num}`;
}

// --- 📂 CONFIGURACIÓN ---
const basePath = path.join(process.cwd(), 'src', 'database');
if (!fs.existsSync(basePath)) fs.mkdirSync(basePath, { recursive: true });

const dbPath = path.join(basePath, 'database.db');
const db = new Database(dbPath);

// --- 🧠 RAM CACHE (FAST-ACCESS) ---
const groupCache = new Map();
const statsBuffer = new Map(); // Para batch updates de countMsg de usuarios
const groupStatsBuffer = new Map(); // Para batch updates de stats de grupos (diario)

/**
 * Motor de Base de Datos Profesional (SQLite con Esquema Estructural)
 * Optimizado para Latencia Cero mediante RAM-First Caching.
 */
class LowDatabase {
    constructor() {
        this.initDatabase();
    }

    initDatabase() {
        try {
            User.init();
            Group.init();
            db.exec(`CREATE TABLE IF NOT EXISTS data (section TEXT PRIMARY KEY, content TEXT NOT NULL)`);
            
            // Tabla para mapeo permanente de identidades (LID <-> JID)
            // Recomendado por Baileys v7 para persistencia de identidades
            db.exec(`
                CREATE TABLE IF NOT EXISTS identity_map (
                    lid TEXT PRIMARY KEY,
                    jid TEXT UNIQUE,
                    updatedAt INTEGER
                )
            `);

            // Tabla para caché de medios (Audios y Videos)
            db.exec(`
                CREATE TABLE IF NOT EXISTS media_cache (
                    id TEXT PRIMARY KEY,
                    localPath TEXT NOT NULL,
                    title TEXT,
                    views TEXT,
                    duration TEXT,
                    thumbnail TEXT,
                    url TEXT,
                    fileSize INTEGER,
                    createdAt INTEGER
                )
            `);
        } catch (e) {
            logger.error('Error inicializando SQLite:', e.message);
        }
    }

    start() {
        global.db = { settings: {}, users: {} };

        // 1. Cargar jidMap (RAM initialization)
        global.db.jidMap = {};
        const rowMap = db.prepare('SELECT content FROM data WHERE section = ?').get('jidMap');
        if (rowMap) {
            try {
                global.db.jidMap = JSON.parse(rowMap.content);
            } catch (e) { logger.warn('Error parseando jidMap:', e.message); }
        }

        // 2. Cargar settings
        const rowSett = db.prepare('SELECT content FROM data WHERE section = ?').get('settings');
        if (rowSett) {
            try { global.db.settings = JSON.parse(rowSett.content); }
            catch (e) { logger.warn('Error parseando settings:', e.message); }
        }

        // 3. Pre-cargar todos los grupos en RAM para latencia CERO
        try {
            const groups = db.prepare('SELECT * FROM groups_v2').all();
            for (const g of groups) {
                groupCache.set(g.id, {
                    id: g.id,
                    name: g.name,
                    description: g.description || '',
                    antigp: Boolean(g.antigp),
                    antilink: Boolean(g.antilink),
                    antiviewonce: Boolean(g.antiviewonce),
                    forceviewonce: Boolean(g.forceviewonce),
                    botEnabled: Boolean(g.botEnabled),
                    onlyAdmins: Boolean(g.onlyAdmins),
                    maxWarns: g.maxWarns,
                    mutedUsers: JSON.parse(g.mutedUsers || '[]'),
                    warns: JSON.parse(g.warns || '{}')
                });
            }
            logger.info(`[DB] ${groupCache.size} grupos cargados en RAM.`);
        } catch (e) {
            logger.error(`Error cargando grupos en RAM: ${e.message}`);
        }

        // 4. Cache de usuarios calientes (Hot cache)
        try {
            const rows = db.prepare('SELECT * FROM users_v2 ORDER BY lastMsg DESC LIMIT 500').all();
            for (const row of rows) {
                const key = row.lid || row.jid; // Usar lid o jid como clave
                global.db.users[key] = {
                    jid: row.jid,
                    lid: row.lid,
                    name: row.name,
                    ban: Boolean(row.ban),
                    warn: row.warn,
                    limit: row.limit,
                    countMsg: row.countMsg,
                    economy: {
                        wallet: row.wallet || 0,
                        bank: row.bank || 0,
                        gems: row.gems || 0
                    },
                    cooldowns: JSON.parse(row.cooldowns || '{}'),
                    lastMsg: row.lastMsg || Date.now()
                };
            }
            logger.info(`[DB] ${Object.keys(global.db.users).length} usuarios calientes en RAM.`);
        } catch (e) {
            logger.error(`Error cargando cache users: ${e.message}`);
        }

        // ---  SISTEMA DE PERSISTENCIA EN SEGUNDO PLANO ---
        setInterval(() => {
            this.flushToDisk();
            // Cleanup _mergedLids Map to prevent memory leak (remove entries older than 5 minutes)
            if (global.db && global.db._mergedLids && global.db._mergedLids instanceof Map) {
                const now = Date.now();
                for (const [lid, timestamp] of global.db._mergedLids) {
                    if (now - timestamp > 300000) {
                        global.db._mergedLids.delete(lid);
                    }
                }
            }
            // Cleanup jidMap to prevent memory leak (limit to 10000 entries)
            if (global.db && global.db.jidMap && typeof global.db.jidMap === 'object') {
                const entries = Object.keys(global.db.jidMap);
                if (entries.length > 10000) {
                    // Keep only the most recent 5000 entries
                    const toDelete = entries.slice(0, entries.length - 5000);
                    for (const key of toDelete) {
                        delete global.db.jidMap[key];
                    }
                    logger.debug(`[DB] Cleaned up ${toDelete.length} old jidMap entries`);
                }
            }
        }, 60000); // Guardado cada 60s para optimizar IO
    }

    flushToDisk() {
        try {
            // Persistir jidMap
            const jidObj = (global.db && global.db.jidMap && typeof global.db.jidMap === 'object')
                ? global.db.jidMap
                : {};
            db.prepare('INSERT OR REPLACE INTO data (section, content) VALUES (?, ?)').run('jidMap', JSON.stringify(jidObj));

            // Persistir settings
            db.prepare('INSERT OR REPLACE INTO data (section, content) VALUES (?, ?)').run('settings', JSON.stringify(global.db.settings));

            // Persistir cambios en usuarios del Hot cache
            const users = Object.values(global.db.users || {}).filter(Boolean);
            if (users.length > 0) {
                const tx = db.transaction((rows) => {
                    for (const user of rows) User.upsert(user);
                });
                tx(users);
            }

            // Persistir estadísticas en lote (StatsBuffer) - Muy eficiente
            if (statsBuffer.size > 0) {
                const batch = [...statsBuffer.entries()];
                statsBuffer.clear();
                const txStats = db.transaction((items) => {
                    for (const [jid, stats] of items) {
                        const u = User.get(jid); // Traemos de DB por si no está en hot cache
                        if (u) {
                            u.countMsg += stats.count;
                            u.lastMsg = Math.max(u.lastMsg, stats.last);
                            if (stats.name) u.name = stats.name;
                            User.upsert(u);
                        }
                    }
                });
                txStats(batch);
            }
            // Persistir estadísticas de grupo
            if (groupStatsBuffer.size > 0) {
                logger.info(`[DB Flush] Persistiendo estadísticas de ${groupStatsBuffer.size} grupos.`);
                const batchGroup = [...groupStatsBuffer.entries()];
                groupStatsBuffer.clear();
                const txGroup = db.transaction((items) => {
                    const stmt = db.prepare(`
                        INSERT INTO group_stats (groupId, date, messages, commands)
                        VALUES (?, ?, ?, ?)
                        ON CONFLICT(groupId, date) DO UPDATE SET
                        messages = messages + excluded.messages,
                        commands = commands + excluded.commands
                    `);
                    for (const [key, stats] of items) {
                        const [groupId, date] = key.split('|');
                        stmt.run(groupId, date, stats.messages, stats.commands);
                    }
                });
                txGroup(batchGroup);
            }
        } catch (e) {
            logger.error('[DB Flush Error]:', e.message);
        }
    }
}

// Iniciar Motor Único
const motor = new LowDatabase();
motor.start();

// --- 🛠️ API PÚBLICA (EXPORTACIONES) ---

function resolveJid(jid) {
    if (!jid) return null;
    const raw = jid.toString();
    
    // Si ya tiene dominio, procesarlo
    if (raw.includes('@')) {
        const [id, domain] = raw.split('@');
        const cleanId = id.split(':')[0];
        const full = `${cleanId}@${domain}`;

        if (domain === 's.whatsapp.net') return full;
        if (domain === 'lid') {
            // 1. Check RAM Cache
            const cached = global.db?.jidMap?.[full];
            if (cached && cached.endsWith('@s.whatsapp.net')) return cached;

            // 2. Check identity_map Table
            try {
                const row = db.prepare('SELECT jid FROM identity_map WHERE lid = ?').get(full);
                if (row?.jid) {
                    if (!global.db.jidMap) global.db.jidMap = {};
                    global.db.jidMap[full] = row.jid;
                    return row.jid;
                }
            } catch (e) {
                logger.error(`[DB] Error resolviendo LID en DB: ${e.message}`);
            }

            // 3. Check users_v2 Table (Legacy/Alternate)
            try {
                const userRow = db.prepare('SELECT jid FROM users_v2 WHERE lid = ? AND jid LIKE "%@s.whatsapp.net"').get(full);
                if (userRow?.jid) {
                    if (!global.db.jidMap) global.db.jidMap = {};
                    global.db.jidMap[full] = userRow.jid;
                    return userRow.jid;
                }
            } catch (e) {}

            return full;
        }
        return full;
    }

    // Si no tiene dominio, intentar adivinar por longitud (fallback legacy)
    const s = raw.split(':')[0];
    const full = s.length >= 15 ? `${s}@lid` : `${s}@s.whatsapp.net`;
    
    // Segunda pasada con dominio resuelto
    if (full !== raw) return resolveJid(full);
    return full;
}

function getUser(userId) {
    if (!userId) return null;
    
    // Si ya es un ID completo (con @), usarlo directamente (Estilo Amigo: guarda lo que recibe)
    let inputId = userId.toString();
    if (!inputId.includes('@')) {
        inputId = inputId.length >= 15 ? `${inputId}@lid` : `${inputId}@s.whatsapp.net`;
    }

    // Intentar desde el cache RAM primero (Latencia cero)
    if (global.db.users[inputId]) return global.db.users[inputId];

    // Buscar en el mapa de JIDs si es un LID
    const resolvedJid = resolveJid(inputId);
    if (resolvedJid && global.db.users[resolvedJid]) return global.db.users[resolvedJid];

    // Cargar de base de datos
    let user = User.get(inputId) || (resolvedJid ? User.get(resolvedJid) : null);
    
    if (!user) {
        const isLid = inputId.includes('@lid');
        user = {
            jid: isLid ? null : inputId,
            lid: isLid ? inputId : null,
            name: 'Usuario',
            ban: false,
            warn: 0,
            limit: 100,
            countMsg: 0,
            economy: { wallet: 0, bank: 0, gems: 0 },
            cooldowns: { lastDaily: null, lastWeekly: null, lastWork: null },
            lastMsg: Date.now()
        };
        User.upsert(user);
    }

    // Cachear
    const cacheKey = user.lid || user.jid || inputId;
    global.db.users[cacheKey] = user;
    return user;
}

/**
 * Obtiene datos frescos directamente de SQLite (ignora cache RAM)
 * Útil para comandos que requieren info actualizada (info, perfil)
 */
function getUserFresh(userId) {
    if (!userId) return null;
    let inputId = userId.toString();
    if (!inputId.includes('@')) {
        inputId = inputId.length >= 15 ? `${inputId}@lid` : `${inputId}@s.whatsapp.net`;
    }

    const resolvedJid = resolveJid(inputId);
    let user = User.get(inputId) || (resolvedJid ? User.get(resolvedJid) : null);
    
    if (!user) {
        const isLid = inputId.includes('@lid');
        user = {
            jid: isLid ? null : inputId,
            lid: isLid ? inputId : null,
            name: 'Usuario',
            ban: false,
            warn: 0,
            limit: 100,
            countMsg: 0,
            economy: { wallet: 0, bank: 0, gems: 0 },
            cooldowns: { lastDaily: null, lastWeekly: null, lastWork: null },
            lastMsg: Date.now()
        };
        User.upsert(user);
    }

    const cacheKey = user.lid || user.jid || inputId;
    global.db.users[cacheKey] = user;
    return user;
}

async function updateUserStats(userId, isCommand = false, name = null, lid = null) {
    if (!userId) return;
    const inputId = userId.toString();
    
    // 1. Mapeo LID inmediato en RAM (jidMap)
    if (lid && lid.endsWith('@lid') && inputId.endsWith('@s.whatsapp.net')) {
        if (!global.db.jidMap) global.db.jidMap = {};
        global.db.jidMap[lid] = inputId;
        
        // Fusión asíncrona en DB (en segundo plano para no laggear el chat)
        if (!global.db._mergedLids) global.db._mergedLids = new Map();
        const now = Date.now();
        if (!global.db._mergedLids.has(lid) || (now - global.db._mergedLids.get(lid)) > 300000) {
            global.db._mergedLids.set(lid, now);
            setImmediate(() => {
                User.upsertUserByLidAndJid(lid, inputId, { name: name || undefined });
            });
        }
    }

    // 2. Usar el ID que recibimos (Estilo Amigo) para el búfer
    const statsId = inputId;
    const current = statsBuffer.get(statsId) || { count: 0, last: 0, name: null };
    current.count++;
    current.last = Date.now();
    if (name) current.name = name;
    statsBuffer.set(statsId, current);

    // 3. Actualizar Hot Cache si existe
    if (global.db.users[statsId]) {
        const u = global.db.users[statsId];
        u.countMsg++;
        u.lastMsg = current.last;
        if (name) u.name = name;
        if (lid && !u.lid) u.lid = lid;
    }
}



/**
 * Actualiza las estadísticas diarias de un grupo (mensajes y comandos).
 */
function updateGroupStats(groupId, type = 'message') {
    if (!groupId || !groupId.endsWith('@g.us')) return;

    const date = new Date().toISOString().split('T')[0];
    const key = `${groupId}|${date}`;

    const current = groupStatsBuffer.get(key) || { messages: 0, commands: 0 };
    if (type === 'command') {
        current.commands++;
    } else {
        current.messages++;
    }
    groupStatsBuffer.set(key, current);
}

/**
 * Obtiene las estadísticas históricas de un grupo.
 */
function getGroupStats(groupId, limit = 7) {
    try {
        return db.prepare('SELECT * FROM group_stats WHERE groupId = ? ORDER BY date DESC LIMIT ?').all(groupId, limit);
    } catch (e) {
        logger.error(`[DB] Error getGroupStats: ${e.message}`);
        return [];
    }
}

function addUserEconomy(userId, field, amount) {
    const user = getUser(userId);
    if (!user.economy) user.economy = { wallet: 0, bank: 0, gems: 0 };

    if (field && typeof field === 'object') {
        if (typeof field.wallet === 'number') user.economy.wallet += field.wallet;
        if (typeof field.bank === 'number') user.economy.bank += field.bank;
        if (typeof field.gems === 'number') user.economy.gems += field.gems;
    } else {
        user.economy[field] = (user.economy[field] || 0) + amount;
    }

    const cacheKey = user.lid || user.jid;
    global.db.users[cacheKey] = user;
    User.upsert(user); // Transacción crítica de economía -> Directo a SQLite
    return user.economy;
}

function getGroupConfig(jid) {
    if (!jid) return {};
    if (groupCache.has(jid)) return groupCache.get(jid);

    const config = Group.get(jid) || { id: jid, name: 'Grupo', description: '', antigp: false, antilink: false, antiviewonce: false, forceviewonce: false, botEnabled: true, onlyAdmins: false, maxWarns: 3, mutedUsers: [], warns: {} };
    groupCache.set(jid, config);
    return config;
}

function updateGroupConfig(jid, patch = {}) {
    if (!jid) return null;
    const current = getGroupConfig(jid);
    const merged = { ...current, ...patch, id: jid };

    groupCache.set(jid, merged);
    setImmediate(() => Group.upsert(merged));
    return merged;
}

function deleteGroupProfile(jid) {
    if (!jid) return;
    groupCache.delete(jid);
    try {
        db.prepare('DELETE FROM groups_v2 WHERE id = ?').run(jid);
        db.prepare('DELETE FROM group_stats WHERE groupId = ?').run(jid);
    } catch (e) {
        logger.error(`Error borrando perfil de grupo: ${e.message}`);
    }
}

async function harvestIdentities(participants = []) {
    if (!global.db.jidMap) global.db.jidMap = {};
    const now = Date.now();
    
    for (const p of participants) {
        const jid = p.id || p.jid || p.participant;
        const lid = p.lid;
        
        if (jid && lid && jid.endsWith('@s.whatsapp.net') && lid.endsWith('@lid')) {
            // Update RAM Cache
            global.db.jidMap[lid] = jid;
            
            // Update SQLite Table
            try {
                db.prepare(`
                    INSERT INTO identity_map (lid, jid, updatedAt) 
                    VALUES (?, ?, ?)
                    ON CONFLICT(lid) DO UPDATE SET jid = EXCLUDED.jid, updatedAt = EXCLUDED.updatedAt
                `).run(lid, jid, now);
            } catch (e) {
                logger.error(`[DB] Error harvesting identity: ${e.message}`);
            }
        }
    }
}

function updateUser(userId, data = {}) {
    const user = getUser(userId);
    if (!user) return null;

    if (data.name && !['Usuario', 'null', 'undefined'].includes(data.name)) user.name = data.name;
    if (data.lid) user.lid = data.lid;
    if (data.economy && typeof data.economy === 'object') {
        user.economy = { ...user.economy, ...data.economy };
    }
    if (typeof data.warn === 'number') user.warn = data.warn;
    if (typeof data.limit === 'number') user.limit = data.limit;
    if (typeof data.ban === 'boolean') user.ban = data.ban;
    if (typeof data.countMsg === 'number') user.countMsg = data.countMsg;
    if (typeof data.lastMsg === 'number') user.lastMsg = data.lastMsg;
    if (data.cooldowns && typeof data.cooldowns === 'object') {
        user.cooldowns = { ...user.cooldowns, ...data.cooldowns };
    }

    const cacheKey = user.lid || user.jid;
    global.db.users[cacheKey] = user;
    User.upsert(user);
    return user;
}

function deleteUser(userId) {
    if (!userId) return false;
    const jid = resolveJid(userId);

    // 1. Borrar de SQLite
    try {
        // Delete related sticker records first (manual CASCADE since FK was removed)
        db.prepare('DELETE FROM sticker_favorites WHERE userId = ?').run(jid);
        db.prepare('DELETE FROM sticker_packs WHERE userId = ?').run(jid);
        db.prepare('DELETE FROM users_v2 WHERE jid = ? OR lid = ?').run(jid, jid);
    } catch (e) {
        logger.error(`[DB] Error borrando usuario de SQLite: ${e.message}`);
    }

    // 2. Limpiar RAM Cache (global.db.users)
    let foundLid = null;
    if (global.db.jidMap) {
        for (const [l, j] of Object.entries(global.db.jidMap)) {
            if (j === jid || l === jid) {
                foundLid = l;
                delete global.db.jidMap[l];
                break;
            }
        }
    }

    if (global.db.users[jid]) delete global.db.users[jid];
    if (foundLid && global.db.users[foundLid]) delete global.db.users[foundLid];

    return `✅ Usuario borrado de RAM y DB: ${jid}`;
}

async function autoSyncGroup(sock, groupJid) {
    if (!sock || !groupJid || !groupJid.endsWith('@g.us')) return;
    try {
        const { getCachedMetadata } = require('./group');
        const metadata = await getCachedMetadata(sock, groupJid, true);
        if (!metadata) return;

        updateGroupConfig(groupJid, {
            name: metadata.subject || 'Grupo',
            description: metadata.desc?.toString() || ''
        });

        await harvestIdentities(metadata.participants || []);
    } catch (e) {
        logger.warn(`[DB] Fallo auto-sync en ${groupJid}: ${e.message}`);
    }
}

function getGlobalConfig() {
    return global.db.settings || {};
}

function updateGlobalConfig(newConf, value) {
    let patch = {};
    if (typeof newConf === 'string') {
        patch[newConf] = value;
    } else if (newConf && typeof newConf === 'object') {
        patch = newConf;
    }
    global.db.settings = { ...global.db.settings, ...patch };
    db.prepare('INSERT OR REPLACE INTO data (section, content) VALUES (?, ?)').run('settings', JSON.stringify(global.db.settings));
}

module.exports = {
    getUser,
    getUserFresh,
    updateUser,
    updateUserStats,
    deleteUser,
    getGroupConfig,
    updateGroupConfig,
    deleteGroupProfile,
    harvestIdentities,
    autoSyncGroup,
    updateGroupStats,
    getGroupStats,
    resolveJid,
    addUserEconomy,
    getGlobalConfig,
    updateGlobalConfig,
    getCleanNumber,
    formatPhoneNumber,
    saveJidMap: (lid, pn) => {
        if (!global.db.jidMap) global.db.jidMap = {};
        global.db.jidMap[lid] = pn;
    },
    getTop: (limit, filter) => User.getTop(limit, filter),
    getMediaFromCache: (id) => {
        try {
            const row = db.prepare('SELECT * FROM media_cache WHERE id = ?').get(id);
            if (row && fs.existsSync(row.localPath)) return row;
            // Si el archivo no existe físicamente, limpiar de DB
            if (row) db.prepare('DELETE FROM media_cache WHERE id = ?').run(id);
            return null;
        } catch (e) { return null; }
    },
    saveMediaToCache: (data) => {
        try {
            db.prepare(`
                INSERT OR REPLACE INTO media_cache (id, localPath, title, views, duration, thumbnail, url, fileSize, createdAt)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(data.id, data.localPath, data.title, data.views, data.duration, data.thumbnail, data.url, data.fileSize || 0, Date.now());
        } catch (e) { logger.error(`[DB Cache] Error saving: ${e.message}`); }
    },
    initDB: async () => global.db
};
