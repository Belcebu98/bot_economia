const { getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');

module.exports = {
    name: 'saludar',
    aliases: ['hola', 'wave'],
    description: 'Saluda al grupo o a una persona en específico',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant;
        const victim = getTarget(m); // Opcional

        let participants = [];
        if (chat.endsWith('@g.us')) {
            const meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
        }

        let actionText;
        let mentions = [sender];

        if (victim && victim !== sender) {
            actionText = `👋 ${getDisplayNumber(sender, participants)} está saludando muy felizmente a ${getDisplayNumber(victim, participants)}.`;
            mentions.push(victim);
        } else {
            actionText = `👋 ${getDisplayNumber(sender, participants)} entra saludando a todo el grupo. ¡Hola!`;
        }

        const { getAnimeGif } = require('../../services/animeGifs');
        const gifUrl = await getAnimeGif('wave');

        let attachment = null;
        if (gifUrl) attachment = { video: { url: gifUrl }, gifPlayback: true };

        await professionalResponse(sock, chat, actionText, mentions, { quoted: m, attachment });
    }
};
