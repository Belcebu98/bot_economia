const { getCleanNumber, getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'tonto',
    aliases: ['tonta', 'idiota', 'estupido', 'estupida'],
    description: 'Calcula el nivel de tontería de alguien',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const victim = getTarget(m);
        const usedCommand = m.body.slice(1).trim().split(' ')[0].toLowerCase();

        const sender = m.sender || m.key.participant || m.participant;

        if (victim === sender || !victim) {
            return professionalResponse(sock, chat, '⚠️ Menciona o cita a alguien.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        let participants = [];
        if (chat.endsWith('@g.us')) {
            const meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
        }

        const percentage = Math.floor(Math.random() * 101);
        let actionText = '';
        let gifCategory = 'facepalm';

        if (percentage < 30) {
            gifCategory = 'pat';
            actionText = `✨ ${getDisplayNumber(sender, participants)} acaricia amistosamente a ${getDisplayNumber(victim, participants)} por tontit@.`;
        } else if (percentage > 80) {
            gifCategory = 'slap';
            actionText = `💥 ${getDisplayNumber(sender, participants)} le ha dado un buen bofetón a ${getDisplayNumber(victim, participants)} por tont@.`;
        } else {
            gifCategory = 'facepalm';
            actionText = `🤦‍♂️ ${getDisplayNumber(sender, participants)} se lleva la mano a la cara con las tonterías de ${getDisplayNumber(victim, participants)}.`;
        }

        const { getAnimeGif } = require('../../services/animeGifs');

        const gifUrl = await getAnimeGif(gifCategory);

        let attachment = null;
        if (gifUrl) attachment = { video: { url: gifUrl }, gifPlayback: true };

        await professionalResponse(sock, chat, actionText, [sender, victim], { quoted: m, attachment });
    }
};
