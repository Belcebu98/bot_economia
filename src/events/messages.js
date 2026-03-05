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

        // --- 🔎 METADATA Y CONFIG (INSTANTÁNEO DESDE RAM) ---
        const dbConf = getGroupConfig(chat);
        const sender = m.key.participant || m.participant || m.key.remoteJid;
        let owner = isOwner(sender);

        if (dbConf.botEnabled === false && !owner) return false;

        let meta = getCachedMetadataOnly(chat);
        let participants = meta?.participants || [];

        // --- 🔎 RESOLUCIÓN DE IDENTIDAD ---
        let realJid = resolveJid(sender);
        if (realJid?.endsWith('@lid')) {
            let match = participants.find(p => p.lid === realJid || p.id === realJid);
            if (!match || !match.id?.endsWith('@s.whatsapp.net')) {
                meta = await getCachedMetadata(sock, chat);
                participants = meta?.participants || [];
                match = participants.find(p => p.lid === realJid || p.id === realJid);
            }
            if (match && match.id?.endsWith('@s.whatsapp.net')) {
                realJid = match.id;
                saveJidMap(sender, realJid);
            }
        }

        const realNum = getCleanNumber(realJid);
        owner = isOwner(realJid, config.owners);
        const num = getCleanNumber(sender);
        const userGlobal = getUser(realNum);
        if (userGlobal.ban && !owner) return true;

        // Usamos m.body ya parseado por messageHandler
        const lowerBody = (m.body || '').toLowerCase();
        let admin = isAdmin(participants, realJid);

        const linkRx = /(https?:\/\/[^\s]+\.[^\s]{2,})|(www\.[^\s]+\.[^\s]{2,})|(chat\.whatsapp\.com\/[^\s]{10,})/i;
        const containsLink = linkRx.test(lowerBody) && (dbConf.antilink || dbConf.antigp);

        // --- 🛡️ ENFORCEMENT ---
        // Búsqueda robusta de muted: comparar por múltiples formatos
        const isMuted = dbConf.mutedUsers?.some(u => {
            const uResolved = resolveJid(u);
            const uClean = getCleanNumber(u);
            const uCleanResolved = getCleanNumber(uResolved);
            return u === sender || 
                   u === realJid || 
                   uResolved === realJid ||
                   uClean === realNum || 
                   uCleanResolved === realNum;
        });

        if (!owner && !admin && (isMuted || userGlobal.isGlobalMuted || containsLink)) {
            const hasAdminMod = await botAdmin(sock, chat);
            if (hasAdminMod) {
                if (containsLink) {
                    const isGp = lowerBody.includes('chat.whatsapp.com');
                    const rule = (dbConf.antigp && isGp) ? 'ANTIGRUPOS' : (dbConf.antilink ? 'ANTIENLACES' : null);
                    if (rule) {
                        sock.sendMessage(chat, { delete: m.key }).catch(() => { });
                        sock.groupParticipantsUpdate(chat, [sender], 'remove').catch(() => { });
                        professionalResponse(sock, chat, `🚫 *${rule}*\n👤 ${getDisplayNumber(sender, participants)} expulsado.`, [sender]).catch(() => { });
                        return true;
                    }
                }

                if (isMuted || userGlobal.isGlobalMuted) {
                    if (admin && !isMuted) return false;
                    sock.sendMessage(chat, { delete: m.key }).catch(() => { });
                    return true;
                }
            } else if (isMuted) {
                // Si el bot NO es admin pero el usuario está muteado, al menos lo loguea
                logger.warn(`[MUTE] Usuario ${realNum} muteado pero bot no es admin para borrar en ${chat}`);
                return true; // Bloqueamos el mensaje de todas formas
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
            if (activeTasks < 10) {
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
                if (activeTasks < 10) {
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

        return false;
    } catch (e) {
        logger.error(`Security Event Error: ${e.message}`);
        return false;
    }
};
