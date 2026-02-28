const { getCleanNumber, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'casar',
    aliases: ['matrimonio', 'boda'],
    description: 'Simula una boda entre dos personas',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const mentions = m.message.extendedTextMessage?.contextInfo?.mentionedJid || [];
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
                return professionalResponse(sock, chat, '⚠️ Menciona a la persona con la que te quieres casar o a dos novios.', [m.sender || m.key.participant || m.participant], {quoted: m});
            }
        }

        let participants = [];
        if (chat.endsWith('@g.us')) {
            const meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
        }

        const text = `🎉 *¡TENEMOS UNA BODA!* 🎉\n\n💍 ${getDisplayNumber(target1, participants)} y ${getDisplayNumber(target2, participants)} se han unido en matrimonio.\n\n🎊 *¡QUE VIVAN LOS NOVIOS!* 🎊\n✨ ¡Felicidades por esta nueva etapa! ✨`;

        // Obtenemos la imagen como Buffer para evitar que salga en negro
        let bodaImage;
        const { safeGet } = require('../../utils/http');
        try {
            const response = await safeGet('https://i.imgur.com/v8tTTVg.png', { responseType: 'arraybuffer' });
            bodaImage = Buffer.from(response.data, 'binary');
        } catch (e) {
            bodaImage = { url: 'https://i.imgur.com/v8tTTVg.png' };
        }

        await professionalResponse(sock, chat, text, [target1, target2], {
            quoted: m,
            contextInfo: {
                externalAdReply: {
                    title: '💍 GRAN BODA EN EL GRUPO 💍',
                    body: '¡Ya podéis besar a la novia!',
                    thumbnail: bodaImage,
                    mediaType: 1,
                    renderLargerThumbnail: true
                }
            }
        });
    }
};

