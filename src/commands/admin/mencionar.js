const { getCachedMetadata, getDisplayNumber, professionalResponse } = require('../../utils/group');

module.exports = {
    name: 'mencionar',
    aliases: ['todos', 'tagall', 'notify'],
    adminOnly: true,
    description: 'Menciona a todos los miembros del grupo.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        if (!chat.endsWith('@g.us')) return professionalResponse(sock, chat, '⚠️ Solo para grupos.', [m.sender || m.key.participant], { quoted: m });

        const meta = await getCachedMetadata(sock, chat);
        if (!meta?.participants) return;

        let customText = args.join(' ');
        if (!customText) {
            const q = m.message?.extendedTextMessage?.contextInfo?.quotedMessage;
            customText = q?.conversation || q?.extendedTextMessage?.text || q?.imageMessage?.caption || q?.videoMessage?.caption || '¡Atención a todos!';
        }

        const mentions = meta.participants.map(p => p.id || p.lid);
        const lines = meta.participants.map(p => `• ${getDisplayNumber(p.id || p.lid, meta.participants)}`).join('\n');
        const text = `📢 *ADMIN:*\n${customText}\n\n👥 *Miembros:*\n${lines}`;

        await professionalResponse(sock, chat, text, mentions, { quoted: m });
    }
};
