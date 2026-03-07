const { universalDownload } = require('../../services/downloader');
const { professionalResponse, getCachedMetadata, resolveIdentity } = require("../../utils/group");
const style = require("../../utils/style");
const logger = require('../../utils/logger');

module.exports = {
    name: 'facebook',
    aliases: ['fb', 'facebookdl'],
    description: 'Descarga un video de Facebook.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const realSender = resolveIdentity(sender, participants);

        if (!args[0] || (!args[0].includes('facebook') && !args[0].includes('fb.watch'))) {
            return professionalResponse(sock, chat, '⚠️ *Uso Incorrecto:*\nEnvía el enlace válido de un video de Facebook.', [realSender], { quoted: m });
        }

        await sock.sendMessage(chat, { react: { text: '🔄', key: m.key } });

        try {
            const fs = require('fs');
            const result = await universalDownload(args[0]);

            const mediaSource = result.tmpPath ? { url: result.tmpPath } : { url: result.url };

            await sock.sendMessage(chat, {
                video: mediaSource,
                caption: style.createCard('Facebook Video',
                    `📝 Título: ${result.title || 'Video de Facebook'}\n` +
                    `📺 Calidad: Máxima ✨\n` +
                    `⏱️ Duración: ${result.duration || 'N/A'}\n` +
                    `🔗 Enlace: ${args[0]}`
                ),
                mimetype: 'video/mp4'
            }, { quoted: m });

            if (result.tmpPath) {
                setTimeout(() => {
                    if (fs.existsSync(result.tmpPath)) fs.unlinkSync(result.tmpPath);
                }, 10000);
            }
            await sock.sendMessage(chat, { react: { text: '✅', key: m.key } });
        } catch (error) {
            logger.error(`[Facebook Command Error]: ${error.message}`);
            await professionalResponse(sock, chat, `❌ *Error:* No se pudo descargar el video.`, [realSender], { quoted: m });
        }
    }
};
