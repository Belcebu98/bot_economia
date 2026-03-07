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
            // PASO 1: Respuesta instantánea para no bloquear
            await professionalResponse(sock, chat, style.createCard('YouTube Video', `⏳ *Buscando y preparando video...*\n🔗 ${args[0]}`), [realSender], { quoted: m });

            const result = await universalDownload(args[0]);

            // PASO 2: Enviar el archivo
            const mediaSource = result.tmpPath ? { url: result.tmpPath } : { url: result.url };

            await sock.sendMessage(chat, {
                video: mediaSource,
                caption: style.createCard('YouTube Video',
                    `📝 Título: ${result.title}\n` +
                    `📺 Calidad: Máxima ✨\n` +
                    `⏱️ Duración: ${result.duration}\n` +
                    `👁️ Vistas: ${result.views}\n` +
                    `🔗 Enlace: ${result.url}`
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
            logger.error(`[MP4 Command Error]: ${error.message}`);
            await professionalResponse(sock, chat, `❌ *Error:* No se pudo descargar el video. Verifica el enlace o intenta más tarde.`, [realSender], { quoted: m });
        }
    }
};
