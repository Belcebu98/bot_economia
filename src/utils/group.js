const config = require('../config/index');
const { getCleanNumber, resolveJid } = require('./resolver');
const { isOwner, isAdmin } = require('./permission');

/**
 * Utilidades de Grupos y Mensajería
 * Encargado de la metadata de grupos, envío de respuestas y búsqueda de participantes.
 */

// --- 📦 CACHE DE METADATA ---
const metadataCache = new Map();
const metadataPromises = new Map();
const CACHE_TTL = 30 * 60 * 1000;

const group = {
    /**
     * Obtiene la metadata de un grupo desde el cache o WhatsApp.
     */
    getCachedMetadata: async (sock, chat, force = false) => {
        if (!chat.endsWith('@g.us')) return null;

        const now = Date.now();
        const cached = metadataCache.get(chat);

        if (!force && cached && (now - cached.time < CACHE_TTL)) {
            return cached.data;
        }

        if (metadataPromises.has(chat)) return metadataPromises.get(chat);

        const fetchPromise = (async () => {
            try {
                const data = await sock.groupMetadata(chat);
                metadataCache.set(chat, { data, time: now });

                // Guardado pasivo en DB para persistencia entre reinicios
                if (global.db) {
                    if (!global.db.groups[chat]) global.db.groups[chat] = { id: chat };
                    global.db.groups[chat].metadata = data;
                    global.db.groups[chat].metadataTime = now;
                }

                metadataPromises.delete(chat);
                return data;
            } catch (e) {
                metadataPromises.delete(chat);
                return cached ? cached.data : null;
            }
        })();

        metadataPromises.set(chat, fetchPromise);
        return fetchPromise;
    },

    /**
     * Obtiene la metadata solo si ya está cargada (Fast RAM Read).
     */
    getCachedMetadataOnly: (chat) => {
        return metadataCache.get(chat)?.data || null;
    },

    /**
     * Busca un participante de forma inteligente (soporta LIDs y PNs).
     */
    findParticipant: (participants, jid) => {
        if (!participants || !jid) return null;
        const target = resolveJid(jid);
        const targetClean = getCleanNumber(target);

        const match = participants.find(p => {
            const pId = p.id || p.jid;
            return pId === target || p.lid === target || getCleanNumber(pId) === targetClean;
        });

        return match ? { participant: match, id: match.id || match.jid } : null;
    },

    /**
     * Obtiene el JID objetivo de un mensaje (mencionado, citado o remitente).
     */
    getTarget: (m, args = []) => {
        if (args[0]?.replace(/\D/g, '').length >= 10) {
            return args[0].replace(/\D/g, '') + '@s.whatsapp.net';
        }
        const quoted = m.message?.extendedTextMessage?.contextInfo?.participant;
        if (quoted) return quoted;

        const mention = m.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
        if (mention) return mention;

        return m.sender || m.key.participant || m.participant;
    },

    /**
     * Genera la representación visual de un número (@dígitos).
     */
    getDisplayNumber: (jid, participants = []) => {
        const resolved = resolveJid(jid);
        const clean = getCleanNumber(resolved);
        return clean.length >= 7 ? `@${clean}` : '@Desconocido';
    },

    /**
     * Envía una respuesta con menciones automáticas y formato premium.
     */
    professionalResponse: async (sock, chat, text, mentions = [], options = {}) => {
        const queue = require('./queue');
        const resolvedMentions = [];

        for (const m of (Array.isArray(mentions) ? mentions : [mentions])) {
            if (!m) continue;
            const resolved = resolveJid(m);
            if (resolved.endsWith('@s.whatsapp.net')) resolvedMentions.push(resolved);
        }

        const content = {
            text: text + '\u200B',
            mentions: [...new Set(resolvedMentions)],
            contextInfo: options.contextInfo || {}
        };

        if (options.attachment) {
            Object.assign(content, options.attachment);
            content.caption = content.text;
            delete content.text;
        }

        return queue.enqueue(sock, chat, content, { quoted: options.quoted });
    }
};

module.exports = {
    ...group,
    getCleanNumber,
    resolveJid,
    isOwner,
    isAdmin
};
