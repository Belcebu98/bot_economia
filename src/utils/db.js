const mongoose = require('mongoose');
const dns = require('dns');
const fs = require('fs');
const path = require('path');
const logger = require('./logger');

// Modelos
const Group = require('../models/Group');
const User = require('../models/User'); // Renombrado de Stats
const GlobalConfig = require('../models/GlobalConfig');

// Caché local para evitar hits constantes a MongoDB
let dbCache = {};
let userCache = {}; // Renombrado de statsCache
let jidMap = {};
let lidMap = {};
let globalConfigCache = null;
let statsBuffer = new Map(); // Buffer para Bulk Updates
let flushInterval = null;
let harvestIntervalRegistered = false;
let lastSyncTime = 0; // Para control de rate-limit en sincronización (se cargará de DB)
let isInitialized = false; // Evitar reinicialización en reconexiones

/**
 * Carga o crea la base de datos local JSON (Fallback)
 */
async function loadLocalDatabase() {
    const dataPath = path.join(process.cwd(), 'database.json');
    if (!fs.existsSync(dataPath)) {
        logger.info('Creando nueva base de datos local (database.json)...');
        const defaultData = {
            users: {},
            groups: {},
            globalConfig: { id: 'global', prefixes: ['!'], botName: 'JaimeV2' },
            jidMap: {}
        };
        fs.writeFileSync(dataPath, JSON.stringify(defaultData, null, 2));
    }

    try {
        const raw = fs.readFileSync(dataPath, 'utf-8');
        const data = JSON.parse(raw);

        userCache = data.users || {};
        dbCache = data.groups || {};
        globalConfigCache = data.globalConfig || {};
        jidMap = data.jidMap || {};

        // Reconstruir lidMap desde jidMap (solo entradas LID→PN, ignorar PN→LID corruptas)
        for (const [lid, pn] of Object.entries(jidMap)) {
            if (lid.endsWith('@lid') && typeof pn === 'string' && pn.endsWith('@s.whatsapp.net')) {
                lidMap[pn] = lid;
            }
        }

        logger.info(`DB Local cargada: ${Object.keys(dbCache).length} grupos, ${Object.keys(userCache).length} usuarios.`);
        isInitialized = true;
    } catch (e) {
        logger.error(`Error leyendo database.json: ${e.message}`);
    }
}

/**
 * Inicializa la conexión a MongoDB y el sistema de datos
 */
async function initDB() {
    if (isInitialized) return;
    try {
        if (mongoose.connection.readyState !== 1) {
            const mongoUri = process.env.MONGO_URI;
            logger.info('Intentando conectar a MongoDB...');

            // Timeout promise to catch connection stall
            const connectPromise = mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });

            try {
                await connectPromise;
                logger.info('✅ MongoDB conectado exitosamente');
                global.useLocalDB = false;
            } catch (mongoErr) {
                logger.warn(`⚠️ Falló conexión a MongoDB: ${mongoErr.message}. Cayendo a Modo Local (JSON).`);
                global.useLocalDB = true;
            }
        }

        // Cargar cachés iniciales desde la BD correspondiente
        if (global.useLocalDB) {
            await loadLocalDatabase();
        } else {
            await reloadCache();
        }

        // Configurar guardado automático de estadísticas (cada 60s)
        if (flushInterval) clearInterval(flushInterval);
        flushInterval = setInterval(() => flushStats(), 60000);

        // Sincronización PROFUNDA cada 2 horas para mapeo LID/PN
        setInterval(async () => {
            const { syncGroupsAndUsers } = require('./db');
            if (global.lastSock) await syncGroupsAndUsers(global.lastSock, true);
        }, 1000 * 60 * 60 * 2);

        // Verificar si existe data.json para migración única (Solo si estamos en Mongo)
        if (!global.useLocalDB) {
            const dataPath = path.join(process.cwd(), 'data.json');
            if (fs.existsSync(dataPath)) {
                await migrateFromFile(dataPath);
            }
        }
    } catch (err) {
        logger.error(`Error de conexión DB: ${err.message}`);
        throw err;
    }
}

