const { getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');

module.exports = {
    name: 'chocar',
    aliases: ['highfive', 'cinco'],
    description: 'Choca esos cinco con alguien',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant;
        const victim = getTarget(m);

        if (victim === sender || !victim) {
            return professionalResponse(sock, chat, '⚠️ Menciona o cita a alguien para chocar esos cinco.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        let participants = [];
        if (chat.endsWith('@g.us')) {
            const meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
        }

        const actionText = `👐 ${getDisplayNumber(sender, participants)} choca esos cinco de manera épica con ${getDisplayNumber(victim, participants)}!`;

        const { getAnimeGif } = require('../../services/animeGifs');
        const gifUrl = await getAnimeGif('highfive');

        let attachment = null;
        if (gifUrl) attachment = { video: { url: gifUrl }, gifPlayback: true };

        await professionalResponse(sock, chat, actionText, [sender, victim], { quoted: m, attachment });
    }
};
