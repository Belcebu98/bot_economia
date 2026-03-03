const { getCachedMetadata, professionalResponse } = require('../../utils/group');

module.exports = {
    name: 'del',
    aliases: ['delete', 'borrar'],
    description: 'Borra un mensaje (responde al mensaje a borrar)',
    adminOnly: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;
        const chat = m.key.remoteJid;

        const ctx = m.message?.extendedTextMessage?.contextInfo;
        if (!ctx?.stanzaId) return professionalResponse(sock, chat, '⚠️ Responde al mensaje que quieres borrar.', [m.sender || m.key.participant], { quoted: m });

        try {
            await sock.sendMessage(chat, {
                delete: {
                    remoteJid: chat,
                    fromMe: ctx.participant === sock.user.id.split(':')[0] + '@s.whatsapp.net',
                    id: ctx.stanzaId,
                    participant: ctx.participant
                }
            });
        } catch (e) {
            await professionalResponse(sock, chat, `❌ No pude borrar: ${e.message}`, [m.sender || m.key.participant], { quoted: m });
        }
    }
};