/**
 * Recarga las memorias caché desde MongoDB
 */
async function reloadCache() {
    try {
        const groups = await Group.find({});
        groups.forEach(g => { dbCache[g.id] = g.toObject(); });

        const users = await User.find({});
        users.forEach(u => {
            userCache[u.id] = u.toObject();
            if (u.lid && u.phone && u.lid.endsWith('@lid') && u.phone.endsWith('@s.whatsapp.net')) {
                const isPhoneLid = u.phone.split('@')[0].length >= 15;
                if (!isPhoneLid) {
                    jidMap[u.lid] = u.phone;
                }
            }
        });

        // Limpieza automática (Eliminar colecciones antiguas que ya no se usan) SOLO si hay conexión
        if (!global.useLocalDB && mongoose.connection.readyState === 1 && mongoose.connection.db) {
            try { await mongoose.connection.db.collection('jidmaps').drop(); } catch (e) { }
            try { await mongoose.connection.db.collection('stats').drop(); } catch (e) { }
        }

        let gConfig = await GlobalConfig.findOne({ id: 'global' });
        if (!gConfig) {
            gConfig = await GlobalConfig.create({ id: 'global' });
        }
        globalConfigCache = gConfig.toObject();
        if (globalConfigCache.lastSync) {
            lastSyncTime = new Date(globalConfigCache.lastSync).getTime();
        }

        isInitialized = true;
        logger.info(`Caché cargado: ${groups.length} grupos, ${users.length} usuarios, ${Object.keys(jidMap).length} JIDs, Config Global lista.`);
    } catch (err) {
        logger.error(`Error recargando caché: ${err.message}`);
    }
}

/**
 * Migra datos desde un archivo JSON a MongoDB (Adaptado para User)
 */
async function migrateFromFile(filePath) {
    try {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const data = JSON.parse(raw);
        logger.info('Iniciando migración automática de data.json...');

        let migrateCount = 0;

        // Migrar Grupos
        if (data.groups) {
            for (const [id, config] of Object.entries(data.groups)) {
                await Group.findOneAndUpdate({ id }, { ...config, id }, { upsert: true });
                migrateCount++;
            }
        }

        // Migrar Stats -> User
        if (data.stats) {
            for (const [id, s] of Object.entries(data.stats)) {
                const mapped = {
                    id,
                    messages: s.messageCount || s.messages || 0,
                    commands: s.commandsCount || s.commands || 0,
                    lastSeen: s.lastSeen ? new Date(s.lastSeen) : new Date()
                };
                await User.findOneAndUpdate({ id }, { ...mapped, id }, { upsert: true });
                migrateCount++;
            }
        }

        if (migrateCount > 0) {
            logger.info(`Migración completada: ${migrateCount} documentos migrados.`);
            fs.renameSync(filePath, filePath + '.bak');
            await reloadCache();
        }
    } catch (err) {
        logger.error(`Fallo en la migración: ${err.message}`);
    }
}

// --- FUNCIONES DE GRUPO ---

function getGroupConfig(jid) {
    if (!jid) return {};

    if (dbCache[jid]) {
        const conf = dbCache[jid];
        // Asegurar que campos críticos existan para evitar errores de .some() / .filter()
        if (!conf.mutedUsers) conf.mutedUsers = [];
        if (!conf.bannedUsers) conf.bannedUsers = [];
        if (!conf.warns) conf.warns = {};
        return conf;
    }

    // Default config if not exists
    dbCache[jid] = {
        id: jid,
        name: 'Grupo',
        description: '',
        antilink: false,
        antigp: false,
        botEnabled: true,
        antiviewonce: false,
        forceviewonce: false,
        autosticker: false,
        bienvenida: false,
        mutedUsers: [],
        bannedUsers: [],
        warns: {},
        welcomeMsg: '¡Bienvenido/a al grupo!',
        lastSync: 0,
        maxWarns: 3
    };
    return dbCache[jid];
}

/**
 * Realiza una sincronización automática en segundo plano si ha pasado suficiente tiempo.
 */
