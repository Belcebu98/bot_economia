const { getCleanNumber, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'divorciar',
    aliases: ['divorcio', 'separar'],
    description: 'Simula un divorcio doloroso entre dos personas',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const mentions = m.message.extendedTextMessage?.contextInfo?.mentionedJid || [];
        const { getTarget } = require('../../utils/group');

        let target1, target2;

        if (mentions.length >= 2) {
            target1 = mentions[0];
            target2 = mentions[1];
        } else if (mentions.length === 1) {
            target1 = m.sender;
            target2 = mentions[0];
        } else {
            const target = getTarget(m);
            if (target && target !== chat && target !== m.sender) {
                target1 = m.sender;
                target2 = target;
            } else {
                return professionalResponse(sock, chat, '⚠️ Menciona a la persona de la que te quieres divorciar o a los dos implicados.', [m.sender], { quoted: m });
            }
        }

        let participants = [];
        if (chat.endsWith('@g.us')) {
            const meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
        }

        const text = `💔 *¡RUPTURA CONFIRMADA!* 💔\n\n📄 **${getDisplayNumber(target1, participants)}** y **${getDisplayNumber(target2, participants)}** han firmado los papeles del divorcio.\n\n⚖️ *Se acabó el amor...*\n💸 ¡Que empiecen los juicios por la custodia de los michis!`;

        let divorcioImage;
        const { safeGet } = require('../../utils/http');
        try {
            // Imagen representativa de divorcio / corazón roto
            const response = await safeGet('https://i.imgur.com/kP8X5z8.png', { responseType: 'arraybuffer' });
            divorcioImage = Buffer.from(response.data, 'binary');
        } catch (e) {
            divorcioImage = { url: 'https://i.imgur.com/kP8X5z8.png' }; // Fallback a corazón roto manga
        }

        await professionalResponse(sock, chat, text, [target1, target2], {
            quoted: m,
            contextInfo: {
                externalAdReply: {
                    title: '💔 TRÁGICO DIVORCIO EN EL GRUPO 💔',
                    body: 'El amor ha muerto oficialmente.',
                    thumbnail: divorcioImage,
                    mediaType: 1,
                    renderLargerThumbnail: true
                }
            }
        });
    }
};
