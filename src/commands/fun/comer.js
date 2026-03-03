const { getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');

module.exports = {
    name: 'comer',
    aliases: ['nom', 'feed', 'alimentar'],
    description: 'Come algo sabroso o dale de comer a alguien',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant;
        const victim = getTarget(m);

        let participants = [];
        if (chat.endsWith('@g.us')) {
            const meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
        }

        let actionText;
        let mentions = [sender];
        let category = 'nom'; // comer solo

        if (victim && victim !== sender) {
            category = 'feed'; // dar de comer
            actionText = `🍔 ${getDisplayNumber(sender, participants)} le está dando de comer en la boca a ${getDisplayNumber(victim, participants)}.`;
            mentions.push(victim);
        } else {
            actionText = `🍔 ${getDisplayNumber(sender, participants)} está comiendo algo muy rico.`;
        }

        const { getAnimeGif } = require('../../services/animeGifs');
        const gifUrl = await getAnimeGif(category);

        let attachment = null;
        if (gifUrl) attachment = { video: { url: gifUrl }, gifPlayback: true };

        await professionalResponse(sock, chat, actionText, mentions, { quoted: m, attachment });
    }
};
