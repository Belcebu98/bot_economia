const { universalDownload, searchPinterest } = require('../../services/downloader');
const { professionalResponse, getCachedMetadata, resolveIdentity } = require("../../utils/group");
const style = require("../../utils/style");
const logger = require('../../utils/logger');

module.exports = {
    name: 'pinterest',
    aliases: ['pin', 'pindl'],
    description: 'Descarga una imagen o video de Pinterest.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const realSender = resolveIdentity(sender, participants);

        const query = args.join(' ');
        const isUrl = query.includes('pinterest.com') || query.includes('pin.it');

        await sock.sendMessage(chat, { react: { text: isUrl ? '📌' : '🔍', key: m.key } });

        try {
            const fs = require('fs');
            let mediaSource;
            let captionText;

            if (isUrl) {
                // MODO DESCARGA (LINK)
                const result = await universalDownload(query);
                mediaSource = result.tmpPath ? { url: result.tmpPath } : { url: result.url };

                if (result.type === 'video') {
                    await sock.sendMessage(chat, {
                        video: mediaSource,
                        caption: style.createCard('Pinterest Video', `📌 Video descargado desde enlace.`)
                    }, { quoted: m });
                } else {
                    await sock.sendMessage(chat, {
                        image: mediaSource,
                        caption: style.createCard('Pinterest Image', `📌 Imagen descargada desde enlace.`)
                    }, { quoted: m });
                }

                if (result.tmpPath) {
                    setTimeout(() => {
                        if (fs.existsSync(result.tmpPath)) fs.unlinkSync(result.tmpPath);
                    }, 10000);
                }
            } else {
                // MODO BÚSQUEDA (TEXTO)
                const results = await searchPinterest(query);
                const randomImg = results[Math.floor(Math.random() * Math.min(results.length, 5))]; // Un poco de azar entre los primeros resultados

                await sock.sendMessage(chat, {
                    image: { url: randomImg },
                    caption: style.createCard('Pinterest Search', `🔍 Resultado para: ${query}\n📌 Fuente: Pinterest`)
                }, { quoted: m });
            }

            await sock.sendMessage(chat, { react: { text: '✅', key: m.key } });
        } catch (error) {
            logger.error(`[Pinterest Command Error]: ${error.message}`);
            await sock.sendMessage(chat, { react: { text: '❌', key: m.key } });
            await professionalResponse(sock, chat, `❌ *Error:* No se pudo procesar tu solicitud.\n\n${error.message || 'Inténtalo de nuevo más tarde.'}`, [realSender], { quoted: m });
        }
    }
};
