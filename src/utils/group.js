const config = require('../config/index');

// --- 📦 CACHE DE METADATA ---
const metadataCache = new Map();
const metadataPromises = new Map(); // Para evitar múltiples peticiones simultáneas ('Thundering herd')
const CACHE_TTL = 30 * 60 * 1000; // 30 minutos (Minimiza peticiones a WhatsApp)

/**
 * Obtiene la metadata de un grupo desde el cache o la descarga.
 */
const getCachedMetadata = async (sock, chat, force = false) => {
    if (!chat.endsWith('@g.us')) return null;

    const now = Date.now();
    const cached = metadataCache.get(chat);

    if (!force && cached && (now - cached.time < CACHE_TTL)) {
        return cached.data;
    }

    // --- NUEVO: Leer de la Base de Datos Local antes de pedir a WhatsApp ---
    if (!force) {
        if (!global.db) global.db = { groups: {} };
        const gDB = global.db.groups[chat];
        if (gDB && gDB.metadata) {
            // Si tenemos metadata en disco y tiene menos de 12 horas de antigüedad, usarla.
            if (now - (gDB.metadataTime || 0) < 12 * 60 * 60 * 1000) {
                // Actualizar RAM instatáneamente
                metadataCache.set(chat, { data: gDB.metadata, time: Date.now() });
                return gDB.metadata;
            }
        }
    }

    // Si ya hay una petición en vuelo, nos suscribimos a ella
    if (metadataPromises.has(chat)) {
        return metadataPromises.get(chat);
    }

    const fetchPromise = (async () => {
        try {
            const data = await sock.groupMetadata(chat);

            // --- 🔎 COSECHA DE IDENTIDADES (GOD MODE) ---
            if (data.participants) {
                const { harvestIdentities } = require('./db');
                if (harvestIdentities) harvestIdentities(data.participants).catch(() => { });
            }

            metadataCache.set(chat, { data, time: now });

            // Guardar en la base de datos física para la próxima vez
            if (!global.db) global.db = { groups: {} };
            if (!global.db.groups[chat]) global.db.groups[chat] = { id: chat, name: 'Grupo' };
            global.db.groups[chat].metadata = data;
            global.db.groups[chat].metadataTime = now;

            // --- 🚀 LIMPIEZA ACTIVA (Escalabilidad RAM) ---
            if (metadataCache.size > 100) {
                const oldest = metadataCache.keys().next().value;
                metadataCache.delete(oldest);
            }

            metadataPromises.delete(chat);
            return data;
        } catch (e) {
            console.error(`[CACHE ERROR]: No se pudo obtener metadata de ${chat}`, e);
            metadataPromises.delete(chat);
            return cached ? cached.data : null; // Fallback al cache viejo si falla
        }
    })();

    metadataPromises.set(chat, fetchPromise);
    return fetchPromise;
};

/**
 * Obtiene la metadata del grupo SOLO si está en caché.
 * Ideal para resoluciones rápidas que no pueden bloquear la cola de mensajes global.
 */
const getCachedMetadataOnly = (chat) => {
    if (!chat || !chat.endsWith('@g.us')) return null;
    const cached = metadataCache.get(chat);
    return cached ? cached.data : null;
};

/**
 * Invalida el cache de metadata de un grupo.
 * Útil tras expulsar o añadir participantes.
 */
const invalidateMetadataCache = (chat) => {
    if (chat) metadataCache.delete(chat);
};

/**
 * Normaliza un JID o número a una cadena de dígitos puros.
 */
const getCleanNumber = (jid) => {
    if (!jid) return '';
    let raw = '';
    if (typeof jid !== 'string') {
        raw = jid.id || jid.participant || (jid.key ? jid.key.participant || jid.key.remoteJid : jid.toString());
    } else {
        raw = jid;
    }
    // split(':') limpia los IDs de multidispositivo (importante para menciones)
    // split('@') limpia el dominio
    const clean = raw.split('@')[0].split(':')[0];
    // Retornamos solo dígitos para el @ del texto
    return clean.replace(/[^0-9]/g, '');
};

/**
 * Busca un participante en la lista usando resolución difusa de JID y LID.
 * Retorna el objeto participante y su ID real registrado en el grupo.
 */
const findParticipant = (participants, jid) => {
    if (!participants || !Array.isArray(participants) || participants.length === 0 || !jid) return null;

    const { resolveJid } = require('./db');
    const jidStr = jid.toString();
    const resolvedJid = resolveJid(jidStr);
    const targetPN = getCleanNumber(resolvedJid);

    let match = participants.find(p => {
        const pId = p.id || p.jid;
        if (!pId) return false;

        const pResolved = resolveJid(pId);
        if (pResolved === resolvedJid || pId === resolvedJid || pId === jidStr) return true;

        if (p.lid) {
            const pLidResolved = resolveJid(p.lid);
            if (pLidResolved === resolvedJid || p.lid === resolvedJid || p.lid === jidStr) return true;
        }

        const cleanPId = getCleanNumber(pId);
        if (targetPN && cleanPId === targetPN) return true;

        return false;
    });

    if (!match && targetPN) {
        match = participants.find(p => (p.id || p.jid || "").includes(targetPN));
    }

    if (match) {
        return {
            participant: match,
            id: match.id || match.jid
        };
    }

    return null;
};