async function autoSyncGroup(sock, chat) {
    if (!chat || !chat.endsWith('@g.us')) return;
    const now = Date.now();
    const conf = getGroupConfig(chat);

    // Cooldown de 5 minutos (antes 1h) para que los LIDs se resuelvan sin necesitar .sync manual
    if (now - (conf.lastSync || 0) < 5 * 60 * 1000 || conf._isAutoSyncing) return;
    conf._isAutoSyncing = true;

    try {
        const { getCachedMetadata } = require('./group');
        // Forzar actualización de metadata
        const metadata = await getCachedMetadata(sock, chat, true);
        if (metadata && metadata.participants) {
            await harvestIdentities(metadata.participants);

            // Marcar como sincronizado
            conf.lastSync = now;
            updateGroupConfig(chat, 'lastSync', now).catch(() => { });
        }
    } catch (e) {
        logger.debug(`[AutoSync] Error sincronizando ${chat}: ${e.message}`);
    } finally {
        conf._isAutoSyncing = false;
    }
}

async function updateGroupConfig(jid, key, value) {
    let config = getGroupConfig(jid);
    config[key] = value;
    dbCache[jid] = { ...config }; // Evitar problemas de referencia

    if (global.useLocalDB) return config;

    try {
        // Usar $set para asegurar que Mongoose detecte cambios en Arrays y Maps
        await Group.findOneAndUpdate(
            { id: jid },
            { $set: { [key]: value } },
            { upsert: true }
        );
    } catch (err) {
        logger.error(`Error guardando config de grupo (${jid}): ${err.message}`);
    }
    return config;
}

async function deleteGroupProfile(jid) {
    delete dbCache[jid];
    if (global.useLocalDB) return;
    try {
        await Group.deleteOne({ id: jid });
        logger.info(`♻️ [LIMPIEZA] Perfil del grupo ${jid} eliminado de la base de datos.`);
    } catch (err) {
        logger.error(`Error eliminando perfil de grupo (${jid}): ${err.message}`);
    }
}
// --- FUNCIONES GLOBALES ---

function getGlobalConfig() {
    return globalConfigCache || { prefixes: ['!'], botName: 'JaimeV2' };
}

async function updateGlobalConfig(key, value) {
    if (!globalConfigCache) globalConfigCache = { id: 'global' };
    globalConfigCache[key] = value;

    if (global.useLocalDB) return globalConfigCache;

    try {
        await GlobalConfig.findOneAndUpdate({ id: 'global' }, { [key]: value }, { upsert: true });
    } catch (err) {
        logger.error(`Error guardando GlobalConfig: ${err.message}`);
    }
    return globalConfigCache;
}

// --- FUNCIONES DE USUARIO ---

async function initStats() {
    if (global.useLocalDB) return userCache;
    if (isInitialized && Object.keys(userCache).length > 0) return userCache;

    // 1. Obtener los perfiles existentes
    const users = await User.find({});
    for (const u of users) {
        userCache[u.id] = { ...u.toObject() };

        // --- 🧠 PRE-CARGA DE IDENTIDADES (JID MAP PERSISTENTE) ---
        // Al arrancar, memorizamos de inmediato quién es quién
        if (u.lid && u.phone) {
            const pnDigits = u.phone.split('@')[0];
            if (pnDigits.length < 15) { // Evitar envenenar con LIDs disfrazados de PN
                jidMap[u.lid] = u.phone;
                lidMap[u.phone] = u.lid;
            }
        }
    }

    // 2. Reportar la carga
    const lidsCargados = Object.keys(jidMap).length / 2; // (ida y vuelta)
    logger.info(`[DB] Cargados ${users.length} perfiles. Identidades conocidas: ${Math.floor(lidsCargados)}`);

    return userCache;
}

/**
 * Actualiza la información y estadísticas de un usuario
 * @param {string} userId - Clean Number (PN)
 * @param {boolean} isCommand - Si el mensaje fue un comando
 * @param {string} name - pushName del usuario
 * @param {string} chatId - ID del chat (grupo o privado)
 */
