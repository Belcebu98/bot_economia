const { getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');

module.exports = {
    name: 'bofeton',
    aliases: ['slap', 'cachetada', 'tortazo'],
    description: 'Dale un buen tortazo de anime a alguien',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant;
        const victim = getTarget(m);

        if (victim === sender || !victim) {
            return professionalResponse(sock, chat, '⚠️ Menciona o cita a alguien para darle una bofetada.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        let participants = [];
        if (chat.endsWith('@g.us')) {
            const meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
        }

        const actionText = `💥 ${getDisplayNumber(sender, participants)} le ha dado un tremendo bofetón a ${getDisplayNumber(victim, participants)} en la cara. ¡Ouch!`;

        const { getAnimeGif } = require('../../services/animeGifs');
        const gifUrl = await getAnimeGif('slap');

        let attachment = null;
        if (gifUrl) attachment = { video: { url: gifUrl }, gifPlayback: true };

        await professionalResponse(sock, chat, actionText, [sender, victim], { quoted: m, attachment });
    }
};
