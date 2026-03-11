const config = require('../config/index');
const { getCleanNumber, formatPhoneNumber, resolveJid } = require('./db');
// resolveJid se importa de db.js que tiene la versión más completa (prioriza @s.whatsapp.net)
const { isOwner, isAdmin } = require('./permission');
const User = require('../database/models/User');
const logger = require('./logger');

/**
 * Utilidades de Grupos y Mensajería
 * Encargado de la metadata de grupos, envío de respuestas y búsqueda de participantes.
 */

// --- 📦 CACHE DE METADATA ---
const metadataCache = new Map();
const metadataPromises = new Map();
const CACHE_TTL = 2 * 60 * 60 * 1000; // 2 Horas para aprovechar los 4GB RAM

// --- 📦 CACHE LID -> JID (para resolver usuarios en comunidades) ---
const lidToJidCache = new Map();
const LID_CACHE_TTL = 5 * 60 * 1000; // 5 minutos
const MAX_LID_CACHE_SIZE = 1000; // Limitar tamaño para evitar memory leak

/**
 * Limpia entradas antiguas del cache LID -> JID
 */
function cleanupLidCache() {
    if (lidToJidCache.size < MAX_LID_CACHE_SIZE) return;

    const entries = [...lidToJidCache.entries()];
    // Ordenar por timestamp (más antiguos primero)
    entries.sort((a, b) => a[1].ts - b[1].ts);
    // Eliminar las 50% más antiguas
    const toRemove = entries.slice(0, Math.floor(MAX_LID_CACHE_SIZE / 2));
    toRemove.forEach(([k]) => lidToJidCache.delete(k));
    logger.debug(`[lidToJidCache] Limpiadas ${toRemove.length} entradas antiguas`);
}

