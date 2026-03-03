const { getCleanNumber, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'casar',
    aliases: ['matrimonio', 'boda'],
    description: 'Simula una boda entre dos personas',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const mentions = m.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
        const { getTarget } = require('../../utils/group');

        let target1, target2;

        if (mentions.length >= 2) {
            target1 = mentions[0];
            target2 = mentions[1];
        } else if (mentions.length === 1) {
            target1 = m.key.participant || m.participant || m.sender;
            target2 = mentions[0];
        } else {
            const target = getTarget(m);
            if (target && target !== chat && target !== (m.key.participant || m.participant || m.sender)) {
                target1 = m.key.participant || m.participant || m.sender;
                target2 = target;
            } else {
                return professionalResponse(sock, chat, '⚠️ Menciona a la persona con la que te quieres casar o a dos novios.', [m.sender || m.key.participant || m.participant], { quoted: m });
            }
        }

        let participants = [];
        if (chat.endsWith('@g.us')) {
            const meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
        }

        const text = `💍 ${getDisplayNumber(target1, participants)} y ${getDisplayNumber(target2, participants)} se han casado. ¡Que vivan los novios! 🎉`;

        const { getAnimeGif } = require('../../services/animeGifs');
        const gifUrl = await getAnimeGif('cuddle');

        let attachment = null;
        if (gifUrl) attachment = { video: { url: gifUrl }, gifPlayback: true };

        await professionalResponse(sock, chat, text, [target1, target2], {
            quoted: m,
            attachment
        });
    }
};