async function updateUser(userId, isCommand = false, name = null, lid = null, chatId = null) {
    // 1. Identificar si lo que recibimos es un LID o un PN
    // BUGFIX: Antes usaba length >= 15 que confundía teléfonos internacionales largos.
    const isLidInput = typeof userId === 'string' && userId.includes('@lid');
    const initialJid = isLidInput ? userId : (userId.endsWith('@s.whatsapp.net') ? userId : userId + '@s.whatsapp.net');

    const resolved = resolveJid(initialJid);
    const { getCleanNumber } = require('./group');
    const finalId = getCleanNumber(resolved);
    const resolvedIsLid = resolved.endsWith('@lid');

    // El "finalPhone" solo debe ser @s.whatsapp.net si REALMENTE es un PN JID
    const finalPhone = resolvedIsLid ? resolved : (resolved.endsWith('@s.whatsapp.net') ? resolved : (finalId + '@s.whatsapp.net'));

    // --- 🧬 LÓGICA DE FUSIÓN (LID -> PN) ---
    const originalId = getCleanNumber(userId);
    if (originalId !== finalId && originalId.length >= 14 && userCache[originalId] && finalId.length < 14) {
        const technicalProfile = userCache[originalId];

        if (!userCache[finalId]) {
            userCache[finalId] = { ...technicalProfile, id: finalId, phone: finalPhone, numero: finalId, lid: lid || technicalProfile.lid };
        } else {
            const realProfile = userCache[finalId];
            realProfile.messages += technicalProfile.messages;
            realProfile.commands += technicalProfile.commands;
        }

        if (!global.useLocalDB) User.deleteOne({ id: originalId }).catch(e => logger.error(`Error eliminando perfil LID: ${e.message}`));
        delete userCache[originalId];
        logger.info(`[FUSIÓN] Perfil ${originalId} fusionado en ${finalId}`);
    }

    if (!userCache[finalId]) {
        userCache[finalId] = {
            id: finalId,
            messages: 0,
            commands: 0,
            name: name || 'Usuario',
            economy: { wallet: 0, bank: 0, gems: 0, xp: 0, level: 1 },
            cooldowns: { lastDaily: null, lastWeekly: null, lastWork: null }
        };
    }

    const type = isCommand ? 'commands' : 'messages';
    userCache[finalId][type]++;

    const forbiddenNames = ['Mencionado', 'Respondido', 'Usuario', 'null', 'undefined', ''];
    if (name && !forbiddenNames.includes(name)) {
        userCache[finalId].name = name;
    }
    if (lid && lid.endsWith('@lid')) {
        userCache[finalId].lid = lid;
        // Actualizar mapas de identidad en caliente
        if (finalPhone) {
            jidMap[lid] = finalPhone;
            lidMap[finalPhone] = lid;
        }
    }

    // Si ahora tenemos el PN real y el campo phone era nulo o era un LID, actualizarlo
    const currentPhone = userCache[finalId].phone || "";
    const isCurrentPhoneInvalid = !currentPhone || currentPhone.endsWith('@lid') ||
        (currentPhone.endsWith('@s.whatsapp.net') && currentPhone.split('@')[0].length >= 15);

    if (isCurrentPhoneInvalid && !resolvedIsLid) {
        // Tenemos un número real: actualizar phone, numero y asegurarse de que lid se conserva
        userCache[finalId].phone = finalPhone;
        userCache[finalId].numero = finalId;
        if (lid) userCache[finalId].lid = lid;
    }

    // El LID siempre se actualiza si el caller nos lo pasa
    if (lid && lid.endsWith('@lid')) userCache[finalId].lid = lid;

    userCache[finalId].lastSeen = new Date();

    // --- 🚀 SISTEMA DE BUFFER (Escalabilidad) ---
    if (!statsBuffer.has(finalId)) {
        statsBuffer.set(finalId, {
            messages: 0,
            commands: 0,
            lastSeen: new Date(),
            name: userCache[finalId].name,
            lid: userCache[finalId].lid || null,
            phone: userCache[finalId].phone || null,
            numero: userCache[finalId].numero || null
        });
    }

    const buffer = statsBuffer.get(finalId);
    buffer[type]++;
    buffer.lastSeen = new Date();
    if (name) buffer.name = name;
    if (lid) buffer.lid = lid;
}