/**
 * Verifica si un usuario es administrador del grupo u Owner del bot.
 */
const isAdmin = (participants, jid) => {
    if (!jid) return false;
    const { resolveJid } = require('./db');

    const jidStr = jid.toString();
    // 1. EL DUEÑO SIEMPRE ES ADMIN (Check rápido inicial)
    if (isOwner(jidStr, config.owners)) return true;

    const found = findParticipant(participants, jidStr);
    if (!found) return false;

    // 4. Comprobar rango de WhatsApp
    const p = found.participant;
    const adminStatus = p.admin || p.isAdmin || p.is_admin || p.rank;
    return (
        adminStatus === 'admin' ||
        adminStatus === 'superadmin' ||
        adminStatus === true ||
        found.isSuperAdmin === true
    );
};

/**
 * Verifica si un JID pertenece a un Owner configurado o es el propio bot.
 */
// Cache para el Set de Owners para evitar crear miles por segundo
let ownersSetCache = null;
let lastOwnersSource = "";
let lastExtraOwnersHash = "";

/**
 * Verifica si un JID pertenece a un Owner absoluto (El primero en el .env)
 * Este owner NUNCA puede ser removido por comandos.
 */
const isSupremeOwner = (jid) => {
    if (!jid) return false;
    const jidStr = typeof jid === 'string' ? jid : (jid.id || jid.participant || jid.key?.participant || jid.key?.remoteJid || jid).toString();
    const target = getCleanNumber(jidStr);

    const { resolveJid } = require('./db');
    const resolved = resolveJid(jidStr);
    const target2 = getCleanNumber(resolved);

    const firstOwner = (process.env.OWNER_NUMBER || "").split(',')[0] || "";
    const supreme = getCleanNumber(firstOwner);

    return supreme && (target === supreme || target2 === supreme);
};

/**
 * Verifica si un JID pertenece a un Owner configurado o es el propio bot.
 */
const isOwner = (jid, explicitOwners) => {
    if (!jid) return false;

    // 1. Resolver JID a string
    let jidStr = "";
    if (typeof jid === 'object') {
        if (jid.fromMe === true || jid.key?.fromMe === true) return true;
        jidStr = (jid.id || jid.participant || jid.key?.participant || jid.key?.remoteJid || jid).toString();
    } else {
        jidStr = jid.toString();
    }

    // Normalizar JID (quitar multidispositivo)
    const normalizedJid = jidStr.includes(':') ? jidStr.split(':')[0] + '@' + jidStr.split('@')[1] : jidStr;

    const { resolveJid, getGlobalConfig } = require('./db');
    const resolvedJid = resolveJid(normalizedJid);

    // 2. Extraer números limpios para fallback (compatibilidad con .env y legacy)
    const target1 = getCleanNumber(normalizedJid);
    const target2 = getCleanNumber(resolvedJid);

    // 3. Verificar contra el número del bot
    const botNum = getCleanNumber(global.botNumber || config.botNumber || "");
    if (botNum && (target1 === botNum || target2 === botNum)) return true;

    // 4. Cargar Owners (Sincronizado con DB)
    const ownersSource = process.env.OWNER_NUMBER || "";
    const globalConf = getGlobalConfig();
    const dbOwners = globalConf.extraOwners || [];
    const extraHash = dbOwners.join('|');

    if (!ownersSetCache || ownersSource !== lastOwnersSource || extraHash !== lastExtraOwnersHash) {
        const envOwners = ownersSource.split(',').map(n => getCleanNumber(n.trim())).filter(n => n.length > 0);
        const configOwners = (config.owners || []).map(o => getCleanNumber(o)).filter(o => o.length > 0);

        // El set contendrá: Números limpios (.env) Y JIDs completos (DB)
        ownersSetCache = new Set([...envOwners, ...configOwners, ...dbOwners]);
        lastOwnersSource = ownersSource;
        lastExtraOwnersHash = extraHash;
    }

    // 5. Coincidencia de Triple Capa
    // A. Match Directo por JID (Lo más robusto para LIDs)
    if (ownersSetCache.has(normalizedJid) || ownersSetCache.has(resolvedJid)) return true;

    // B. Match por ID crudo (antes del @)
    const rawId1 = normalizedJid.split('@')[0];
    const rawId2 = resolvedJid.split('@')[0];
    if (ownersSetCache.has(rawId1) || ownersSetCache.has(rawId2)) return true;

    // C. Match por Dígitos (Soporte para .env y números sin dominio)
    const digitsMatch = (num) => {
        if (!num || num.length < 8) return false;
        if (ownersSetCache.has(num)) return true;
        for (const owner of ownersSetCache) {
            if (owner.length >= 8 && (owner.endsWith(num) || num.endsWith(owner))) return true;
        }
        return false;
    };

    if (digitsMatch(target1) || digitsMatch(target2)) return true;

    // 6. Dueños explícitos (Prioridad manual)
    if (explicitOwners) {
        const explicitArray = Array.isArray(explicitOwners) ? explicitOwners : [explicitOwners];
        for (const o of explicitArray) {
            const cleanO = getCleanNumber(o);
            if (target1 === cleanO || target2 === cleanO) return true;
        }
    }

    return false;
};