const group = {
    /**
     * Invalida el caché de metadata de un grupo.
     */
    invalidateMetadataCache: (chat) => {
        metadataCache.delete(chat);
        metadataPromises.delete(chat);
    },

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
                    const { getGroupConfig } = require('./db');
                    const config = getGroupConfig(chat);
                    // Actualizamos nombre si ha cambiado
                    if (data.subject && data.subject !== config.name) {
                        const Group = require('../database/models/Group');
                        config.name = data.subject;
                        Group.upsert(config);
                    }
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
     * Resuelve la identidad real de un JID (especialmente LID a número real)
     * basándose en los participantes del grupo.
     */
    resolveIdentity: (jid, participants = []) => {
        if (!jid) return null;

        const raw = String(jid);
        const resolved = resolveJid(raw);

        if (resolved && resolved.endsWith('@s.whatsapp.net')) return resolved;

        if (resolved && resolved.endsWith('@lid') && Array.isArray(participants) && participants.length > 0) {
            const p = participants.find(x => {
                const pid = x?.id || x?.jid || x?.participant;
                return x?.lid === resolved || pid === resolved;
            });

            const candidate = p?.id || p?.jid || p?.participant;
            if (candidate && String(candidate).endsWith('@s.whatsapp.net')) {
                if (global.db && !global.db.jidMap[resolved]) {
                    global.db.jidMap[resolved] = candidate;
                }
                return candidate;
            }
        }

        return resolved;
    },

    /**
     * Obtiene el JID objetivo de un mensaje (mencionado, citado o remitente).
     */
    getTarget: (m, args = []) => {
        const normalize = (value) => {
            if (!value) return null;
            const raw = String(value).trim();
            if (!raw) return null;

            // JID explícito
            if (raw.includes('@')) {
                const resolved = resolveJid(raw);
                if (resolved && resolved.endsWith('@s.whatsapp.net')) return resolved;

                // Si sigue en @lid o es un ID interno, intentar resolver con participantes
                const lid = (raw.endsWith('@lid') || resolved?.endsWith?.('@lid')) ? (raw.endsWith('@lid') ? raw : resolved) : null;
                if (lid) {
                    const participants = m?.participants || m?.metadata?.participants || [];
                    const p = participants.find(x => {
                        const pid = x?.id || x?.jid || x?.participant;
                        return x?.lid === lid || pid === lid;
                    });
                    const candidate = p?.jid || p?.id || p?.participant;
                    if (candidate && String(candidate).endsWith('@s.whatsapp.net')) return candidate;
                }
            }

            // @numero o numero plano
            const clean = raw.replace(/[^\d]/g, '');
            if (clean.length >= 7) return `${clean}@s.whatsapp.net`;

            return null;
        };

        const parseBodyArgs = () => {
            const body = (m?.body || '').trim();
            if (!body) return [];
            const parts = body.split(/\s+/);
            return parts.length > 1 ? parts.slice(1) : [];
        };

        // 1) Mención directa (prioridad máxima)
        const mentioned = m?.mentioned?.[0]
            || m?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
        const mentionedTarget = normalize(mentioned);
        if (mentionedTarget) {
            logger.debug(`[getTarget] Encontrado por Mención: ${mentionedTarget}`);
            return mentionedTarget;
        }

        // 2) Usuario citado/reply (Búsqueda profunda)
        // Revisamos tanto el objeto inyectado por messageHandler (m.quoted) como el nativo de Baileys
        const quoted = m?.quoted?.sender
            || m?.message?.extendedTextMessage?.contextInfo?.participant
            || m?.message?.imageMessage?.contextInfo?.participant
            || m?.message?.videoMessage?.contextInfo?.participant
            || m?.message?.stickerMessage?.contextInfo?.participant
            || m?.message?.documentMessage?.contextInfo?.participant
            || m?.message?.audioMessage?.contextInfo?.participant
            || m?.message?.contactMessage?.contextInfo?.participant;

        const quotedTarget = normalize(quoted);
        if (quotedTarget) {
            logger.debug(`[getTarget] Encontrado por Citado: ${quotedTarget}`);
            return quotedTarget;
        }

        // 3) Argumentos del comando (.comando @123 / .comando 123 / .comando 123@s.whatsapp.net)
        const sourceArgs = (Array.isArray(args) && args.length > 0) ? args : parseBodyArgs();
        for (const arg of sourceArgs) {
            const argTarget = normalize(arg);
            if (argTarget) return argTarget;
        }

        // 4) Fallback: remitente
        return normalize(m?.sender || m?.key?.participant || m?.participant)
            || (m?.sender || m?.key?.participant || m?.participant);
    },

    /**
     * Obtiene el JID válido para menciones (@s.whatsapp.net)
     */
    getMentionJid: (jid) => {
        if (!jid) return null;
        const raw = String(jid);

        // Priorizar si ya es un JID válido
        if (raw.endsWith?.('@s.whatsapp.net')) return raw;

        const resolved = resolveJid(raw);
        if (!resolved) return null;

        // Si ya es un JID válido, devolverlo
        if (resolved.endsWith('@s.whatsapp.net')) return resolved;
        if (resolved.endsWith('@lid') || raw.endsWith('@lid')) return null;

        // Si es un número limpio, formarlo como JID (@123 / 123)
        const clean = getCleanNumber(raw);
        if (clean.length >= 7) return `${clean}@s.whatsapp.net`;

        return null;
    },

    /**
     * Genera representación visual estilo mención: @numero
     * (solicitado para usar arroba en la mayoría de casos)
     */
    getDisplayNumber: (jid, participants = []) => {
        if (!jid) return '@Desconocido';

        const raw = String(jid);

        // 1) Intentar resolver PN si llega como LID o JID crudo
        const resolved = resolveJid(raw);
        if (resolved && resolved.endsWith('@s.whatsapp.net')) {
            const clean = getCleanNumber(resolved);
            if (clean.length >= 7) return `@${clean}`;
        }

        // 2) Si sigue siendo LID, buscar en participantes
        if (raw.endsWith('@lid') || resolved?.endsWith?.('@lid')) {
            const lid = raw.endsWith('@lid') ? raw : resolved;
            const p = (participants || []).find(x => x?.lid === lid || x?.id === lid || x?.jid === lid);

            const candidate = p?.id || p?.jid;
            if (candidate && String(candidate).endsWith('@s.whatsapp.net')) {
                const cleanCandidate = getCleanNumber(candidate);
                if (cleanCandidate.length >= 7) return `@${cleanCandidate}`;
            }

            // Fallback: buscar en base de datos User si existe mapeo LID -> JID
            try {
                // Usar cache para evitar consultas repetidas a la BD
                const now = Date.now();
                let cachedJid = lidToJidCache.get(lid);

                // Verificar que el cache tiene el formato correcto (objeto con jid y ts)
                if (cachedJid && typeof cachedJid === 'object' && cachedJid.jid && cachedJid.ts) {
                    if ((now - cachedJid.ts) < LID_CACHE_TTL) {
                        const cleanCached = getCleanNumber(cachedJid.jid);
                        // Revalidar que el JID cacheado sigue siendo válido (formato correcto)
                        if (cleanCached.length >= 7 && cachedJid.jid.endsWith('@s.whatsapp.net')) {
                            return `@${cleanCached}`;
                        }
                        // JID inválido, eliminar del cache y buscar en DB
                        lidToJidCache.delete(lid);
                    } else {
                        // TTL expirado, eliminar entrada antigua
                        lidToJidCache.delete(lid);
                    }
                }

                // Limpiar cache si está muy lleno (solo cuando excede el límite por 50%)
                if (lidToJidCache.size >= MAX_LID_CACHE_SIZE * 1.5) {
                    cleanupLidCache();
                }

                // Buscar en base de datos User si existe mapeo LID -> JID
                const userByLid = User.get(lid);
                if (userByLid?.jid && userByLid.jid.endsWith('@s.whatsapp.net')) {
                    // Guardar en cache con timestamp de la DB para detectar cambios
                    lidToJidCache.set(lid, { jid: userByLid.jid, ts: now, dbTs: userByLid.updatedAt || now });
                    const cleanDb = getCleanNumber(userByLid.jid);
                    if (cleanDb.length >= 7) return `@${cleanDb}`;
                }
            } catch (e) {
                logger.warn(`[getDisplayNumber] Error consultando User DB: ${e.message}`);
            }

            // Fallback final: mostrar número con prefijo user_ para mantener consistencia y debuggabilidad
            const lidId = lid.split('@')[0];
            return `@user_${lidId}`;
        }

        // 3) Limpieza final para JIDs de WhatsApp normales
        const cleanFinal = getCleanNumber(raw);
        return cleanFinal.length >= 7 ? `@${cleanFinal}` : `@${raw.split('@')[0]}`;
    },

    /**
     * Envía una respuesta con menciones automáticas y formato premium.
     * Soporta tanto m.reply como sock.sendMessage para menciones.
     * @param {Object} sock - El socket de WhatsApp
     * @param {string|Object} chatOrM - El chat JID o el mensaje m
     * @param {string} text - El texto a enviar
     * @param {Array} mentions - Array de JIDs para mencionar
     * @param {Object} options - Opciones adicionales
     */
    professionalResponse: async (sock, chatOrM, text, mentions = [], options = {}) => {
        // Detectar si el segundo parámetro es m (mensaje) o chat (string)
        const isM = chatOrM && typeof chatOrM === 'object' && chatOrM.key && chatOrM.key.remoteJid;
        const m = isM ? chatOrM : (options.m || null);
        const chat = isM ? m.key.remoteJid : chatOrM;

        // Si tenemos m, intentar usar m.reply para mejor soporte de menciones
        if (m && typeof m.reply === 'function') {
            const resolvedMentions = [];
            const { getMentionJid, resolveJid, resolveIdentity, getCachedMetadata } = group;

            const normalizeMentionText = (rawText) => {
                if (!rawText || typeof rawText !== 'string') return '';
                return rawText
                    .replace(/@?(\d{7,20})@s\.whatsapp\.net/gi, '@$1')
                    .replace(/@?([a-z0-9._-]+)(?::\d+)?@lid/gi, '@user_$1');
            };

            // Intentar obtener participantes para mejor resolución de LID -> JID
            let participants = [];
            if (chat.endsWith('@g.us')) {
                try {
                    const metadata = await getCachedMetadata(sock, chat, false);
                    participants = metadata?.participants || [];
                } catch (e) {
                    // Ignorar errores de metadata
                }
            }

            // Procesar mentions: usar resolveIdentity para convertir a JID válido
            for (const men of (Array.isArray(mentions) ? mentions : [mentions])) {
                if (!men) continue;

                // Intentar resolver primero con resolveIdentity (si hay participants)
                let jid = null;
                if (participants.length > 0) {
                    jid = resolveIdentity(men, participants);
                }

                // Fallback a getMentionJid y resolveJid
                if (!jid || !jid.endsWith('@s.whatsapp.net')) {
                    jid = getMentionJid(men);
                }
                if (!jid || !jid.endsWith('@s.whatsapp.net')) {
                    jid = resolveJid(men);
                }

                // Si sigue sin ser JID válido pero es un número, formatearlo
                if (jid && !jid.endsWith('@s.whatsapp.net') && !jid.endsWith('@lid')) {
                    const clean = String(jid).replace(/\D/g, '');
                    if (clean.length >= 7) {
                        jid = `${clean}@s.whatsapp.net`;
                    }
                }

                if (jid && (jid.endsWith('@s.whatsapp.net') || jid.includes('@s.whatsapp.net'))) {
                    resolvedMentions.push(jid);
                }
            }

            const normalizedText = normalizeMentionText(text);

            try {
                await m.reply(normalizedText, { mentions: [...new Set(resolvedMentions)] });
            } catch (e) {
                logger.error(`[professionalResponse] m.reply failed: ${e.message}`);
                // Fallback to sock.sendMessage
                await sock.sendMessage(m.key.remoteJid, {
                    text: normalizedText,
                    mentions: [...new Set(resolvedMentions)]
                }, { quoted: options.quoted });
            }
            return;
        }

        // Original: sock.sendMessage path (fallback)
        const queue = require('./queue');
        const resolvedMentions = [];
        const { getMentionJid } = group;

        const normalizeMentionText = (rawText) => {
            if (!rawText || typeof rawText !== 'string') return '';
            return rawText
                .replace(/@?(\d{7,20})@s\.whatsapp\.net/gi, '@$1')
                .replace(/@?([a-z0-9._-]+)(?::\d+)?@lid/gi, '@user_$1'); // Coincide con getDisplayNumber
        };

        const extractJidsFromText = (rawText) => {
            if (!rawText || typeof rawText !== 'string') return [];
            const found = [];
            const jidRegex = /@?(\d{7,20})@(s\.whatsapp\.net|lid)/gi;
            const plainMentionRegex = /(^|\s)@(\d{7,20})(?=\s|$|[.,;:!?])/g;
            let match;
            while ((match = jidRegex.exec(rawText)) !== null) {
                const number = match[1];
                const domain = match[2];
                found.push(`${number}@${domain}`);
            }

            while ((match = plainMentionRegex.exec(rawText)) !== null) {
                const number = match[2];
                found.push(`${number}@s.whatsapp.net`);
            }
            return found;
        };

        // Procesar mentions: usar getMentionJid para convertir a JID válido
        for (const m of (Array.isArray(mentions) ? mentions : [mentions])) {
            if (!m) continue;

            // Intentar obtener JID válido
            let jid = getMentionJid(m);
            if (!jid) {
                // Fallback: resolver directamente
                jid = resolveJid(m);
            }

            if (jid && jid.endsWith('@s.whatsapp.net')) {
                resolvedMentions.push(jid);
            }
        }

        // También extraer JIDs del texto
        for (const jidInText of extractJidsFromText(text)) {
            const resolved = resolveJid(jidInText);
            if (resolved && resolved.endsWith('@s.whatsapp.net')) resolvedMentions.push(resolved);
        }

        const normalizedText = normalizeMentionText(text);

        const content = {
            text: normalizedText + '\u200B',
            mentions: [...new Set(resolvedMentions)],
            contextInfo: options.contextInfo || {}
        };

        if (options.attachment) {
            const mediaKey = Object.keys(options.attachment).find(k => k !== 'mimetype' && k !== 'fileName' && k !== 'caption');

            if (mediaKey) {
                // Solo añadir caption si el tipo de media lo soporta
                if (['image', 'video', 'document'].includes(mediaKey)) {
                    content.caption = content.text;
                }
                delete content.text;
                Object.assign(content, options.attachment);
            }
        }

        return queue.enqueue(sock, chat, content, { quoted: options.quoted });
    },

    /**
     * Verifica si el bot es administrador del grupo.
     */
    botAdmin: async (sock, chat) => {
        try {
            let metadata = await group.getCachedMetadata(sock, chat);
            if (!metadata) {
                logger.warn(`[botAdmin] Metadata no disponible para ${chat}`);
                return false;
            }

            // Obtener botJid de múltiples formas posibles
            let botJid = sock.user?.id;
            if (!botJid) {
                logger.error(`[botAdmin] sock.user.id no disponible`);
                return false;
            }

            // Limpiar botJid: remove :xx suffix
            botJid = botJid.split(':')[0];
            if (!botJid.endsWith('@s.whatsapp.net') && !botJid.endsWith('@g.us')) {
                botJid = botJid + '@s.whatsapp.net';
            }

            const participants = metadata.participants || [];
            if (!participants || participants.length === 0) {
                logger.warn(`[botAdmin] Sin participantes en metadata para ${chat}`);
                return false;
            }

            // En comunidades, los participantes están en @lid
            // Intentar mapear el PN del bot a LID
            const isComm = chat.includes('120363'); // Formato de comunidad
            let botLid = null;

            if (isComm && global.db?.jidMap) {
                // Buscar inverso: si existe un LID que mapea a este PN
                for (const [lid, pn] of Object.entries(global.db.jidMap)) {
                    if (pn === botJid) {
                        botLid = lid;
                        logger.debug(`[botAdmin] Bot PN ${botJid} mapeado a LID ${botLid}`);
                        break;
                    }
                }
            }

            // Buscar bot con máxima flexibilidad
            const bot = participants.find(p => {
                const pId = (p.id || p.jid || '').toString();
                if (!pId) return false;

                // Intentar PN directo
                if (pId === botJid) return true;
                if (pId.split(':')[0] === botJid.split(':')[0]) return true;

                // Intentar LID si lo tenemos
                if (botLid && pId === botLid) return true;
                if (botLid && pId.split(':')[0] === botLid.split(':')[0]) return true;

                // Comparar números limpios (sin @, sin sufijos)
                const pIdClean = pId.split('@')[0].split(':')[0];
                const botClean = botJid.split('@')[0].split(':')[0];
                if (pIdClean && botClean && pIdClean === botClean) return true;

                return false;
            });

            if (!bot) {
                logger.warn(`[botAdmin] Bot ${botJid}${botLid ? ` (LID: ${botLid})` : ''} no encontrado. Comunidad: ${isComm}. Participantes: ${participants.length}. IDs: ${participants.map(p => p.id).join(', ').substring(0, 150)}`);
                return false;
            }

            // Múltiples campos de admin (diferentes versiones de Baileys)
            let isAdmin = !!(
                bot.admin === 'admin' ||
                bot.admin === 'superadmin' ||
                bot.admin === true ||
                bot.ismadmin === true ||
                bot.isAdmin === true
            );

            // AUTOPERCEPCIÓN: Si el campo admin es null/false, intentar una acción de admin para verificar
            if (!isAdmin) {
                try {
                    // logger.debug(`[botAdmin] Campo admin es ${bot.admin}, intentando verificación práctica...`);
                    // Intentar obtener el código de invitación (solo admins pueden hacerlo)
                    const inviteCode = await sock.groupInviteCode(chat);
                    if (inviteCode) {
                        isAdmin = true;
                        // Forzar actualización de cache para la próxima vez
                        bot.admin = 'admin';
                        logger.info(`[botAdmin] ✅ Autopercepción exitosa: Bot ES admin en ${chat}`);
                    }
                } catch (verifyError) {
                    // Si falla, realmente no es admin o la metadata está muy rota
                    // logger.debug(`[botAdmin] Verificación práctica falló: ${verifyError.message}`);
                }
            }

            return isAdmin;
        } catch (e) {
            logger.error(`[botAdmin] Error: ${e.message}`);
            return false;
        }
    }
};