// Alias para mantener compatibilidad
const updateStats = (userId, type) => updateUser(userId, type === 'commands');
const updateUserStats = (userId, isCommand, name, lid, chatId) => updateUser(userId, isCommand, name, lid, chatId);

// getUser definida más abajo — se mantiene la versión completa (L548) que resuelve LIDs

async function deleteUserProfile(userId) {
    const { getCleanNumber } = require('./group');
    const cleanId = getCleanNumber(userId);

    // Eliminar de Cachés Generales
    delete userCache[cleanId];
    if (statsBuffer.has(cleanId)) statsBuffer.delete(cleanId);

    // Buscar y Eliminar también cualquier LID en JidMap y LidMap que apuntara a este perfil
    for (const [k, v] of Object.entries(jidMap)) {
        if (v === cleanId || v === cleanId + '@s.whatsapp.net') {
            delete jidMap[k];
            delete lidMap[v];
        }
    }

    if (global.useLocalDB) return;

    try {
        await User.deleteOne({ id: cleanId });
        logger.info(`♻️ [LIMPIEZA] Perfil de usuario ${cleanId} eliminado de la base de datos.`);
    } catch (err) {
        logger.error(`Error eliminando perfil de usuario (${cleanId}): ${err.message}`);
    }
}

/**
 * Persiste el buffer de estadísticas (bulkWrite a Mongo o FileWrite a LocalJSON)
 */
async function flushStats() {
    if (statsBuffer.size === 0) return;

    const ops = [];

    // 1. Vaciar el buffer a la memoria Cache local viva y preparar queries
    for (const [userId, data] of statsBuffer.entries()) {
        const update = {
            $inc: { messages: data.messages, commands: data.commands },
            $set: { lastSeen: data.lastSeen }
        };

        if (data.phone) update.$set.phone = data.phone;
        if (data.numero) update.$set.numero = data.numero;
        if (data.lid) update.$set.lid = data.lid;

        if (userCache[userId]) {
            if (userCache[userId].economy) update.$set.economy = userCache[userId].economy;
            if (userCache[userId].cooldowns) update.$set.cooldowns = userCache[userId].cooldowns;
        }

        ops.push({
            updateOne: {
                filter: { id: userId },
                update: update,
                upsert: true
            }
        });
    }

    // Limpiar buffer
    statsBuffer.clear();

    // 2. Dependiendo del entorno, guardar en disco o nube
    if (global.useLocalDB) {
        const dataPath = path.join(process.cwd(), 'database.json');
        try {
            const dump = {
                users: userCache,
                groups: dbCache,
                globalConfig: globalConfigCache,
                jidMap: jidMap
            };
            fs.writeFileSync(dataPath, JSON.stringify(dump, null, 2));
        } catch (err) {
            logger.error(`Error escribiendo database.json localmente: ${err.message}`);
        }
    } else {
        try {
            if (ops.length > 0) {
                await User.bulkWrite(ops);
                logger.info(`BulkWrite: ${ops.length} usuarios actualizados en DB.`);
            }
        } catch (err) {
            logger.error(`Error en BulkWrite MongoDB: ${err.message}`);
        }
    }
}

/**
 * Obtiene la configuración global de un usuario.
 * RESUELVE LIDs ANTES DE CONSULTAR: Asegura consistencia con perfiles fusionados.
 */
function getUser(userId) {
    if (!userId) return { id: userId, exists: false };

    // Si es un número largo (LID), intentamos resolverlo al PN antes de buscar
    let targetId = userId;
    if (userId.length >= 15) {
        const lidJid = userId + '@lid';
        const resolved = resolveJid(lidJid);
        if (resolved && resolved.endsWith('@s.whatsapp.net')) {
            const { getCleanNumber } = require('./group');
            targetId = getCleanNumber(resolved);
        }
    }

    return userCache[targetId] || { id: targetId, isGlobalBanned: false, isGlobalMuted: false, isAdmin: false, isPremium: false };
}

// --- FUNCIONES DE JID MAP ---

