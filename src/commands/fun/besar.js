const { getCleanNumber, getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'besar',
    aliases: ['beso', 'kiss'],
    description: 'Besa a otro usuario',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant;
        const victim = getTarget(m);

        if (victim === sender || !victim) {
            return professionalResponse(sock, chat, '⚠️ Menciona o cita a alguien para darle un beso.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        let participants = [];
        if (chat.endsWith('@g.us')) {
            const meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
        }

        const { getAnimeGif } = require('../../services/animeGifs');

        const actions = [
            `💋 ${getDisplayNumber(sender, participants)} le ha dado un dulce beso a ${getDisplayNumber(victim, participants)} ✨`,
            `😘 ${getDisplayNumber(sender, participants)} sorprende a ${getDisplayNumber(victim, participants)} con un beso apasionado...`,
            `😚 ${getDisplayNumber(sender, participants)} le planta un beso tierno en la mejilla a ${getDisplayNumber(victim, participants)} 💖`,
            `💘 ${getDisplayNumber(sender, participants)} y ${getDisplayNumber(victim, participants)} se funden en un largo beso romántico...`,
            `💏 ${getDisplayNumber(sender, participants)} besa tímidamente a ${getDisplayNumber(victim, participants)}.`
        ];

        const actionText = actions[Math.floor(Math.random() * actions.length)];

        const gifUrl = await getAnimeGif('kiss');

        let attachment = null;
        if (gifUrl) attachment = { video: { url: gifUrl }, gifPlayback: true };

        await professionalResponse(sock, chat, actionText, [sender, victim], { quoted: m, attachment });
    }
};
