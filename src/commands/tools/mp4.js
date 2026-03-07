const { universalDownload } = require('../../services/downloader');
const { professionalResponse, getCachedMetadata, resolveIdentity } = require("../../utils/group");
const style = require("../../utils/style");
const logger = require('../../utils/logger');

module.exports = {
    name: 'mp4',
    aliases: ['ytvideo', 'ytmp4', 'mp4doc'],
    description: 'Descarga un video de YouTube (.mp4).',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const realSender = resolveIdentity(sender, participants);

        if (!args[0] || !args[0].includes('youtu')) {
            return professionalResponse(sock, chat, '⚠️ *Uso Incorrecto:*\nEnvía el enlace de YouTube.\nEj: *!mp4 https://youtube.com/watch...*', [realSender], { quoted: m });
        }

        await sock.sendMessage(chat, { react: { text: '🎥', key: m.key } });

        try {
            const fs = require('fs');
            const result = await universalDownload(args[0]);

            // Usamos formato URL para que Baileys lo maneje sin saturar memoria ni dar error toString
            const mediaSource = result.tmpPath ? { url: result.tmpPath } : { url: result.url };

            await sock.sendMessage(chat, {
                video: mediaSource,
                caption: style.createCard('YouTube Video',
                    `📝 Título: ${result.title}\n` +
                    `📺 Calidad: 720p\n` +
                    `⏱️ Duración: ${result.duration}\n` +
                    `👁️ Vistas: ${result.views}\n` +
                    `🔗 Enlace: ${result.url}`
                ),
                mimetype: 'video/mp4'
            }, { quoted: m });

            // Pequeño delay antes de borrar para asegurar que Baileys terminó de leer el stream
            if (result.tmpPath) {
                setTimeout(() => {
                    if (fs.existsSync(result.tmpPath)) fs.unlinkSync(result.tmpPath);
                }, 10000);
            }
            await sock.sendMessage(chat, { react: { text: '✅', key: m.key } });
        } catch (error) {
            logger.error(`[MP4 Command Error]: ${error.message}`);
            await professionalResponse(sock, chat, `❌ *Error:* No se pudo descargar el video.`, [realSender], { quoted: m });
        }
    }
};
