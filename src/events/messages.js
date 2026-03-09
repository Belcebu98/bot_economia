const config = require('../config/index');
const { getGroupConfig, resolveJid, getUser, getGlobalConfig, saveJidMap } = require('../utils/db');
const { isAdmin, getCleanNumber, isOwner, getDisplayNumber, getCachedMetadata, getCachedMetadataOnly, botAdmin, professionalResponse } = require('../utils/group');
const logger = require('../utils/logger');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');

const mediaQueue = [];
let isProcessing = false;
let activeTasks = 0;

async function processQueue() {
    if (isProcessing || mediaQueue.length === 0) return;
    isProcessing = true;
    while (mediaQueue.length > 0) {
        const tasksToRun = mediaQueue.splice(0, 5); // Procesar hasta 5 en paralelo por ciclo
        await Promise.all(tasksToRun.map(async (task) => {
            try { await task(); } catch (e) { logger.error(`Media Task Error: ${e.message}`); }
            finally { activeTasks = Math.max(0, activeTasks - 1); }
        }));
        if (mediaQueue.length > 0) await new Promise(r => setImmediate(r)); // Ceder el hilo un instante
    }
    isProcessing = false;
}

const MAX_IMG = 5 * 1024 * 1024;
const MAX_VID = 20 * 1024 * 1024;