/**
 * Recolecta mapeos de identidad (LID/PN) de forma masiva y los guarda directamente en la colección User.
 */
async function harvestIdentities(participants) {
    if (!participants || !Array.isArray(participants)) return;
    const userOps = [];
    let harvested = 0;

    for (const p of participants) {
        const jid = p.id || p.jid;
        const lid = p.lid;

        if (lid && jid && lid.endsWith('@lid') && jid.endsWith('@s.whatsapp.net')) {
            if (jidMap[lid] !== jid) {
                jidMap[lid] = jid;
                lidMap[jid] = lid;

                const { getCleanNumber } = require('./group');
                const cleanId = getCleanNumber(jid);

                userOps.push({
                    updateOne: {
                        filter: { id: cleanId },
                        update: { $set: { id: cleanId, lid: lid, phone: jid, numero: cleanId } },
                        upsert: true
                    }
                });
                harvested++;
            }
        }
    }

    if (global.useLocalDB) return;

    if (userOps.length > 0) {
        try {
            await User.bulkWrite(userOps);
            logger.debug(`[HARVEST] ${harvested} identidades recolectadas integradas en Perfiles.`);
        } catch (e) {
            logger.error(`Error en Harvest: ${e.message}`);
        }
    }
}

function resolveJid(jid) {
    if (!jid) return null;
    const jidStr = jid.toString();
    const fullJid = jidStr.includes(':') ? jidStr.split(':')[0] + '@' + jidStr.split('@')[1] : jidStr;

    // Si es un LID, intentamos resolverlo a PN
    if (fullJid.endsWith('@lid')) {
        return jidMap[fullJid] || fullJid;
    }

    return fullJid;
}

async function saveJidMap(lid, pn) {
    if (!lid || !pn || !lid.endsWith('@lid') || !pn.endsWith('@s.whatsapp.net')) return;
    if (jidMap[lid] === pn) return;

    jidMap[lid] = pn;           // LID → PN (correcto)
    lidMap[pn] = lid;           // PN → LID en su propio mapa (corregido: antes era jidMap[pn] = lid)

    const { getCleanNumber } = require('./group');
    const lidClean = getCleanNumber(lid);
    const pnClean = getCleanNumber(pn);

    // Persistir directamente en el modelo de usuario principal (solo asegurar que existe)
    if (!global.useLocalDB) {
        try {
            await User.findOneAndUpdate(
                { id: pnClean },
                { $setOnInsert: { id: pnClean, name: 'Usuario' } },
                { upsert: true }
            );
            logger.debug(`[Identidad Guardada] ${lid} → ${pn}`);
        } catch (err) {
            logger.error(`Error guardando identidad (${lid}): ${err.message}`);
        }
    }

    lidMap[pn] = lid;

    // Si había un perfil bajo el LID, fusionarlo en el PN
    if (userCache[lidClean] && !userCache[pnClean]) {
        userCache[pnClean] = { ...userCache[lidClean], id: pnClean };
        delete userCache[lidClean];
        User.deleteOne({ id: lidClean }).catch(() => { });
        logger.info(`[JidMap] Cache ${lidClean} → ${pnClean}`);
    }

    // Actualizar el buffer pendiente si corresponde (el buffer solo necesita el id limpio)
    // No necesitamos actualizar lid/phone/numero en el buffer porque ya no existen en el esquema de User

}


/**
 * Escanea todos los grupos y participantes para sincronizar perfiles y JIDs
 * @param {object} sock - Instancia de Baileys
 * @param {boolean} deep - Si se debe forzar la descarga de metadata de cada grupo (lento)
 */