module.exports = {
    ...group,
    getCleanNumber,
    resolveJid,
    formatPhoneNumber,
    getMentionJid: group.getMentionJid,
    resolveIdentity: group.resolveIdentity,
    isSupremeOwner: (jid) => {
        if (!jid) return false;
        const envOwners = (process.env.OWNER_NUMBER || '').split(',').map(n => n.trim()).filter(Boolean);
        if (envOwners.length === 0) return false;
        const firstOwner = getCleanNumber(envOwners[0]);
        return getCleanNumber(resolveJid(jid)) === firstOwner;
    },
    isExtraOwner: (jid) => {
        if (!jid) return false;
        try {
            const { getGlobalConfig } = require('./db');
            const globalConf = getGlobalConfig();
            const extraOwners = globalConf.extraOwners || [];
            const clean = getCleanNumber(resolveJid(jid));

            return extraOwners.some(owner => {
                const ownerClean = getCleanNumber(owner);
                return ownerClean === clean;
            });
        } catch (e) {
            return false;
        }
    },

    /**
     * Obtener JID seguro y validado
     * Convierte LIDs, números o JIDs en formato @s.whatsapp.net garantizado
     */
    getSafeJid: (id, participants = []) => {
        if (!id) return null;

        const raw = String(id).trim();
        if (!raw) return null;

        // Si es LID, resolver primero
        if (raw.endsWith('@lid')) {
            const resolved = resolveJid(raw);
            return resolved?.endsWith('@s.whatsapp.net') ? resolved : null;
        }

        // Si ya es JID válido, retornar
        if (raw.endsWith('@s.whatsapp.net')) {
            return raw;
        }

        // Si es número limpio, formatear
        const clean = raw.replace(/\D/g, '');
        if (clean.length >= 7 && clean.length <= 15) {
            return `${clean}@s.whatsapp.net`;
        }

        return null;
    },

    isOwner,
    isAdmin,
    botAdmin: group.botAdmin
};