module.exports = async (sock, m) => {
    try {
        const chat = m.key.remoteJid;
        if (!chat || !chat.endsWith('@g.us')) return false;

        // --- 🔎 REGISTRO PRECOZ DE ESTADÍSTICAS ---
        const { updateGroupStats, getGroupConfig, getGlobalConfig } = require('../utils/db');
        const dbConf = getGroupConfig(chat);

        const isCmdMsg = (config.prefix || []).some(p => m.body?.startsWith(p)) ||
            (getGlobalConfig().prefixes || []).some(p => m.body?.startsWith(p));

        updateGroupStats(chat, isCmdMsg ? 'command' : 'message');

        // El m.sender ya viene parseado correctamente desde messageHandler (es PN)
        // Si no, hacemos fallback al procesamiento manual
        let sender = m.sender || m.key.participant || m.participant;
        if (!sender || !sender.includes('@')) {
            sender = (m.key.participant || m.participant || m.key.remoteJid) + (sender && !sender.includes('@') ? '@s.whatsapp.net' : '');
        }

        let owner = isOwner(sender);

        if (dbConf.botEnabled === false && !owner) return false;

        let meta = getCachedMetadataOnly(chat);
        let participants = meta?.participants || [];

        // Si no hay participantes en RAM y el remitente es LID, forzar carga de metadata (crítico para muteo)
        if (participants.length === 0 && (sender.includes('@lid') || (m.key.participant || '').includes('@lid'))) {
            meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
        }

        // --- 🔎 RESOLUCIÓN DE IDENTIDAD (USANDO HELPER UNIFICADO) ---
        const { resolveIdentity } = require('../utils/group');
        const realJid = resolveIdentity(sender, participants);

        const realNum = getCleanNumber(realJid);
        owner = isOwner(realJid);
        const num = getCleanNumber(sender);
        const userGlobal = getUser(realNum);
        // NO retornar aquí si está baneado todavía, primero hay que ver si hay que borrar el mensaje por MUTE
        const isBanned = userGlobal.ban && !owner;

        // Usamos m.body ya parseado por messageHandler
        const lowerBody = (m.body || '').toLowerCase();
        let admin = isAdmin(participants, realJid);

        const linkRx = /(https?:\/\/[^\s]+\.[^\s]{2,})|(www\.[^\s]+\.[^\s]{2,})|(chat\.whatsapp.com\/[^\s]{10,})/i;
        const containsLink = linkRx.test(lowerBody) && (dbConf.antilink || dbConf.antigp);

        const isGlobalBanned = !!userGlobal.ban && !owner;
        const mutedList = dbConf.mutedUsers || [];
        const isMuted = mutedList.some(mutedJid => {
            const resolvedMuted = resolveIdentity(mutedJid, participants);
            const cleanMuted = getCleanNumber(mutedJid);
            const cleanResolvedMuted = getCleanNumber(resolvedMuted);

            return (
                mutedJid === sender ||
                mutedJid === realJid ||
                resolvedMuted === sender ||
                resolvedMuted === realJid ||
                (cleanMuted && (cleanMuted === num || cleanMuted === realNum)) ||
                (cleanResolvedMuted && (cleanResolvedMuted === num || cleanResolvedMuted === realNum))
            );
        });

        // --- 🛡️ ENFORCEMENT (MEJORADO: BAN solo ignora; MUTE borra) ---
        if (isMuted && !owner) {
            const hasAdminMod = await botAdmin(sock, chat);
            if (hasAdminMod) {
                logger.info(`[MUTE DELETING] Usuario: ${realNum} en grupo: ${chat}`);
                const deleteKey = { remoteJid: chat, fromMe: false, id: m.key.id, participant: m.key.participant || sender };
                try {
                    await sock.sendMessage(chat, { delete: deleteKey });
                    return true;
                } catch (e) { logger.error(`[MUTE DELETE ERROR] ${e.message}`); }
            } else {
                logger.warn(`[MUTE SKIP] Usuario silenciado ${realNum}, bot no es admin en ${chat}`);
                return true;
            }
        }

        // --- 🛡️ ANTIENLACE (Para no admins) ---
        if (!owner && !admin && containsLink) {
            const hasAdminMod = await botAdmin(sock, chat);
            if (hasAdminMod) {
                const isGp = lowerBody.includes('chat.whatsapp.com');
                const rule = (dbConf.antigp && isGp) ? 'ANTIGRUPOS' : (dbConf.antilink ? 'ANTIENLACES' : null);
                if (rule) {
                    sock.sendMessage(chat, { delete: m.key }).catch(() => { });
                    sock.groupParticipantsUpdate(chat, [sender], 'remove').catch(() => { });
                    professionalResponse(sock, chat, `🚫 *${rule}*\n👤 ${getDisplayNumber(sender, participants)} expulsado.`, [sender]).catch(() => { });
                    return true;
                }
            }
        }

        // --- 🎥 GESTIÓN DE MULTIMEDIA OPTIMIZADA ---
        const msgType = m.msgType;
        const msgContent = m.message?.[msgType] || m.message?.ephemeralMessage?.message?.[msgType] || {};
        const isViewOnce = !!(m.message?.viewOnceMessageV2 || m.message?.viewOnceMessage || m.message?.ephemeralMessage?.message?.viewOnceMessageV2);
        const isMedia = msgType === 'imageMessage' || (msgType === 'videoMessage' && !msgContent?.gifPlayback);

        // Prefijos para detectar si es comando (para evitar interferir con Multimedia)
        const globalConf = getGlobalConfig();
        const allPrefixes = Array.from(new Set([...(config.prefix || []), ...(globalConf.prefixes || [])]));
        const isCmd = allPrefixes.some(p => m.body?.startsWith(p));


        if (!isCmd && isMedia && !isViewOnce && dbConf.forceviewonce) {
            if (activeTasks < 50) {
                activeTasks++;
                mediaQueue.push(async () => {
                    try {
                        const stream = await downloadContentFromMessage(msgContent, msgType === 'imageMessage' ? 'image' : 'video');
                        let buffer = Buffer.from([]);
                        for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);
                        await sock.sendMessage(chat, { delete: m.key }).catch(() => { });
                        await sock.sendMessage(chat, {
                            [msgType === 'imageMessage' ? 'image' : 'video']: buffer,
                            viewOnce: true,
                            caption: msgContent.caption || ''
                        }, { quoted: m });
                    } catch (e) { logger.error(`[FORCEVIEWONCE] Error: ${e.message}`); }
                });
                processQueue();
                return true;
            }
        }

        if (!isCmd && isViewOnce && dbConf.antiviewonce) {
            const vType = Object.keys(msgContent)[0] || msgType;
            const vContent = msgContent[vType] || msgContent;
            const size = parseInt(vContent.fileLength || 0);

            if ((vType.includes('image') && size <= MAX_IMG) || (vType.includes('video') && size <= MAX_VID)) {
                if (activeTasks < 50) {
                    activeTasks++;
                    mediaQueue.push(async () => {
                        try {
                            const stream = await downloadContentFromMessage(vContent, vType.replace('Message', '').replace('viewOnce', '').toLowerCase());
                            let buffer = Buffer.from([]);
                            for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);
                            await sock.sendMessage(chat, { delete: m.key }).catch(() => { });
                            await sock.sendMessage(chat, { [vType.includes('image') ? 'image' : 'video']: buffer, viewOnce: false }, { quoted: m });
                        } catch (e) { logger.error(`[ANTIVIEWONCE] Error: ${e.message}`); }
                    });
                    processQueue();
                    return true;
                }
            }
        }

        // --- 🚫 BLOQUEO FINAL DE BANEADOS ---
        // Si llegó aquí y está baneado, bloqueamos solo los comandos.
        // No se borra el mensaje (a diferencia del MUTE anterior).
        if (isGlobalBanned) {
            logger.debug(`[BAN BLOCK] Ignorando comandos para el usuario baneado: ${realNum}`);
            return true;
        }

        return false;
    } catch (e) {
        logger.error(`Security Event Error: ${e.message}`);
        return false;
    }
};
