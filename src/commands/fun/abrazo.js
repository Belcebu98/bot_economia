const { getCleanNumber, getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'abrazo',
    description: 'Acción de abrazar imaginaria',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.key.participant || m.participant;
        const victim = getTarget(m);

        if (victim === (m.key.participant || m.participant)) {
            return professionalResponse(sock, chat, '⚠️ Menciona o cita a alguien para darle un abrazo.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        let participants = [];
        if (chat.endsWith('@g.us')) {
            const meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
        }

        const { getAnimeGif } = require('../../services/animeGifs');

        const actions = [
            `🤗 ${getDisplayNumber(sender, participants)} le ha dado un gran abrazo a ${getDisplayNumber(victim, participants)} ✨`,
            `🫂 ${getDisplayNumber(sender, participants)} ha estrujado con cariño a ${getDisplayNumber(victim, participants)} ¡Cuidado que lo rompes!`,
            `💖 ${getDisplayNumber(sender, participants)} le da un abrazo cálido y tierno a ${getDisplayNumber(victim, participants)}...`,
            `🥰 ${getDisplayNumber(sender, participants)} corre y se abalanza sobre ${getDisplayNumber(victim, participants)} para darle un abrazo gigante.`,
            `✨ ${getDisplayNumber(sender, participants)} le regala un abrazo reconfortante a ${getDisplayNumber(victim, participants)}.`
        ];

        const actionText = actions[Math.floor(Math.random() * actions.length)];

        const gifUrl = await getAnimeGif('hug');

        let attachment = null;
        if (gifUrl) attachment = { video: { url: gifUrl }, gifPlayback: true };

        await professionalResponse(sock, chat, actionText, [sender, victim], { quoted: m, attachment });
    }
};
