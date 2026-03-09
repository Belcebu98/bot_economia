const { getCachedMetadata, professionalResponse } = require('../../utils/group');
const { resolveJid, harvestIdentities } = require('../../utils/db');
const logger = require('../../utils/logger');

module.exports = {
    name: 'hide',
    aliases: ['h', 'fantasma'],
    adminOnly: true,
    description: 'Envía un mensaje silencioso mencionando a todos (sin mostrar números).',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;
        if (!chat.endsWith('@g.us')) return professionalResponse(sock, chat, '⚠️ Solo para grupos.', [sender], { quoted: m });

        const meta = await getCachedMetadata(sock, chat);
        if (!meta?.participants) return;

        let text = args.join(' ');
        let attachment = null;

        const quoted = m.message?.extendedTextMessage?.contextInfo?.quotedMessage;

        if (quoted) {
            // Extraer el contenido real si es un mensaje de un solo uso o similar
            let messageContent = quoted;
            if (quoted.viewOnceMessageV2) messageContent = quoted.viewOnceMessageV2.message;
            if (quoted.viewOnceMessage) messageContent = quoted.viewOnceMessage.message;
            if (quoted.viewOnceMessageV2Extension) messageContent = quoted.viewOnceMessageV2Extension.message;

            const types = Object.keys(messageContent);
            const mediaKey = types.find(t => t.includes('Message') && t !== 'conversation' && t !== 'extendedTextMessage');

            if (mediaKey) {
                const mediaObject = messageContent[mediaKey];

                try {
                    const { downloadContentFromMessage } = require('@whiskeysockets/baileys');

                    // Mapeo correcto para descargar desde Baileys
                    let downloadType = 'document';
                    let sendType = 'document';

                    if (mediaKey === 'imageMessage') { downloadType = 'image'; sendType = 'image'; }
                    else if (mediaKey === 'videoMessage') { downloadType = 'video'; sendType = 'video'; }
                    else if (mediaKey === 'audioMessage') { downloadType = 'audio'; sendType = 'audio'; }
                    else if (mediaKey === 'stickerMessage') { downloadType = 'sticker'; sendType = 'sticker'; }
                    else if (mediaKey === 'documentMessage') { downloadType = 'document'; sendType = 'document'; }

                    const stream = await downloadContentFromMessage(mediaObject, downloadType);
                    let buffer = Buffer.from([]);
                    for await (const chunk of stream) {
                        buffer = Buffer.concat([buffer, chunk]);
                    }

                    attachment = {
                        [sendType]: buffer,
                        mimetype: mediaObject.mimetype,
                        fileName: mediaObject.fileName || `hide_${Date.now()}`
                    };

                    // El texto será el caption si existe (y si el comando no tiene texto propio)
                    text = text || mediaObject.caption || '';
                } catch (e) {
                    logger.error(`[Hide] Error downloading media: ${e.message || e}`);
                }
            } else if (!text) {
                // Es texto citado simple
                text = messageContent.conversation || messageContent.extendedTextMessage?.text || '';
            }
        }

        if (!text && !attachment) return professionalResponse(sock, chat, '⚠️ Escribe un mensaje o responde a uno.', [sender], { quoted: m });

        // Limpiar posibles JIDs crudos en el texto (evita @id@s.whatsapp.net visible)
        text = (text || '')
            .replace(/@(\d{7,20})(?::\d+)?@s\.whatsapp\.net/gi, '@$1')
            .replace(/(\d{7,20})(?::\d+)?@s\.whatsapp\.net/gi, '@$1')
            .replace(/@[a-z0-9._-]+(?::\d+)?@lid/gi, '@usuario')
            .replace(/[a-z0-9._-]+(?::\d+)?@lid/gi, '@usuario');

        // 1. Cosechar identidades para mejorar resolución LID -> PN
        await harvestIdentities(meta.participants);

        // Si el usuario menciona explícitamente, usar SOLO esas menciones.
        // Si no, mantener comportamiento original: mencionar a todos.
        const explicitMentioned = (m.mentioned || m.message?.extendedTextMessage?.contextInfo?.mentionedJid || [])
            .map(j => resolveJid(j))
            .filter(j => j && j.endsWith('@s.whatsapp.net'));

        let mentions = [];
        if (explicitMentioned.length > 0) {
            mentions = [...new Set(explicitMentioned)];
        } else {
            mentions = meta.participants.map(p => {
                const participantId = p.id || p.lid;
                const realJid = resolveJid(participantId);
                const finalJid = realJid?.endsWith('@s.whatsapp.net') ? realJid : (participantId.endsWith('@s.whatsapp.net') ? participantId : null);
                return finalJid;
            }).filter(id => id);
        }

        await professionalResponse(sock, chat, text, mentions, { attachment });

        // Intentar borrar el comando original
        try { await sock.sendMessage(chat, { delete: m.key }); } catch (e) { }
    }
};
