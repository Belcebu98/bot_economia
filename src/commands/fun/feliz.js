const { getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');

module.exports = {
    name: 'feliz',
    aliases: ['happy', 'alegria'],
    description: 'Demuestra lo feliz que estás',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant;

        let participants = [];
        if (chat.endsWith('@g.us')) {
            const meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
        }

        const actionText = `✨ ${getDisplayNumber(sender, participants)} está súper feliz y rebosando alegría hoy.`;







        await professionalResponse(sock, chat, actionText, [sender], { quoted: m });
    }
};
