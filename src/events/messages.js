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

        const dbConf = getGroupConfig(chat);
        const sender = m.key.participant || m.participant || m.key.remoteJid;
        const num = getCleanNumber(sender);
        const now = Date.now();

        // --- 🔎 METADATA (LAZY AUTH PARA CERO LATENCIA) ---
        // Obtenemos solo de RAM al instante. Si no está en RAM, no bloqueamos a menos que sea necesario.
        const { getCachedMetadataOnly, getCachedMetadata } = require('../utils/group');
        let meta = getCachedMetadataOnly(chat);
        let participants = meta?.participants || [];

        // --- 🔎 RESOLUCIÓN DE IDENTIDAD (LID -> PN) ---
        let realJid = resolveJid(sender);

        // 🚨 CRÍTICO: Si el sender usa LID y aún no sabemos quién es, FORZAMOS rescate por red.
        // Si no lo hacemos, un usuario silenciado podría evadir el mute usando WhatsApp Communities al reiniciar el bot.
        if (realJid?.endsWith('@lid')) {
            let match = participants.find(p => p.lid === realJid || p.id === realJid);
            if (!match || !match.id?.endsWith('@s.whatsapp.net')) {
                meta = await getCachedMetadata(sock, chat);
                participants = meta?.participants || [];
                match = participants.find(p => p.lid === realJid || p.id === realJid);
            }
            if (match && match.id?.endsWith('@s.whatsapp.net')) {
                realJid = match.id;
                // Guardarlo en caché para la próxima vez
                const { saveJidMap } = require('../utils/db');
                saveJidMap(sender, realJid);
            }
        }

        const realNum = getCleanNumber(realJid);
        const owner = isOwner(realJid, config.owners);
        let admin = isAdmin(participants, realJid);

        const isMuted = dbConf.mutedUsers?.some(u => u === sender || u === num || u === realJid || u === realNum);
        const isBanned = dbConf.bannedUsers?.some(u => u === sender || u === num || u === realJid || u === realNum);
        const userGlobal = getUser(realNum);

        if (userGlobal.isGlobalBanned && !owner) return true;

        const body = (m.message.conversation || m.message.extendedTextMessage?.text || m.message.imageMessage?.caption || m.message.videoMessage?.caption || "").toLowerCase();
        const linkRx = /(https?:\/\/[^\s]+)|(www\.[^\s]+)|(chat\.whatsapp\.com\/[^\s]+)/i;
        const containsLink = linkRx.test(body) && (dbConf.antilink || dbConf.antigp);

        // DOUBLE-CHECK de red: Solo disparamos la petición a WhatsApp si el usuario ES SOSPECHOSO (Silenciado, Linker) pero "parece" no ser admin porque no estaba en caché.
        if (!owner && !admin && (isMuted || isBanned || userGlobal.isGlobalMuted || containsLink)) {
            meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
            admin = isAdmin(participants, realJid);
        }

        const deleteKey = {
            remoteJid: chat,
            fromMe: m.key.fromMe || false,
            id: m.key.id,
            participant: sender
        };

        // --- ENFORCEMENT ---
        if (!owner && !admin && (isMuted || isBanned || userGlobal.isGlobalMuted)) {
            if (isMuted || userGlobal.isGlobalMuted) {
                await sock.sendMessage(chat, { delete: deleteKey }).catch((e) => {
                    logger.error(`[MUTE] Falla al borrar msg de ${realNum} en ${chat} (Muted: ${isMuted}): ${e.message}`);
                });
            }
            return true;
        }

        const globalConf = getGlobalConfig();
        const envPrefixes = config.prefix || [];
        const dbPrefixes = globalConf.prefixes || [];
        const allPrefixes = Array.from(new Set([...envPrefixes, ...dbPrefixes]));
        const cmd = allPrefixes.some(p => body.startsWith(p));

        // --- 🪙 SISTEMA DE ECONOMÍA: PASIVA DE MENSAJES ---
        if (!cmd && body.length > 2) {
            // Solo dar premios al azar (25% de probabilidad por mensaje normal)
            if (Math.random() > 0.75) {
                const { initStats } = require('../utils/db');
                const { addXP } = require('../middlewares/economyLimiter');
                const cache = await initStats();
                const uProfile = cache[realNum];

                if (uProfile) {
                    if (!uProfile.economy) uProfile.economy = { wallet: 0, bank: 0, gems: 0, xp: 0, level: 1 };
                    uProfile.economy.wallet += Math.floor(Math.random() * 4) + 1; // 1-4 monedas
                    const leveledUp = addXP(uProfile, Math.floor(Math.random() * 3) + 1); // 1-3 XP

                    if (leveledUp) {
                        const { professionalResponse } = require('../utils/group');
                        professionalResponse(sock, chat, `🎉 ¡Felicidades @${realNum}!\nHas subido al **Nivel ${uProfile.economy.level}** por ser tan activo.`, [sender]).catch(() => { });
                    }
                }
            }
        }

        const viewOnce = m.message?.viewOnceMessageV2 || m.message?.viewOnceMessage || m.message?.extendedTextMessage?.contextInfo?.quotedMessage?.viewOnceMessageV2;
        const media = m.message?.imageMessage || (m.message?.videoMessage && !m.message?.videoMessage?.gifPlayback);

        if (!cmd && media && !viewOnce && dbConf.forceviewonce) {
            await sock.sendMessage(chat, { delete: deleteKey }).catch(() => { });
            return true;
        }

        if (!cmd && viewOnce && dbConf.antiviewonce) {
            const voMsg = viewOnce.message;
            const type = Object.keys(voMsg)[0];
            const content = voMsg[type];
            const size = content.fileLength ? parseInt(content.fileLength) : 0;

            if ((type === 'imageMessage' && size > MAX_IMG) || (type === 'videoMessage' && size > MAX_VID)) return true;

            if (activeTasks < 10) {
                activeTasks++;
                mediaQueue.push(async () => {
                    const stream = await downloadContentFromMessage(content, type.replace('Message', ''));
                    let buffer = Buffer.from([]);
                    for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);
                    await sock.sendMessage(chat, { delete: deleteKey }).catch(() => { });
                    await sock.sendMessage(chat, { [type === 'imageMessage' ? 'image' : 'video']: buffer, viewOnce: false }, { quoted: m });
                });
                processQueue();
                return true;
            }
            await sock.sendMessage(chat, { delete: deleteKey }).catch(() => { });
            return true;
        }

        if (containsLink) {
            const isGp = body.includes('chat.whatsapp.com');
            const rule = (dbConf.antigp && isGp) ? 'ANTIGRUPOS' : (dbConf.antilink ? 'ANTIENLACES' : null);

            if (rule && !owner && !admin) {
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
