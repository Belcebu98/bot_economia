const { getCachedMetadata, professionalResponse } = require('../../utils/group');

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

        const mentions = meta.participants.map(p => p.id || p.lid);
        await professionalResponse(sock, chat, `📢 *ADMIN:*\n\n${text}`, mentions, {});

        try { await sock.sendMessage(chat, { delete: m.key }); } catch (e) { }
    }
};
