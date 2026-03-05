const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const logger = require('./logger');

// --- 📂 CONFIGURACIÓN DE RUTAS ---
const basePath = path.join(process.cwd(), 'src', 'database');

/**
 * Motor de Base de Datos SQLite (JSON Store)
 * Siguiendo la estructura ultra-limpia sugerida por el usuario.
 */
class LowDatabase {
    constructor(folderPath = basePath) {
        this.folder = path.resolve(folderPath);
        this.dbPath = path.join(this.folder, 'database.db');
        this.sections = ['users', 'groups', 'settings', 'jidMap'];
        this.db = null;

        this.ensureFolder();
        this.initDatabase();
    }

    ensureFolder() {
        if (!fs.existsSync(this.folder)) {
            fs.mkdirSync(this.folder, { recursive: true });
        }
    }

    initDatabase() {
        try {
            this.db = new Database(this.dbPath);
            this.db.exec(`
                CREATE TABLE IF NOT EXISTS data (
                    section TEXT PRIMARY KEY,
                    content TEXT NOT NULL
                )
            `);
            this.stmts = {
                get: this.db.prepare('SELECT content FROM data WHERE section = ?'),
                set: this.db.prepare('INSERT OR REPLACE INTO data (section, content) VALUES (?, ?)')
            };
        } catch (e) {
            logger.error('Error inicializando SQLite:', e.message);
        }
    }

    read() {
        const cache = {};
        for (const section of this.sections) {
            try {
                const row = this.stmts.get.get(section);
                cache[section] = row ? JSON.parse(row.content) : {};
            } catch (error) {
                logger.error(`Error leyendo sección "${section}":`, error);
                cache[section] = {};
            }
        }
        return cache;
    }

    write(data) {
        if (!this.db) return;

        let hasChanges = false;

        const transaction = this.db.transaction((currentData) => {
            for (const section of this.sections) {
                const content = currentData[section] || {};
                const stringified = JSON.stringify(content);

                // Solo escribir si el contenido cambió (Ahorra MUCHÍSIMOS recursos de disco)
                if (this._lastWrites[section] !== stringified) {
                    this.stmts.set.run(section, stringified);
                    this._lastWrites[section] = stringified;
                    hasChanges = true;
                }
            }
        });

        try {
            transaction(data);
            if (hasChanges) {
                // logger.debug('[DB] Guardado en disco realizado (hubo cambios).');
            }
        } catch (error) {
            logger.error(`Error escribiendo en SQLite: ${error?.stack || error?.message || error}`);
        }
    }

    start() {
        this._lastWrites = {}; // Cache de los últimos strings guardados

        // Inicializar estructura básica inmediatamente para evitar race conditions
        global.db = global.db || {};
        for (const section of this.sections) {
            if (!global.db[section]) global.db[section] = {};
        }

        const content = this.read();
        for (const section of this.sections) {
            global.db[section] = { ...global.db[section], ...content[section] };
            this._lastWrites[section] = JSON.stringify(global.db[section]);
        }

        // --- 🔄 MIGRACIÓN ÚNICA (database.json -> SQLite) ---
        const oldJsonPath = path.join(process.cwd(), 'database.json');
        if (fs.existsSync(oldJsonPath) && Object.keys(global.db.users).length === 0) {
            logger.info('📦 Detectada DB antigua (JSON). MIGRANDO A SQLITE...');
            try {
                const oldData = JSON.parse(fs.readFileSync(oldJsonPath, 'utf-8'));
                global.db.users = oldData.users || {};
                global.db.groups = oldData.groups || {};
                global.db.settings = oldData.globalConfig || {};
                global.db.jidMap = oldData.jidMap || {};
                this.write(global.db);
                fs.renameSync(oldJsonPath, oldJsonPath + '.bak');
                logger.info('✅ Migración SQLite completada. database.json guardado como .bak');
            } catch (e) {
                logger.error('Error en migración:', e.message);
            }
        }

        // Limpieza de campos obsoletos en esquema de grupos (Migración a Clean Schema)
        for (const jid in global.db.groups) {
            const g = global.db.groups[jid];
            delete g.bannedUsers;
            delete g.bienvenida;
            delete g.welcomeMsg;
            delete g.autosticker;
            delete g.inviteCode;
            delete g.lastSync;
        }

        // Guardado automático cada 30 segundos (antes 10) para aliviar más la carga. 
        // Como ahora verifica si hay cambios, es seguro subir el tiempo garantizando rendimiento.
        this.interval = setInterval(() => this.write(global.db), 30000);
        logger.info('✨ Motor de Base de Datos SQLite Optimizado Activo.');
    }
}

