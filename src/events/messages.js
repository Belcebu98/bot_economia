const config = require('../config/index');
const { getGroupConfig, resolveJid, getUser, getGlobalConfig } = require('../utils/db');
const { isAdmin, getCleanNumber, isOwner, getDisplayNumber, getCachedMetadata } = require('../utils/group');
const logger = require('../utils/logger');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');

const mediaQueue = [];
let isProcessing = false;
let activeTasks = 0;

async function processQueue() {
    if (isProcessing || mediaQueue.length === 0) return;
    isProcessing = true;
    while (mediaQueue.length > 0) {
        const task = mediaQueue.shift();
        try { await task(); } catch (e) { logger.error(`Media Task Error: ${e.message}`); }
        finally { activeTasks = Math.max(0, activeTasks - 1); }
        await new Promise(r => setTimeout(r, 1000));
    }
    isProcessing = false;
}

const MAX_IMG = 5 * 1024 * 1024;
const MAX_VID = 20 * 1024 * 1024;


module.exports = async (sock, m) => {
    try {
        const chat = m.key.remoteJid;
        if (!chat || !chat.endsWith('@g.us')) return false;

        // --- 🔎 DESENTRAMADO DE MENSAJE (PRE-PROCESADO) ---
        const { parseMessageContent } = require('../middlewares/parser');
        const { body, msgType: realMsgType, mentionedJids } = parseMessageContent(m);
        let msgType = realMsgType;
        let msgContent = m.message?.[msgType] || {};

        // Si es ephemeral, ya ha sido resuelto parcialmente por parser, pero aseguramos la referencia
        if (Object.keys(m.message || {})[0] === 'ephemeralMessage') {
            msgContent = m.message.ephemeralMessage?.message?.[msgType] || msgContent;
        }

        const dbConf = getGroupConfig(chat);
        const sender = m.key.participant || m.participant || m.key.remoteJid;
        const owner = isOwner(sender);

        // Si el bot está apagado, ignoramos seguridad (Anti-Link, etc) a menos que sea Owner
        if (dbConf.botEnabled === false && !owner) {
            return false;
        }

        const num = getCleanNumber(sender);
        const now = Date.now();

        // --- 🔎 METADATA (LAZY AUTH PARA CERO LATENCIA) ---
        const { getCachedMetadataOnly, getCachedMetadata } = require('../utils/group');
        let meta = getCachedMetadataOnly(chat);
        let participants = meta?.participants || [];

        // --- 🔎 RESOLUCIÓN DE IDENTIDAD (LID -> PN) ---
        let realJid = resolveJid(sender);

        if (realJid?.endsWith('@lid')) {
            let match = participants.find(p => p.lid === realJid || p.id === realJid);
            // Si no está en caché pero ya tenemos el mapeo en nuestra BD local, no hace falta pedir metadata a WhatsApp
            const localized = resolveJid(sender);
            if (localized && localized.endsWith('@s.whatsapp.net')) {
                realJid = localized;
            } else if (!match || !match.id?.endsWith('@s.whatsapp.net')) {
                // Solo pedimos metadata como último recurso
                meta = await getCachedMetadata(sock, chat);
                participants = meta?.participants || [];
                match = participants.find(p => p.lid === realJid || p.id === realJid);
                if (match && match.id?.endsWith('@s.whatsapp.net')) {
                    realJid = match.id;
                    const { saveJidMap } = require('../utils/db');
                    saveJidMap(sender, realJid);
                }
            }
        }

        const realNum = getCleanNumber(realJid);
        const owner = isOwner(realJid, config.owners);
        let admin = isAdmin(participants, realJid);

        const senderClean = getCleanNumber(sender);
        const isMuted = dbConf.mutedUsers?.some(u => {
            const uClean = getCleanNumber(u);
            return u === sender || u === num || u === realJid || u === realNum ||
                (uClean && (uClean === senderClean || uClean === realNum || uClean === num));
        });
        const userGlobal = getUser(realNum);
        if (userGlobal.ban && !owner) return true;

        const lowerBody = body.toLowerCase();

        // Regex refinada: Requiere protocolo http(s), www, o chat de whatsapp, con terminación de dominio estándar
        const linkRx = /(https?:\/\/[^\s]+\.[^\s]{2,})|(www\.[^\s]+\.[^\s]{2,})|(chat\.whatsapp\.com\/[^\s]{10,})/i;
        const containsLink = linkRx.test(lowerBody) && (dbConf.antilink || dbConf.antigp);

        // DOUBLE-CHECK de red para sospechosos
        if (!owner && !admin && (isMuted || userGlobal.isGlobalMuted || containsLink)) {
            meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
            admin = isAdmin(participants, realJid);
        }

        // --- 🛡️ ENFORCEMENT (MUTE / ANTI-SPAM) ---
        // Verificación de botAdmin para evitar logs de error innecesarios
        const { botAdmin } = require('../utils/group');
        const isBotAdmin = await botAdmin(sock, chat);

        if (isBotAdmin && !owner && (isMuted || userGlobal.isGlobalMuted)) {
            // Si el usuario es admin, el bot normalmente NO puede borrar sus mensajes.
            // Pero permitimos que lo intente si el usuario está en la lista de muteados (el admin lo puso ahí a sabiendas).
            if (admin && !isMuted) return false; // El Global Mute no afecta a admins normales del grupo por seguridad

            logger.info(`[MUTE] Borrando mensaje de ${realNum || senderClean} en ${chat} (Admin: ${admin})`);

            // Acción rápida: Borrar mensaje sin esperar
            sock.sendMessage(chat, { delete: m.key }).catch((e) => {
                logger.warn(`[MUTE] No se pudo borrar de ${realNum}: ${e.message}`);
            });
            return true;
        }

        const globalConf = getGlobalConfig();
        const envPrefixes = config.prefix || [];
        const dbPrefixes = globalConf.prefixes || [];
        const allPrefixes = Array.from(new Set([...envPrefixes, ...dbPrefixes]));
        const cmd = allPrefixes.some(p => lowerBody.startsWith(p));

        // --- 🎥 GESTIÓN DE MULTIMEDIA (Anti-Link, Anti-ViewOnce, Force-ViewOnce) ---
        const isViewOnce = m.message?.viewOnceMessageV2 || m.message?.viewOnceMessage || m.message?.ephemeralMessage?.message?.viewOnceMessageV2;
        const isMedia = msgType === 'imageMessage' || (msgType === 'videoMessage' && !msgContent?.gifPlayback);

        if (!cmd && isMedia && !isViewOnce && dbConf.forceviewonce) {
            // Descargar, borrar original y reenviar como viewOnce
            if (activeTasks < 10) {
                activeTasks++;
                mediaQueue.push(async () => {
                    try {
                        const mediaContent = msgContent;
                        const stream = await downloadContentFromMessage(mediaContent, msgType === 'imageMessage' ? 'image' : 'video');
                        let buffer = Buffer.from([]);
                        for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);
                        await sock.sendMessage(chat, { delete: m.key }).catch(() => { });
                        await sock.sendMessage(chat, {
                            [msgType === 'imageMessage' ? 'image' : 'video']: buffer,
                            viewOnce: true,
                            caption: msgContent.caption || ''
                        }, { quoted: m });
                    } catch (e) {
                        logger.error(`[FORCEVIEWONCE] Error: ${e.message}`);
                    }
                });
                processQueue();
                return true;
            }
            return true;
        }

        if (!cmd && isViewOnce && dbConf.antiviewonce) {
            const type = Object.keys(msgContent)[0]; // Obtener tipo real (imageMessage/videoMessage)
            const mediaContent = msgContent[type];
            const size = mediaContent.fileLength ? parseInt(mediaContent.fileLength) : 0;

            if ((type === 'imageMessage' && size > MAX_IMG) || (type === 'videoMessage' && size > MAX_VID)) return true;

            if (activeTasks < 10) {
                activeTasks++;
                mediaQueue.push(async () => {
                    const stream = await downloadContentFromMessage(mediaContent, type.replace('Message', ''));
                    let buffer = Buffer.from([]);
                    for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);
                    await sock.sendMessage(chat, { delete: m.key }).catch(() => { });
                    await sock.sendMessage(chat, { [type === 'imageMessage' ? 'image' : 'video']: buffer, viewOnce: false }, { quoted: m });
                });
                processQueue();
                return true;
            }
            await sock.sendMessage(chat, { delete: m.key }).catch(() => { });
            return true;
        }

        if (containsLink) {
            const isGp = lowerBody.includes('chat.whatsapp.com');
            const rule = (dbConf.antigp && isGp) ? 'ANTIGRUPOS' : (dbConf.antilink ? 'ANTIENLACES' : null);

            if (rule && !owner && !admin) {
                // Verificar si el bot es admin antes de actuar para evitar errores silenciosos
                const { botAdmin } = require('../utils/group');
                const isBotAdmin = await botAdmin(sock, chat);

                if (!isBotAdmin) {
                    logger.warn(`⚠️ [MODERACIÓN] Intento de actuar (${rule}) fallido: El bot no es admin en ${chat}`);
                    return false;
                }

                try {
                    // Acción paralela: borrar mensaje, expulsar, y avisar sin bloquear el hilo
                    sock.sendMessage(chat, { delete: m.key }).catch(() => { });
                    sock.groupParticipantsUpdate(chat, [sender], 'remove').catch(() => { });

                    const { professionalResponse } = require('../utils/group');
                    professionalResponse(sock, chat, `🚫 *${rule}*\n👤 ${getDisplayNumber(sender, participants)} expulsado.`, [sender]).catch(() => { });
                    return true;
                } catch (e) { logger.warn(`Kick Error: ${num}`); }
            }
        }
        return false;
    } catch (e) {
        logger.error(`Security Event Error: ${e.message}`);
        return false;
    }
};
