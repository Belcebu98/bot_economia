const { getCachedMetadata, professionalResponse } = require('../../utils/group');
const { resolveJid } = require('../../utils/db');

module.exports = {
    name: 'hide',
    aliases: ['h', 'fantasma'],
    adminOnly: true,
    description: 'Envía un mensaje silencioso mencionando a todos (sin mostrar números).',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        if (!chat.endsWith('@g.us')) return professionalResponse(sock, chat, '⚠️ Solo para grupos.', [m.sender || m.key.participant], { quoted: m });

        const meta = await getCachedMetadata(sock, chat);
        if (!meta?.participants) return;

        let text = args.join(' ');
        let attachment = null;

        const quoted = m.message?.extendedTextMessage?.contextInfo?.quotedMessage;

        if (quoted) {
            const types = Object.keys(quoted);
            const mediaType = types.find(t => t.includes('Message') && t !== 'conversation' && t !== 'extendedTextMessage');

            if (mediaType) {
                // Es un mensaje multimedia
                const messageContent = quoted[mediaType];

                // Intentar descargar el contenido
                try {
                    const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
                    const type = mediaType.replace('Message', '');
                    const stream = await downloadContentFromMessage(messageContent, type === 'image' ? 'image' : type === 'video' ? 'video' : type === 'audio' ? 'audio' : 'document');
                    let buffer = Buffer.from([]);
                    for await (const chunk of stream) {
                        buffer = Buffer.concat([buffer, chunk]);
                    }

                    attachment = {
                        [type]: buffer,
                        mimetype: messageContent.mimetype,
                        fileName: messageContent.fileName || `hide_${Date.now()}`
                    };

                    // El texto será el caption si existe
                    text = text || messageContent.caption || '';
                } catch (e) {
                    console.error('Error downloading media for hide:', e);
                }
            } else if (!text) {
                // Es texto citado
                text = quoted.conversation || quoted.extendedTextMessage?.text || '';
            }
        }

        if (!text && !attachment) return professionalResponse(sock, chat, '⚠️ Escribe un mensaje o responde a uno.', [m.sender || m.key.participant], { quoted: m });

        // Convertir LIDs a JIDs reales
        const mentions = meta.participants.map(p => {
            const participantId = p.id || p.lid;
            const realJid = resolveJid(participantId);
            return realJid?.endsWith('@s.whatsapp.net') ? realJid : participantId;
        }).filter(id => id);

        await professionalResponse(sock, chat, text, mentions, { attachment });

        try { await sock.sendMessage(chat, { delete: m.key }); } catch (e) { }
    }
};
