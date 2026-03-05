const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const logger = require('./logger');

// Modelos (Tablas Estructurales)
const User = require('../database/models/User');
const Group = require('../database/models/Group');

// --- 📂 CONFIGURACIÓN ---
const basePath = path.join(process.cwd(), 'src', 'database');
if (!fs.existsSync(basePath)) fs.mkdirSync(basePath, { recursive: true });

const dbPath = path.join(basePath, 'database.db');
const db = new Database(dbPath);

/**
 * Motor de Base de Datos Profesional (SQLite con Esquema Estructural)
 */
class LowDatabase {
    constructor() {
        this.initDatabase();
    }

    initDatabase() {
        try {
            User.init();
            Group.init();
            // Tabla legacy para migración desde JSON
            db.exec(`CREATE TABLE IF NOT EXISTS data (section TEXT PRIMARY KEY, content TEXT NOT NULL)`);
        } catch (e) {
            logger.error('Error inicializando SQLite:', e.message);
        }
    }

    start() {
        global.db = { settings: {}, jidMap: {}, users: {}, groups: {} };

        // Cargar jidMap y settings (persistencia mínima)
        const rowMap = db.prepare('SELECT content FROM data WHERE section = ?').get('jidMap');
        if (rowMap) global.db.jidMap = JSON.parse(rowMap.content);

        const rowSett = db.prepare('SELECT content FROM data WHERE section = ?').get('settings');
        if (rowSett) global.db.settings = JSON.parse(rowSett.content);

        // Cache de compatibilidad legacy (usado por comandos economy/owner)
        try {
            const rows = db.prepare('SELECT * FROM users_v2').all();
            for (const row of rows) {
                global.db.users[row.id] = {
                    id: row.id,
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
        } catch (e) {
            logger.error(`Error cargando cache users: ${e.message}`);
        }

        const getLegacySection = (section) => {
            try {
                const row = db.prepare('SELECT content FROM data WHERE section = ?').get(section);
                return row ? JSON.parse(row.content) : null;
            } catch {
                return null;
            }
        };

        // --- 🔄 MIGRACIÓN ÚNICA (JSON -> SQL PRO) - USUARIOS ---
        const userCount = db.prepare("SELECT count(*) as count FROM users_v2").get().count;
        if (userCount === 0) {
            logger.info('📦 Ejecutando MIGRACIÓN V2 a Tablas Estructurales...');
            try {
                const allUsers = getLegacySection('users');
                if (allUsers && typeof allUsers === 'object') {
                    const jidMap = global.db.jidMap || {};
                    const { getCleanNumber } = require('./group');

                    for (const [key, u] of Object.entries(allUsers)) {

                        let finalPn, finalLid, finalJid;

                        if (u.lid) {
                            // CASO 1: objeto tiene 'lid' → resolver teléfono REAL desde jidMap primero
                            finalLid = u.lid.includes('@lid') ? u.lid : `${u.lid}@lid`;
                            const jidFromLid = jidMap[finalLid];
                            finalPn = jidFromLid ? getCleanNumber(jidFromLid) : getCleanNumber(key);
                            finalJid = jidFromLid || `${finalPn}@s.whatsapp.net`;
                        } else {
                            // CASO 2: sin 'lid' → intentar resolver la clave como LID en jidMap
                            const lidFull = key.includes('@lid') ? key : `${key}@lid`;
                            const jidFromMap = jidMap[lidFull];
                            if (jidFromMap) {
                                finalPn = getCleanNumber(jidFromMap);
                                finalLid = lidFull;
                                finalJid = jidFromMap;
                            } else {
                                finalPn = getCleanNumber(key);
                                finalLid = null;
                                finalJid = `${finalPn}@s.whatsapp.net`;
                            }
                        }

                        // Fusionar duplicados: si ya existe, conservar el mayor valor de economía
                        const existing = User.get(finalPn);
                        User.upsert({
                            id: finalPn,
                            lid: finalLid,
                            jid: finalJid,
                            name: u.name || 'Usuario',
                            ban: Boolean(u.ban),
                            warn: u.warn || 0,
                            limit: u.limit || 100,
                            countMsg: Math.max(u.countMsg || 0, existing?.countMsg || 0),
                            economy: {
                                wallet: Math.max(u.economy?.wallet || 0, existing?.economy?.wallet || 0),
                                bank: Math.max(u.economy?.bank || 0, existing?.economy?.bank || 0),
                                gems: Math.max(u.economy?.gems || 0, existing?.economy?.gems || 0)
                            },
                            cooldowns: u.cooldowns || existing?.cooldowns || {},
                            lastMsg: Math.max(u.lastMsg || 0, existing?.lastMsg || 0)
                        });
                    }
                }
                logger.info('✅ MIGRACIÓN COMPLETADA CON ÉXITO.');
            } catch (e) {
                logger.error(`Error en migración: ${e.message}`);
                process.exit(1); // Detenemos el bot si la migración falla para evitar pérdida de datos
            }
        }

        // --- 🔄 MIGRACIÓN DE GRUPOS (independiente de usuarios) ---
        try {
            const groupCount = db.prepare("SELECT count(*) as count FROM groups_v2").get().count;
            if (groupCount === 0) {
                const legacyGroups = getLegacySection('groups');
                if (legacyGroups && typeof legacyGroups === 'object') {
                    const tx = db.transaction(() => {
                        for (const [id, g] of Object.entries(legacyGroups)) {
                            Group.upsert({
                                id: g.id || id,
                                name: g.name || 'Grupo',
                                description: g.description || '',
                                antigp: Boolean(g.antigp),
                                antilink: Boolean(g.antilink),
                                antiviewonce: Boolean(g.antiviewonce),
                                forceviewonce: Boolean(g.forceviewonce),
                                botEnabled: g.botEnabled !== false,
                                onlyAdmins: Boolean(g.onlyAdmins),
                                maxWarns: g.maxWarns || 3,
                                mutedUsers: g.mutedUsers || [],
                                warns: g.warns || {}
                            });
                        }
                    });
                    tx();
                    logger.info('✅ Migración de grupos completada.');
                }
            }
        } catch (e) {
            logger.error(`Error migrando grupos: ${e.message}`);
        }

        const flushUsersCache = () => {
            try {
                const users = Object.values(global.db.users || {}).filter(Boolean);
                if (users.length === 0) return;

                const tx = db.transaction((rows) => {
                    for (const user of rows) User.upsert(user);
                });

                tx(users);
            } catch (e) {
                logger.error(`Error persistiendo cache users: ${e.message}`);
            }
        };

        // Auto-save de metadatos y cache legacy cada 30s
        setInterval(() => {
            try {
                flushUsersCache();
                db.prepare('INSERT OR REPLACE INTO data (section, content) VALUES (?, ?)').run('jidMap', JSON.stringify(global.db.jidMap));
                db.prepare('INSERT OR REPLACE INTO data (section, content) VALUES (?, ?)').run('settings', JSON.stringify(global.db.settings));
            } catch (e) {
                logger.error('Error guardando metadatos:', e.message);
            }
        }, 30000);
    }
}

// Iniciar Motor
const motor = new LowDatabase();
motor.start();

// --- 🛠️ API DE COMPATIBILIDAD ---

const { getCleanNumber } = require('./resolver');

// --- 🧠 RAM CACHE (FAST-ACCESS) ---
const groupCache = new Map();
const jidMap = new Map();
const statsBuffer = new Map(); // Para batch updates de countMsg

function resolveJid(jid) {
    if (!jid) return null;
    const s = jid.toString().split(':')[0];
    const full = s.includes('@') ? s : (s + (s.length >= 15 ? '@lid' : '@s.whatsapp.net'));
    if (full.endsWith('@lid')) return jidMap.get(full) || full;
    return full;
}

/**
 * Motor de Base de Datos Profesional (SQLite con Esquema Estructural)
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
        } catch (e) {
            logger.error('Error inicializando SQLite:', e.message);
        }
    }

    start() {
        global.db = { settings: {}, users: {} };

        // Cargar jidMap (RAM initialization)
        const rowMap = db.prepare('SELECT content FROM data WHERE section = ?').get('jidMap');
        if (rowMap) {
            const parsedMap = JSON.parse(rowMap.content);
            for (const [k, v] of Object.entries(parsedMap)) jidMap.set(k, v);
        }

        const rowSett = db.prepare('SELECT content FROM data WHERE section = ?').get('settings');
        if (rowSett) global.db.settings = JSON.parse(rowSett.content);

        // Pre-cargar todos los grupos en RAM para latencia CERO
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

        // Cache de compatibilidad legacy (usuarios calientes)
        try {
            const rows = db.prepare('SELECT * FROM users_v2 ORDER BY lastMsg DESC LIMIT 500').all();
            for (const row of rows) {
                global.db.users[row.id] = {
                    id: row.id,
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
        } catch (e) {
            logger.error(`Error cargando cache users: ${e.message}`);
        }

        // --- 🔄 MIGRACIÓN ÚNICA... (omitida por brevedad en este chunk, se asume procesada)

        // --- 💾 SISTEMA DE PERSISTENCIA EN SEGUNDO PLANO ---
        setInterval(() => {
            this.flushToDisk();
        }, 30000);
    }

    flushToDisk() {
        try {
            // Persistir jidMap
            const jidObj = Object.fromEntries(jidMap);
            db.prepare('INSERT OR REPLACE INTO data (section, content) VALUES (?, ?)').run('jidMap', JSON.stringify(jidObj));

            // Persistir settings
            db.prepare('INSERT OR REPLACE INTO data (section, content) VALUES (?, ?)').run('settings', JSON.stringify(global.db.settings));

            // Persistir cambios en usuarios (Hot cache)
            const users = Object.values(global.db.users || {}).filter(Boolean);
            if (users.length > 0) {
                const tx = db.transaction((rows) => {
                    for (const user of rows) User.upsert(user);
                });
                tx(users);
            }

            // Persistir estadísticas en lote (StatsBuffer)
            if (statsBuffer.size > 0) {
                const batch = [...statsBuffer.entries()];
                statsBuffer.clear();
                const txStats = db.transaction((items) => {
                    for (const [id, stats] of items) {
                        const u = User.get(id);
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
        } catch (e) {
            logger.error('[DB Flush Error]:', e.message);
        }
    }
}

// Iniciar Motor
const motor = new LowDatabase();
motor.start();


function getUser(userId) {
    if (!userId) return null;
    const resolvedJid = resolveJid(userId);
    const cleanId = getCleanNumber(resolvedJid);

    if (global.db.users[cleanId]) return global.db.users[cleanId];

    let user = User.get(resolvedJid);
    if (!user) {
        user = {
            id: cleanId,
            jid: resolvedJid.includes('@s.whatsapp.net') ? resolvedJid : null,
            lid: userId.includes('@lid') ? userId : null,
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

    global.db.users[user.id] = user;
    return user;
}

// Optimización: Update Stats asíncrono y en búfer
async function updateUserStats(userId, isCommand = false, name = null, lid = null) {
    const cleanId = getCleanNumber(resolveJid(userId));

    // Almacenar en búfer de RAM para flush posterior (latencia cero en el hilo principal)
    const current = statsBuffer.get(cleanId) || { count: 0, last: 0, name: null };
    current.count++;
    current.last = Date.now();
    if (name) current.name = name;
    statsBuffer.set(cleanId, current);

    // Mapeo LID inmediato en RAM
    if (lid && lid.endsWith('@lid')) {
        jidMap.set(lid, cleanId + '@s.whatsapp.net');
    }

    // Si está en el "hot cache", actualizarlo ahí también para lecturas inmediatas coherentes
    if (global.db.users[cleanId]) {
        const u = global.db.users[cleanId];
        u.countMsg++;
        u.lastMsg = current.last;
        if (name) u.name = name;
    }
}

function addUserEconomy(userId, field, amount) {
    const resolvedJid = resolveJid(userId);
    const cleanId = getCleanNumber(resolvedJid);

    const user = getUser(cleanId);
    if (!user.economy) user.economy = { wallet: 0, bank: 0, gems: 0 };

    if (field && typeof field === 'object') {
        if (typeof field.wallet === 'number') user.economy.wallet += field.wallet;
        if (typeof field.bank === 'number') user.economy.bank += field.bank;
        if (typeof field.gems === 'number') user.economy.gems += field.gems;
    } else {
        user.economy[field] = (user.economy[field] || 0) + amount;
    }

    // Persistencia asíncrona (se guarda en el siguiente ciclo de flush o forzado si es crítico)
    global.db.users[cleanId] = user;
    User.upsert(user); // Forzamos upsert en economía por seguridad de transacción
    return user.economy;
}

function getGroupConfig(jid) {
    if (!jid) return {};
    if (groupCache.has(jid)) return groupCache.get(jid);

    // Si no está en RAM por alguna razón (nuevo grupo), leer de DB y cachear
    const config = Group.get(jid) || { id: jid, name: 'Grupo', description: '', antigp: false, antilink: false, antiviewonce: false, forceviewonce: false, botEnabled: true, onlyAdmins: false, maxWarns: 3, mutedUsers: [], warns: {} };
    groupCache.set(jid, config);
    return config;
}

function updateGroupConfig(jid, patch = {}) {
    if (!jid) return null;
    const current = getGroupConfig(jid);
    const merged = { ...current, ...patch, id: jid };

    groupCache.set(jid, merged); // Update RAM instantáneo

    // Persistencia asíncrona para no bloquear el hilo de respuesta
    setImmediate(() => Group.upsert(merged));
    return merged;
}

function deleteGroupProfile(jid) {
    if (!jid) return;
    groupCache.delete(jid);
    try {
        db.prepare('DELETE FROM groups_v2 WHERE id = ?').run(jid);
    } catch (e) {
        logger.error(`Error borrando perfil de grupo: ${e.message}`);
    }
}

async function harvestIdentities(participants = []) {
    for (const p of participants) {
        if (!p) continue;
        const jid = p.id || p.jid;
        const lid = p.lid;
        if (jid && lid && jid.endsWith('@s.whatsapp.net') && lid.endsWith('@lid')) {
            jidMap.set(lid, jid);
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

    global.db.users[user.id] = user;
    User.upsert(user);
    return user;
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
    } catch { }
}

function getGlobalConfig() {
    return global.db.settings || {};
}

function updateGlobalConfig(newConf) {
    global.db.settings = { ...global.db.settings, ...newConf };
    db.prepare('INSERT OR REPLACE INTO data (section, content) VALUES (?, ?)').run('settings', JSON.stringify(global.db.settings));
}

module.exports = {
    getUser,
    updateUser,
    updateUserStats,
    getGroupConfig,
    updateGroupConfig,
    deleteGroupProfile,
    harvestIdentities,
    autoSyncGroup,
    resolveJid,
    addUserEconomy,
    getGlobalConfig,
    updateGlobalConfig,
    getCleanNumber,
    saveJidMap: (lid, pn) => { jidMap.set(lid, pn); },
    initDB: async () => global.db
};
