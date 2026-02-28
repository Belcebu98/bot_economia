const config = require('../config/index');

// --- 📦 CACHE DE METADATA ---
const metadataCache = new Map();
const metadataPromises = new Map(); // Para evitar múltiples peticiones simultáneas ('Thundering herd')
const CACHE_TTL = 5 * 60 * 1000; // 5 minutos

/**
 * Obtiene la metadata de un grupo desde el cache o la descarga.
 */
const getCachedMetadata = async (sock, chat) => {
    if (!chat.endsWith('@g.us')) return null;

    const now = Date.now();
    const cached = metadataCache.get(chat);

    if (cached && (now - cached.time < CACHE_TTL)) {
        return cached.data;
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
                harvestIdentities(data.participants).catch(() => { });
            }

            metadataCache.set(chat, { data, time: now });

            // --- 🚀 LIMPIEZA ACTIVA (Escalabilidad) ---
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
 * Verifica si un usuario es administrador del grupo u Owner del bot.
 */
const isAdmin = (participants, jid) => {
    if (!jid) return false;
    const { resolveJid } = require('./db');

    const jidStr = jid.toString();
    // 1. EL DUEÑO SIEMPRE ES ADMIN (Check rápido inicial)
    if (isOwner(jidStr, config.owners)) return true;

    if (!participants || !Array.isArray(participants) || participants.length === 0) return false;

    // 2. Normalizar el JID para búsqueda
    const resolvedJid = resolveJid(jidStr);
    const targetPN = getCleanNumber(resolvedJid);
    const targetLID = resolvedJid.endsWith('@lid') ? resolvedJid : (jidStr.endsWith('@lid') ? jidStr : null);

    // 3. Buscar por PN o por LID
    const found = participants.find(p => {
        const pId = p.id || p.jid;
        const pLid = p.lid;
        if (!pId) return false;

        // Coincidencia por Número de Teléfono
        if (targetPN && getCleanNumber(pId) === targetPN) return true;

        // Coincidencia por LID
        if (targetLID && (pLid === targetLID || pId === targetLID)) return true;

        return false;
    });

    if (!found) return false;

    // 4. Si lo encontramos, re-verificar si es Owner (por si su PN mapeado en el grupo lo es)
    if (isOwner(found.id || found.jid || found.lid, config.owners)) return true;

    // 5. Comprobar rango de WhatsApp
    const adminStatus = found.admin || found.isAdmin || found.is_admin || found.rank;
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
const isOwner = (jid, owners) => {
    if (!jid) return false;
    const { resolveJid } = require('./db');

    // 1. Si es mensaje del bot, es owner
    if (typeof jid === 'object' && (jid.fromMe === true || jid.key?.fromMe === true)) return true;

    const jidStr = jid.toString();
    const resolved = resolveJid(jidStr);

    // 2. Extraer números limpios de ambas identidades (LID y PN si existe)
    const target1 = getCleanNumber(jidStr);
    const target2 = getCleanNumber(resolved);

    // 3. Verificar contra el número del bot
    const botNum = getCleanNumber(global.botNumber || config.botNumber || "");
    if (botNum && (target1 === botNum || target2 === botNum)) return true;

    // 4. Cargar lista de dueños (Clean Numbers)
    const envOwners = (process.env.OWNER_NUMBER || "").split(',').map(n => getCleanNumber(n.trim())).filter(n => n.length > 0);
    const ownersArray = Array.isArray(owners) ? owners : (owners ? [owners] : []);
    const configOwners = (ownersArray.length > 0 ? ownersArray : (config.owners || [])).map(o => getCleanNumber(o)).filter(o => o.length > 0);

    const allOwners = new Set([...envOwners, ...configOwners]);

    // 5. Coincidencia en cualquiera de las identidades
    return allOwners.has(target1) || allOwners.has(target2);
};

/**
 * Obtiene el JID del objetivo (mencionado, citado o el remitente).
 */
const getTarget = (m) => {
    if (!m || !m.message) return null;

    const msg = m.message;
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
        if (p.includes('@lid')) {
            const num = p.split(':')[0].replace(/[^0-9]/g, '');
            if (num.length > 5) p = num + '@s.whatsapp.net';
        }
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

    // --- 🛡️ PARCHE GLOBAL ANTI-LID ---
    // Forzamos que la salida SIEMPRE tenga estructura de PN (@s.whatsapp.net)
    // para que las menciones y la interfaz azul funcionen perfectamente.
    if (finalTarget && typeof finalTarget === 'string') {
        if (finalTarget.includes('@lid')) {
            const num = finalTarget.split(':')[0].replace(/[^0-9]/g, '');
            if (num.length > 5) finalTarget = num + '@s.whatsapp.net';
        }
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
            const clean = resolved.split('@')[0];
            return formatPhoneNumber(clean);
        }
        // Shielding: Mostrar solo el final del ID si no hay resolución
        return `ID-..${num.slice(-4)}`;
    }

    // Código de país (2 o 3 dígitos) + grupos de 3
    const cc = num.length > 11 ? num.slice(0, 3) : num.slice(0, 2);
    const rest = num.slice(cc.length);
    const chunks = rest.match(/.{1,3}/g) || [];
    return `+${cc} ${chunks.join(' ')}`;
};

/**
 * Intenta resolver un JID (especialmente LIDs) a un número de teléfono real
 * y devuelve la representación para el mensaje: @346...
 */
const getDisplayNumber = (jid, participants = []) => {
    if (!jid) return 'Desconocido';
    const { resolveJid } = require('./db');
    const jidStr = jid.toString();

    let resolved = resolveJid(jidStr);

    // 1. Si sigue siendo LID, buscar en los participantes actuales del contexto
    if (resolved?.endsWith('@lid') && Array.isArray(participants) && participants.length > 0) {
        const p = participants.find(part => part.lid === resolved || part.id === resolved);
        if (p) {
            if (p.id?.endsWith('@s.whatsapp.net')) resolved = p.id;
            else if (p.lid?.endsWith('@s.whatsapp.net')) resolved = p.lid;
        }
    }

    // Si después de todo sigue siendo un LID irresoluble, NO inventamos un número.
    // Inventar un número usando los 17 dígitos del LID causa menciones rotas y estéticamente feas.
    if (resolved?.endsWith('@lid')) {
        return '@??';
    }

    const cleanNumber = getCleanNumber(resolved || jid);
    if (!cleanNumber) return '@Desconocido';

    // Devolver SIEMPRE el número crudo COMPLETO. 
    // WhatsApp REQUIERE que el texto coincida de forma exacta e ininterrumpida
    // con los dígitos del JID para pintar la etiqueta de color AZUL e interactiva.
    // Si cortamos los números largos (LIDs), WhatsApp rompe la mención y vemos el ID crudo feo.
    return `@${cleanNumber}`;
};

/**
 * Envía un mensaje profesional con formato premium y menciones automáticas.
 */
const professionalResponse = async (sock, chat, text, mentions = [], options = {}) => {
    if (!sock || !chat || !text) return;
    const { resolveJid, jidMap } = require('./db');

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
            const lid = Object.keys(jidMap).find(k => jidMap[k] === pn && k.endsWith('@lid'));
            if (lid) resolvedMentions.add(lid);
        } else if (pn) {
            resolvedMentions.add(pn);
        }
    }

    // Inyectar invisibles y procesar texto
    const suf = ['\u200B', '\u200C', '\u200D', '\uFEFF'][Math.floor(Math.random() * 4)];

    const content = {
        text: text + suf,
        mentions: Array.from(resolvedMentions),
        contextInfo: contextInfo || {}
    };

    return sock.sendMessage(chat, content, { quoted, ...otherOptions });
};

module.exports = {
    getCleanNumber, isAdmin, isOwner, getTarget, botAdmin, formatPhoneNumber, getDisplayNumber, getCachedMetadata,
    getCachedMetadataOnly,
    invalidateMetadataCache, professionalResponse
};