/**
 * Obtiene el JID del objetivo (mencionado, citado o el remitente).
 */
const getTarget = (m, args = []) => {
    if (!m) return null;

    // 0. Si se pasa un número manual en los argumentos
    if (args.length > 0) {
        const manual = args[0].replace(/[^0-9]/g, '');
        if (manual.length >= 7 && manual.length <= 15) {
            return manual + '@s.whatsapp.net';
        }
    }

    const msg = m.message || m;
    const contextInfo = msg.extendedTextMessage?.contextInfo ||
        msg.imageMessage?.contextInfo ||
        msg.videoMessage?.caption ||
        msg.videoMessage?.contextInfo ||
        msg.documentMessage?.contextInfo ||
        msg.audioMessage?.contextInfo ||
        msg.contactMessage?.contextInfo;

    // 1. Si es respuesta a un mensaje
    if (contextInfo?.participant) {
        let p = contextInfo.participant;
        if (!p.includes('@')) p += '@s.whatsapp.net';
        return p;
    }

    // 2. Extracción de menciones nativas de WhatsApp
    let nativeMention = null;
    if (contextInfo?.mentionedJid && contextInfo.mentionedJid.length > 0) {
        nativeMention = contextInfo.mentionedJid[0];
    }

    // 3. 🛡️ BYPASS DE PRIVACIDAD (LID): Si WhatsApp ocultó el número, miramos el texto tipeado
    const rawText = m.body || (msg.conversation || msg.extendedTextMessage?.text || msg.imageMessage?.caption || msg.videoMessage?.caption || "");
    const typedMentions = (rawText.match(/@\d{7,16}/g) || []).map(num => num.substring(1) + '@s.whatsapp.net');

    let finalTarget = null;
    if (typedMentions.length > 0) {
        // Si no detectó mención nativa, o si la mención nativa es un LID encriptado, usamos lo que el usuario escribió
        if (!nativeMention || nativeMention.endsWith('@lid')) {
            finalTarget = typedMentions[0];
        }
    }

    if (!finalTarget && nativeMention) finalTarget = nativeMention;

    // 4. Si el mensaje viene de un chat individual, el objetivo suele ser el otro (remoteJid)
    // Pero si estamos en un grupo, remoteJid es el grupo, no el objetivo.
    const remoteJid = m.key?.remoteJid || '';
    if (remoteJid.endsWith('@s.whatsapp.net') || remoteJid.endsWith('@lid')) {
        finalTarget = remoteJid;
    }

    // 5. Fallback al remitente (Tú mismo)
    if (!finalTarget) {
        finalTarget = m.sender || m.key?.participant || m.participant;
    }

    if (finalTarget && typeof finalTarget === 'string') {
        if (!finalTarget.includes('@')) finalTarget += '@s.whatsapp.net';
    }

    return finalTarget;
};

/**
 * Verifica si el bot es administrador en el grupo.
 * OPTIMIZACIÓN: Siempre devolvemos true para que el bot INTENTE ejecutar la acción.
 * WhatsApp se encargará de rechazarla si realmente no somos admin.
 */
const botAdmin = (participants) => {
    return true;
};

/**
 * Formatea un JID a un formato legible: @+34 600 11 22 33
 */
const formatPhoneNumber = (jid) => {
    // Acepta un JID completo o un número limpio
    const num = (typeof jid === 'string' && !jid.includes('@'))
        ? jid
        : getCleanNumber(jid);

    if (!num || num.length < 7) return num || 'Desconocido';

    // Si detectamos un LID, intentamos resolverlo antes de formatear
    if (num.length >= 15) {
        const { resolveJid } = require('./db');
        const resolved = resolveJid(num + '@lid');
        if (resolved && resolved.endsWith('@s.whatsapp.net')) {
            const clean = resolved.split('@')[0].split(':')[0].replace(/[^0-9]/g, '');
            return formatPhoneNumber(clean);
        }
        // Fallback: Mostrar el ID como número normal aunque no tenga código de país
        return `+${num}`;
    }

    // Código de país (2 o 3 dígitos) + grupos de 3
    const cc = num.length > 11 ? num.slice(0, 3) : num.slice(0, 2);
    const rest = num.slice(cc.length);
    const chunks = rest.match(/.{1,3}/g) || [];
    return `+${cc} ${chunks.join(' ')}`;
};