// Inicializar base de datos global
const lowDb = new LowDatabase();
lowDb.start();

// --- 🧠 MAPEO DE IDENTIDADES AUXILIAR (Volátil) ---
let lidMap = {};
function rebuildLidMap() {
    lidMap = {};
    for (const [lid, pn] of Object.entries(global.db.jidMap)) {
        if (lid.endsWith('@lid') && typeof pn === 'string' && pn.endsWith('@s.whatsapp.net')) {
            lidMap[pn] = lid;
        }
    }
}
rebuildLidMap();

// --- 🛠️ API DE COMPATIBILIDAD (Para que el resto del bot no sufra) ---

/**
 * Inicializa la DB (Legacy support)
 */
async function initDB() {
    return global.db;
}

/**
 * Obtiene la configuración de un grupo.
 */
function getGroupConfig(jid) {
    if (!jid) return {};
    if (!global.db.groups[jid]) {
        global.db.groups[jid] = {
            id: jid,
            name: 'Grupo',
            description: '',
            antigp: false,
            antilink: false,
            antiviewonce: false,
            forceviewonce: false,
            botEnabled: true,
            onlyAdmins: false,
            mutedUsers: [],
            warns: {},
            maxWarns: 3
        };
    }
    return global.db.groups[jid];
}

async function updateGroupConfig(jid, key, value) {
    const config = getGroupConfig(jid);
    config[key] = value;
    return config;
}

/**
 * Obtiene la configuración global.
 */
function getGlobalConfig() {
    if (!global.db.settings.id) {
        global.db.settings = { id: 'global', prefixes: ['.'], botName: 'JaimeV2', extraOwners: [] };
    }
    return global.db.settings;
}

async function updateGlobalConfig(key, value) {
    global.db.settings[key] = value;
    return global.db.settings;
}

/**
 * Obtiene un usuario (Limpiando IDs y resolviendo LIDs)
 */
function getUser(userId) {
    if (!userId) return { exists: false };

    // Auto-inicialización de emergencia
    if (!global.db) global.db = {};
    if (!global.db.users) global.db.users = {};
    if (!global.db.jidMap) global.db.jidMap = {};

    const { getCleanNumber } = require('./group');
    let target = userId;

    // Resolución de LID
    if (typeof userId === 'string' && userId.includes('@lid')) {
        const pn = global.db.jidMap[userId];
        if (pn) target = getCleanNumber(pn);
    } else if (typeof userId === 'string' && userId.includes('@s.whatsapp.net')) {
        target = getCleanNumber(userId);
    }

    if (!global.db.users[target]) {
        return {
            id: target,
            exists: false,
            name: 'Usuario',
            ban: false,
            warn: 0,
            limit: 100,
            countMsg: 0,
            economy: { wallet: 0, bank: 0, gems: 0 },
            cooldowns: { lastDaily: null, lastWeekly: null, lastWork: null }
        };
    }
    return global.db.users[target];
}

/**
 * Actualiza estadísticas y datos de usuario (Auto-Learn)
 */
