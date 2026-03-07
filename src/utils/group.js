const config = require('../config/index');
const { getCleanNumber, formatPhoneNumber, resolveJid } = require('./db');
// resolveJid se importa de db.js que tiene la versión más completa (prioriza @s.whatsapp.net)
const { isOwner, isAdmin } = require('./permission');
const logger = require('./logger');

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

        // 1. Limpiar y resolver vía DB (jidMap) - ES EL MÉTODO MÁS FIABLE
        const resolved = resolveJid(jid);

        // Si ya es un JID de WhatsApp normal (@s.whatsapp.net), devolverlo inmediatamente
        if (resolved && resolved.endsWith('@s.whatsapp.net')) return resolved;

        // 2. Si sigue siendo un LID, intentar buscar en los participantes del grupo
        if (resolved && resolved.endsWith('@lid') && Array.isArray(participants) && participants.length > 0) {
            const p = participants.find(x => {
                const pid = x?.id || x?.jid || x?.participant;
                return x?.lid === resolved || pid === resolved;
            });

            const candidate = p?.id || p?.jid || p?.participant || p?.jidMap;
            if (candidate && String(candidate).endsWith('@s.whatsapp.net')) {
                // Si lo encontramos en el grupo, lo guardamos en el mapa global para la próxima
                if (global.db) {
                    const { saveJidMap } = require('./db');
                    saveJidMap(resolved, candidate);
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

        // 1) Si llega como LID, intentar resolver primero contra mapa/participantes
        if (raw.endsWith('@lid')) {
            const mapped = resolveJid(raw);
            if (mapped && mapped.endsWith('@s.whatsapp.net')) {
                const cleanMapped = getCleanNumber(mapped);
                if (cleanMapped.length >= 7) return `@${cleanMapped}`;
            }

            const p = (participants || []).find(x => {
                const pid = x?.id || x?.jid;
                return x?.lid === raw || pid === raw;
            });

            const candidate = p?.id || p?.jid;
            if (candidate && String(candidate).endsWith('@s.whatsapp.net')) {
                const cleanCandidate = getCleanNumber(candidate);
                if (cleanCandidate.length >= 7) return `@${cleanCandidate}`;
            }

            // Si no hay resolución fiable, no mostrar LID ni pseudo-número
            return '@usuario';
        }

        // Priorizar números limpios siempre
        const clean = getCleanNumber(raw);
        if (clean.length >= 7) return `@${clean}`;

        // Si eso no funciona, resolver y limpiar de nuevo
        const resolved = resolveJid(raw);
        const cleanResolved = getCleanNumber(resolved);
        return cleanResolved.length >= 7 ? `@${cleanResolved}` : '@Desconocido';
    },

    /**
     * Envía una respuesta con menciones automáticas y formato premium.
     */
    professionalResponse: async (sock, chat, text, mentions = [], options = {}) => {
        const queue = require('./queue');
        const resolvedMentions = [];
        const { getMentionJid } = group;

        const normalizeMentionText = (rawText) => {
            if (!rawText || typeof rawText !== 'string') return '';
            return rawText
                .replace(/@?(\d{7,20})@s\.whatsapp\.net/gi, '@$1')
                .replace(/@?(\d{7,20})(?::\d+)?@lid/gi, '@$1')
                .replace(/[a-z0-9._-]+(?::\d+)?@lid/gi, '@usuario');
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
