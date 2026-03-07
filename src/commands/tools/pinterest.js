const { universalDownload } = require('../../services/downloader');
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

        if (!args[0] || (!args[0].includes('pinterest') && !args[0].includes('pin.it'))) {
            return professionalResponse(sock, chat, '⚠️ *Uso Incorrecto:*\nEnvía un enlace válido de Pinterest.', [realSender], { quoted: m });
        }

        await sock.sendMessage(chat, { react: { text: '📌', key: m.key } });

        try {
            const fs = require('fs');
            const result = await universalDownload(args[0]);

            // Usamos formato URL estable
            const mediaSource = result.tmpPath ? { url: result.tmpPath } : { url: result.url };

            if (result.type === 'video') {
                await sock.sendMessage(chat, { video: mediaSource, caption: style.createCard('Pinterest Video', `📌 Video de Pinterest`) }, { quoted: m });
            } else {
                await sock.sendMessage(chat, { image: mediaSource, caption: style.createCard('Pinterest Image', `📌 Imagen de Pinterest`) }, { quoted: m });
            }

            if (result.tmpPath) {
                setTimeout(() => {
                    if (fs.existsSync(result.tmpPath)) fs.unlinkSync(result.tmpPath);
                }, 10000);
            }
            await sock.sendMessage(chat, { react: { text: '✅', key: m.key } });
        } catch (error) {
            logger.error(`[Pinterest Command Error]: ${error.message}`);
            await professionalResponse(sock, chat, `❌ *Error:* No se pudo descargar el contenido.`, [realSender], { quoted: m });
        }
    }
};