async function updateUserStats(userId, isCommand = false, name = null, lid = null, chatId = null) {
    if (!global.db) global.db = {};
    if (!global.db.users) global.db.users = {};
    if (!global.db.jidMap) global.db.jidMap = {};

    const { getCleanNumber } = require('./group');
    const resolvedJid = resolveJid(userId);
    const cleanId = getCleanNumber(resolvedJid);

    // --- 🧬 LÓGICA DE MIGRACIÓN LID -> PN ---
    // Si resolveJid nos devolvió un PN pero antes teníamos datos guardados bajo el LID (dígitos largos), migramos.
    if (lid && lid.endsWith('@lid')) {
        const cleanLid = getCleanNumber(lid);
        if (cleanLid !== cleanId && global.db.users[cleanLid]) {
            const oldData = global.db.users[cleanLid];
            if (!global.db.users[cleanId] || (oldData.countMsg > (global.db.users[cleanId].countMsg || 0))) {
                logger.debug(`[DB Migration] Migrando datos de LID(${cleanLid}) a PN(${cleanId})`);
                global.db.users[cleanId] = { ...global.db.users[cleanId], ...oldData, id: cleanId };
                delete global.db.users[cleanLid];
            }
        }
    }

    if (!global.db.users[cleanId]) {
        global.db.users[cleanId] = {
            id: cleanId,
            name: name || 'Usuario',
            ban: false,
            warn: 0,
            limit: 100,
            countMsg: 0,
            economy: { wallet: 0, bank: 0, gems: 0 },
            cooldowns: { lastDaily: null, lastWeekly: null, lastWork: null },
            lastMsg: Date.now()
        };
    }

    const u = global.db.users[cleanId];
    u.countMsg++;
    u.lastMsg = Date.now();

    if (name && !['Usuario', 'null', 'undefined'].includes(name)) u.name = name;

    if (lid && lid.endsWith('@lid')) {
        u.lid = lid;
        const pn = cleanId + '@s.whatsapp.net';
        if (global.db.jidMap[lid] !== pn) {
            global.db.jidMap[lid] = pn;
            if (typeof lidMap !== 'undefined') lidMap[pn] = lid;
        }
    }
}

/**
 * Resuelve un JID (LID -> PN)
 */
function resolveJid(jid) {
    if (!jid) return null;

    // Auto-inicialización de jidMap para evitar crashes tempranos
    if (!global.db) global.db = {};
    if (!global.db.jidMap) global.db.jidMap = {};

    const s = jid.toString().split(':')[0];
    const full = s.includes('@') ? s : (s + (s.length >= 15 ? '@lid' : '@s.whatsapp.net'));

    if (full.endsWith('@lid')) {
        return global.db.jidMap[full] || full;
    }
    return full;
}

/**
 * Guarda manualmente un mapeo LID <-> PN
 */
async function saveJidMap(lid, pn) {
    if (!lid || !pn) return;

    // Normalizar JIDs
    const cleanLid = lid.split(':')[0].split('@')[0] + '@lid';
    const cleanPn = pn.split(':')[0].split('@')[0] + '@s.whatsapp.net';

    if (cleanLid !== cleanPn && cleanLid.endsWith('@lid') && cleanPn.endsWith('@s.whatsapp.net')) {
        global.db.jidMap[cleanLid] = cleanPn;
        // También guardamos el sentido inverso en el objeto volátil para búsquedas rápidas
        if (typeof lidMap !== 'undefined') {
            lidMap[cleanPn] = cleanLid;
        }
    }
}

/**
 * Sincronización masiva de identidades (Cosecha)
 */
async function harvestIdentities(participants) {
    if (!participants || !Array.isArray(participants)) return;
    for (const p of participants) {
        // En metadata de WhatsApp (Baileys):
        // - p.id suele ser el JID real (PN o LID)
        // - p.lid es expresamente el LID
        const id = p.id || p.jid;
        const lid = p.lid;

        if (id && lid && id !== lid && lid.endsWith('@lid') && id.endsWith('@s.whatsapp.net')) {
            saveJidMap(lid, id);
        }
    }
}

async function autoSyncGroup(sock, chat) {
    if (!chat || !chat.endsWith('@g.us')) return;
    try {
        const { getCachedMetadata } = require('./group');
        const metadata = await getCachedMetadata(sock, chat);
        if (metadata && metadata.participants) {
            await harvestIdentities(metadata.participants);
        }
    } catch (e) {
        logger.debug(`[AutoSync] Error: ${e.message}`);
    }
}

// --- EXPORTS ---
module.exports = {
    initDB,
    getGroupConfig,
    updateGroupConfig,
    getGlobalConfig,
    updateGlobalConfig,
    getUser,
    updateUserStats,
    resolveJid,
    saveJidMap,
    harvestIdentities,
    autoSyncGroup,
    deleteGroupProfile: async (jid) => { delete global.db.groups[jid]; },
    deleteUserProfile: async (id) => { delete global.db.users[id]; }
};
