const { universalDownload } = require('../../services/downloader');
const { professionalResponse, getCachedMetadata, resolveIdentity } = require("../../utils/group");
const style = require("../../utils/style");
const logger = require('../../utils/logger');

module.exports = {
    name: 'spotify',
    aliases: ['sp', 'song'],
    description: 'Descarga una canción de Spotify (vía búsqueda YouTube).',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const realSender = resolveIdentity(sender, participants);

        if (!args[0]) {
            return professionalResponse(sock, chat, '⚠️ *Uso Incorrecto:*\nEnvía el nombre de la canción o el enlace de Spotify.', [realSender], { quoted: m });
        }

        await sock.sendMessage(chat, { react: { text: '🎵', key: m.key } });

        try {
            const fs = require('fs');
            // Usamos universalDownload que internamente puede manejar búsuqedas si yt-dlp está configurado
            // O mejor, usamos una búsqueda directa si es texto
            let query = args.join(' ');
            if (query.includes('spotify.com')) {
                // Si es link de spotify, yt-dlp a veces lo resuelve, si no, intentamos extraer título
                // Por ahora, lo tratamos como búsqueda de metadatos
            }

            // yt-dlp maneja búsquedas con "ytsearch:"
            const searchUrl = query.startsWith('http') ? query : `ytsearch1:${query}`;
            const result = await universalDownload(searchUrl);

            await sock.sendMessage(chat, {
                audio: { url: result.tmpPath || result.url },
                mimetype: 'audio/mpeg',
                ptt: false
            }, { quoted: m });

            await sock.sendMessage(chat, {
                text: style.createCard('Spotify Download',
                    `🎵 Canción: ${result.title}\n` +
                    `⏱️ Duración: ${result.duration}\n` +
                    `🔗 Fuente: ${result.url || 'YouTube'}`
                )
            }, { quoted: m });

            if (result.tmpPath) {
                setTimeout(() => {
                    if (fs.existsSync(result.tmpPath)) fs.unlinkSync(result.tmpPath);
                }, 10000);
            }
            await sock.sendMessage(chat, { react: { text: '✅', key: m.key } });

        } catch (error) {
            logger.error(`[Spotify Command Error]: ${error.message}`);
            await professionalResponse(sock, chat, `❌ *Error:* No se pudo descargar la canción.`, [realSender], { quoted: m });
        }
    }
};
