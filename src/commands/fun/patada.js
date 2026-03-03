const { getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');

module.exports = {
    name: 'patada',
    aliases: ['patear', 'yeet'],
    description: 'Dale una patada espectacular a alguien',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant;
        const victim = getTarget(m);

        if (victim === sender || !victim) {
            return professionalResponse(sock, chat, '⚠️ Menciona o cita a alguien para darle una patada.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        let participants = [];
        if (chat.endsWith('@g.us')) {
            const meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
        }

        const actionText = `💥 ${getDisplayNumber(sender, participants)} ha mandado a volar a ${getDisplayNumber(victim, participants)} de una patada épica.`;







        await professionalResponse(sock, chat, actionText, [sender, victim], { quoted: m });
    }
};