/**
 * Intenta resolver un JID (especialmente LIDs) a un número de teléfono real
 * y devuelve la representación para el mensaje: @346... o nombre si lo conocemos
 */
const getDisplayNumber = (jid, participants = []) => {
    if (!jid) return '@Desconocido';
    const { resolveJid } = require('./db');
    const jidStr = typeof jid === 'object' ? (jid.id || jid.lid || jid.jid || '') : jid.toString();

    // 1. Intentar resolver vía DB (Identidad persistente)
    let resolved = resolveJid(jidStr);

    // 2. Si sigue siendo LID, intentar buscar en los participantes actuales del grupo (Caché vivo)
    if (resolved.endsWith('@lid') && participants.length > 0) {
        const found = participants.find(p => (p.id === jidStr || p.lid === jidStr) && (p.id?.endsWith('@s.whatsapp.net') || !p.id?.endsWith('@lid')));
        if (found) resolved = found.id;
    }

    const cleanNum = resolved.split('@')[0].split(':')[0].replace(/[^0-9]/g, '');

    // 3. Devolver @número (ya sea PN o los dígitos del LID)
    if (cleanNum.length >= 7) return `@${cleanNum}`;

    // fallback final si no hay nada
    return `@${cleanNum || 'Duda'}`;
}

/**
 * Envía un mensaje profesional con formato premium y menciones automáticas.
 */
const professionalResponse = async (sock, chat, text, mentions = [], options = {}) => {
    if (!sock || !chat || !text) return;
    const { resolveJid } = require('./db');
    const jidMap = global.db?.jidMap || {};

    // Extraer quoted y contextInfo
    const { quoted, contextInfo, ...otherOptions } = options;

    let rawMentions = Array.isArray(mentions)
        ? mentions.filter(Boolean)
        : (mentions ? [mentions] : []);

    const resolvedMentions = new Set();

    for (const raw of rawMentions) {
        if (typeof raw !== 'string') continue;

        let jid = raw;
        if (!jid.includes('@')) {
            jid = jid.length >= 15 ? `${jid}@lid` : `${jid}@s.whatsapp.net`;
        }

        let pn = resolveJid(jid);

        if (pn?.endsWith('@lid')) {
            const num = pn.split('@')[0].replace(/\D/g, '');
            if (num.length > 5) pn = num + '@s.whatsapp.net';
        }
        if (pn && pn.includes(':')) pn = pn.split(':')[0] + '@' + pn.split('@')[1];

        if (pn?.endsWith('@s.whatsapp.net')) {
            resolvedMentions.add(pn);
            // Doble Mención: Si conocemos su LID, lo añadimos también para que WhatsApp muestre el nombre real
            const lid = Object.keys(jidMap).find(k => jidMap[k] === pn && k.endsWith('@lid'));
            if (lid) resolvedMentions.add(lid);
        } else if (pn?.endsWith('@lid')) {
            resolvedMentions.add(pn);
            // Doble Mención: Si conocemos su PN, lo añadimos también
            const targetPN = jidMap[pn];
            if (targetPN) resolvedMentions.add(targetPN);
        }

        // Añadir el original como backup
        resolvedMentions.add(jid);
    }

    // Inyectar invisibles y procesar texto
    const suf = ['\u200B', '\u200C', '\u200D', '\uFEFF'][Math.floor(Math.random() * 4)];

    const content = {
        mentions: Array.from(resolvedMentions),
        contextInfo: contextInfo || {}
    };

    if (otherOptions.attachment) {
        // Si hay una imagen o video (GIF), lo adjuntamos y el texto pasa a ser el pie de foto (caption)
        Object.assign(content, otherOptions.attachment);
        content.caption = text + suf;
        delete otherOptions.attachment;
    } else {
        // Mensaje de texto plano
        content.text = text + suf;
    }

    // Usar la cola de mensajes para enviar de forma segura y natural
    const queue = require('./queue');
    return queue.enqueue(sock, chat, content, {
        quoted,
        ...otherOptions,
        instant: options.instant !== false // Default true, allow explicit false
    });
};

module.exports = {
    getCleanNumber, isAdmin, isOwner, isSupremeOwner, getTarget, botAdmin, formatPhoneNumber, getDisplayNumber, getCachedMetadata,
    getCachedMetadataOnly,
    invalidateMetadataCache, professionalResponse, findParticipant
};
