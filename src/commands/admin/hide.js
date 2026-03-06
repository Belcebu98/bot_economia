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
        if (!text) {
            const q = m.message?.extendedTextMessage?.contextInfo?.quotedMessage;
            text = q?.conversation || q?.extendedTextMessage?.text || q?.imageMessage?.caption || q?.videoMessage?.caption || '';
        }
        if (!text) return professionalResponse(sock, chat, '⚠️ Escribe un mensaje o responde a uno.', [m.sender || m.key.participant], { quoted: m });

        // Convertir LIDs a JIDs reales
        const mentions = meta.participants.map(p => {
            const participantId = p.id || p.lid;
            const realJid = resolveJid(participantId);
            return realJid?.endsWith('@s.whatsapp.net') ? realJid : participantId;
        }).filter(id => id);
        await professionalResponse(sock, chat, text, mentions, {});

        try { await sock.sendMessage(chat, { delete: m.key }); } catch (e) { }
    }
};