async function syncGroupsAndUsers(sock, deep = false) {
    try {
        // --- 🛡️ CONTROL DE RATE-LIMIT (Throttling persistente) ---
        const now = Date.now();
        const cooldown = (deep ? 60 : 15) * 60 * 1000; // 60 min si es deep, 15 min si es masivo

        if (!deep && (now - lastSyncTime < cooldown)) {
            const remaining = Math.ceil((cooldown - (now - lastSyncTime)) / 60000);
            logger.info(`[Throttling] Sincronización omitida (Próxima en ${remaining} min).`);
            return;
        }
        lastSyncTime = now;

        // Persistir el tiempo de sincronización de inmediato
        if (globalConfigCache) {
            globalConfigCache.lastSync = new Date(now);
            await GlobalConfig.findOneAndUpdate({ id: 'global' }, { lastSync: globalConfigCache.lastSync });
        }

        // Retardo inicial aumentado para evitar colapso en reconexiones rápidas
        if (!deep) await new Promise(res => setTimeout(res, 10000));

        logger.info(`Iniciando sincronización ${deep ? 'PROFUNDA' : 'masiva'} de usuarios...`);
        let groups = {};
        try {
            if (deep) {
                const participating = await sock.groupFetchAllParticipating();
                for (const jid of Object.keys(participating)) {
                    try {
                        const meta = await sock.groupMetadata(jid);
                        groups[jid] = meta;
                        await new Promise(res => setTimeout(res, 500)); // Evitar rate limit
                    } catch (e) {
                        logger.warn(`No se pudo obtener metadata de ${jid} en DeepSync`);
                    }
                }
            } else {
                groups = await sock.groupFetchAllParticipating();
            }
        } catch (e) {
            if (e.name === 'AbortError' || e.message.includes('aborted')) {
                logger.warn('Sincronización abortada por timeout (WhatsApp no respondió a tiempo). Se reintentará en segundo plano.');
                return;
            }
            throw e;
        }

        const userOps = [];
        const groupOps = [];
        let userCount = 0;
        let jidCount = 0;
        let discoveryCount = 0;
        let groupCount = 0;

        const { getCleanNumber } = require('./group');

        for (const [chatId, metadata] of Object.entries(groups)) {
            // Retro-alimentar el esquema de Grupos con sus nombres reales extraídos de metadata
            if (chatId.endsWith('@g.us')) {
                groupOps.push({
                    updateOne: {
                        filter: { id: chatId },
                        update: { $set: { name: metadata.subject || 'Grupo', description: metadata.desc?.toString() || '' } },
                        upsert: true
                    }
                });
                groupCount++;
            }

            if (metadata.participants) {
                for (const p of metadata.participants) {
                    const jid = p.id || p.jid;
                    const lid = p.lid;

                    if (!jid && !lid) continue; // Seguridad: Si no hay ID, saltar participante

                    // 1. Mapeo JID/LID (Prioridad absoluta)
                    if (lid && jid && lid.endsWith?.('@lid') && jid.endsWith?.('@s.whatsapp.net')) {
                        if (jidMap[lid] !== jid) {
                            jidMap[lid] = jid;
                            lidMap[jid] = lid;
                            const cleanId = getCleanNumber(jid);
                            userOps.push({
                                updateOne: {
                                    filter: { id: cleanId },
                                    update: { $set: { lid: lid, phone: jid, numero: cleanId } },
                                    upsert: false
                                }
                            });
                            jidCount++;
                            logger.info(`[DISCOVERY] ${lid} -> ${jid}`);
                        }
                    }

                    // 2. Identificar al usuario real
                    const resolved = resolveJid(lid || jid);
                    if (!resolved) continue; // Seguridad: Si la resolución falla, saltar

                    const cleanId = getCleanNumber(resolved);
                    const finalPhone = resolved.endsWith('@s.whatsapp.net') ? resolved : (resolved.endsWith('@lid') ? resolved : (cleanId + '@s.whatsapp.net'));

                    // --- 🧬 LÓGICA DE FUSIÓN (Sincronización Masiva) ---
                    if (lid && lid.endsWith?.('@lid')) {
                        const technicalId = getCleanNumber(lid);
                        if (technicalId !== cleanId && userCache[technicalId]) {
                            const technicalProfile = userCache[technicalId];

                            if (!userCache[cleanId]) {
                                userCache[cleanId] = { ...technicalProfile, id: cleanId, phone: finalPhone, numero: cleanId, lid: lid };
                                userOps.push({
                                    updateOne: {
                                        filter: { id: cleanId },
                                        update: { $set: userCache[cleanId] },
                                        upsert: true
                                    }
                                });
                            } else {
                                const realProfile = userCache[cleanId];
                                realProfile.messages += technicalProfile.messages;
                                realProfile.commands += technicalProfile.commands;

                                userOps.push({
                                    updateOne: {
                                        filter: { id: cleanId },
                                        update: { $inc: { messages: technicalProfile.messages, commands: technicalProfile.commands } }
                                    }
                                });
                            }

                            userOps.push({ deleteOne: { filter: { id: technicalId } } });
                            delete userCache[technicalId];
                            discoveryCount++;
                            logger.info(`[CLEANUP] Perfil LID ${technicalId} fusionado en PN ${cleanId}`);
                            continue;
                        }
                    }

                    // 3. Crear o actualizar perfil normal
                    if (!userCache[cleanId]) {
                        const newUser = {
                            id: cleanId,
                            phone: finalPhone,
                            numero: cleanId,
                            messages: 0,
                            commands: 0,
                            name: p.notify || 'Usuario',
                            lastSeen: new Date(),
                            lid: lid || null
                        };
                        userCache[cleanId] = newUser;
                        userOps.push({
                            updateOne: {
                                filter: { id: cleanId },
                                update: { $setOnInsert: newUser },
                                upsert: true
                            }
                        });
                        userCount++;
                    } else {
                        // Si ya existe pero tenía un LID feo en phone/numero, corregir
                        const user = userCache[cleanId];
                        const isCurrentPhoneLid = user.phone?.endsWith('@lid') || (user.phone?.split('@')[0].length >= 15);
                        if (user && isCurrentPhoneLid && finalPhone.endsWith('@s.whatsapp.net')) {
                            user.phone = finalPhone;
                            user.numero = cleanId;
                            user.lid = lid || user.lid;

                            userOps.push({
                                updateOne: {
                                    filter: { id: cleanId },
                                    update: { $set: { phone: finalPhone, numero: cleanId, lid: user.lid } }
                                }
                            });
                            discoveryCount++;

                            if (user.lid && user.lid.endsWith('@lid') && jidMap[user.lid] !== finalPhone) {
                                jidMap[user.lid] = finalPhone;
                                jidCount++;
                            }
                        }
                    }
                }
            }
        }

        // Ejecutar operaciones masivas
        if (userOps.length > 0) await User.bulkWrite(userOps);
        if (groupOps.length > 0) await Group.bulkWrite(groupOps);

        logger.info(`Sincronización masiva finalizada.`);
        logger.info(`- Nuevos mapeos LID/PN: ${jidCount}`);
        logger.info(`- Nuevos perfiles creados: ${userCount}`);
        logger.info(`- Perfiles actualizados con número real: ${discoveryCount}`);
        logger.info(`- Grupos parcheados al nuevo esquema: ${groupCount}`);

        // Programar cosecha periódica (cada 30 min) para mantener identidades al día (sin crear duplicados)
        if (!harvestIntervalRegistered) {
            harvestIntervalRegistered = true;
            setInterval(async () => {
                try {
                    // groupFetchAllNodes no existe en Baileys — usar groupFetchAllParticipating
                    const groups = await sock.groupFetchAllParticipating();
                    for (const id in groups) {
                        if (groups[id]?.participants) {
                            await harvestIdentities(groups[id].participants);
                        }
                    }
                } catch (e) { logger.debug(`[HarvestInterval] Error: ${e.message}`); }
            }, 30 * 60 * 1000);
        }

    } catch (err) {
        logger.error(`Error en sincronización masiva: ${err.message}`);
    }
}

module.exports = {
    initDB,
    getGroupConfig,
    updateGroupConfig,
    autoSyncGroup,
    initStats,
    updateStats, // Alias
    updateUserStats, // Alias
    updateUser,
    getUser,
    deleteUserProfile,
    deleteGroupProfile,
    flushStats,
    getGlobalConfig,
    updateGlobalConfig,
    resolveJid,
    saveJidMap,
    harvestIdentities,
    syncGroupsAndUsers,
    dbCache,
    userCache,
    jidMap,
    lidMap
};
