const { universalDownload, playYouTube } = require('../../services/downloader');
const { professionalResponse, getCachedMetadata, resolveIdentity } = require("../../utils/group");
const style = require("../../utils/style");
const logger = require('../../utils/logger');

module.exports = {
    name: 'mp4',
    aliases: ['ytvideo', 'ytmp4', 'mp4doc', 'video'],
    description: 'Busca y descarga un video de YouTube (.mp4).',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const realSender = resolveIdentity(sender, participants);

        if (!args.length) {
            return professionalResponse(sock, m, '♢ *Uso Incorrecto:*\nEnvía el enlace o el nombre del video.\nEj: *.mp4 despacito*', [realSender], { quoted: m });
        }

        await sock.sendMessage(chat, { react: { text: '🎥', key: m.key } });

        try {
            const fs = require('fs');
            let targetUrl = args[0];

            // Si no es un link de YouTube, buscamos
            if (!targetUrl.includes('youtu')) {
                const query = args.join(' ');
                const search = await playYouTube(query, false);
                if (!search || !search.url) throw new Error("No se encontraron resultados para tu búsqueda.");
                targetUrl = search.url;
            }

            // Descarga en segundo plano
            const result = await universalDownload(targetUrl);

            // PASO 2: Enviar el archivo
            const mediaSource = result.tmpPath ? { url: result.tmpPath } : { url: result.url };

            // Formatear vistas si vienen como número (en caso de que la API las devuelva crudas)
            const formattedViews = typeof result.views === 'number' 
                ? result.views.toLocaleString('es-ES') 
                : (result.views || 'Desconocido');

            await sock.sendMessage(chat, {
                video: mediaSource,
                caption: style.createCard('YouTube Video',
                    `✯ Título: *${result.title}*\n` +
                    `✯ Calidad: *Máxima* ✨\n` +
                    `✯ Duración: *${result.duration || 'N/A'}*\n` +
                    `✯ Vistas: *${formattedViews}*\n` +
                    `✯ Enlace: ${result.url || targetUrl}`
                ),
                mimetype: 'video/mp4'
            }, { quoted: m });

            // El video se guarda en la caché permanentemente para que la próxima vez sea instantáneo.
            await sock.sendMessage(chat, { react: { text: '✅', key: m.key } });
        } catch (error) {
            logger.error(`[MP4 Command Error]: ${error.message}`);
            await professionalResponse(sock, m, `♢ *Error:* No se pudo procesar el video. ${error.message}`, [realSender], { quoted: m });
        }
    }
};
