const { getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');

module.exports = {
    name: 'disparar',
    aliases: ['matar', 'shoot', 'pew'],
    description: 'Simula un tiroteo de anime SFW hacia otra persona',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant;
        const victim = getTarget(m);

        if (victim === sender || !victim) {
            return professionalResponse(sock, chat, '⚠️ Menciona o cita a alguien para acribillarlo (de broma).', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        let participants = [];
        if (chat.endsWith('@g.us')) {
            const meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
        }

        const actionText = `🔫 ${getDisplayNumber(sender, participants)} sacó el arsenal y ha acribillado a ${getDisplayNumber(victim, participants)}.`;

        const { getAnimeGif } = require('../../services/animeGifs');
        const gifUrl = await getAnimeGif('shoot');

        let attachment = null;
        if (gifUrl) attachment = { video: { url: gifUrl }, gifPlayback: true };

        await professionalResponse(sock, chat, actionText, [sender, victim], { quoted: m, attachment });
    }
};
