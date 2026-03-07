const { playYouTube } = require('../../services/downloader');
const { professionalResponse, getCachedMetadata, resolveIdentity } = require("../../utils/group");
const style = require("../../utils/style");
const logger = require("../../utils/logger");
const config = require('../../config/index');

module.exports = {
    name: 'play',
    aliases: ['ytmp3', 'cancion', 'musica', 'yt', 'ytaudio', 'playaudio'],
    description: 'Busca y descarga el audio de un video de YouTube (.mp3).',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const realSender = resolveIdentity(sender, participants);

        const mainPrefix = (config.prefix && config.prefix[0]) || '!';
        if (!args.length) {
            return professionalResponse(sock, chat, `⚠️ *Uso Incorrecto:*\nEscribe el título de la canción a buscar.\nEj: *${mainPrefix}play My Universe Coldplay*`, [realSender], { quoted: m });
        }

        // LÓGICA: Por defecto solo muestra info (false)
        // Solo si el primer arg es "audio" entonces SÍ descarga (true)
        const wantsAudio = args[0].toLowerCase() === 'audio';
        const cleanArgs = wantsAudio ? args.slice(1) : args;

        if (!cleanArgs.length) {
            return professionalResponse(sock, m.key.remoteJid, `⚠️ *Uso Incorrecto:*\nEscribe el título de la canción a buscar.\nEj: *${mainPrefix}play My Universe Coldplay*\nPara descargar: *${mainPrefix}play audio My Universe*`, [sender], { quoted: m });
        }

        const query = cleanArgs.join(' ');
        await sock.sendMessage(m.key.remoteJid, { react: { text: '🎵', key: m.key } });

        try {
            const fs = require('fs');
            // PASO 1: Solo metadatos (Rápido)
            const result = await playYouTube(query, false);

            const sectionTitle = 'YOUTUBE MUSIC';

            // Footer: Mostrar estado inicial
            let footerText = wantsAudio ? `⏳ Descargando Audio...` : `💡 Descargar MP3: *${mainPrefix}play audio ${query}*`;

            const infoCaption = style.section(
                sectionTitle,
                `📝 *Título:* ${result.title}\n` +
                `🕒 *Publicado:* ${result.published || 'Desconocido'}\n` +
                `👁️ *Vistas:* ${result.views}\n` +
                `⏱️ *Duración:* ${result.duration}\n` +
                `🔗 *Enlace:* ${result.url}\n\n` +
                `${footerText}`
            );

            // Uptime para el contextInfo
            const upMs = Date.now() - (global.startTime || Date.now());
            const s = Math.floor((upMs / 1000) % 60);
            const mn = Math.floor((upMs / (1000 * 60)) % 60);
            const h = Math.floor((upMs / (1000 * 60 * 60)) % 24);
            const up = `${h > 0 ? `${h}h ` : ''}${mn}m ${s}s`;

            const options = {
                quoted: m,
                instant: true,
                contextInfo: {
                    externalAdReply: {
                        title: 'Youtube Music',
                        body: `Bot activo : ${up}`,
                        thumbnailUrl: result.thumbnail,
                        mediaType: 1,
                        renderLargerThumbnail: true
                    }
                }
            };

            // Enviar respuesta inicial RÁPIDAMENTE
            await professionalResponse(sock, chat, infoCaption, [realSender], options);

            // PASO 2: Si pidió audio, ahora descargamos (Lento)
            if (wantsAudio) {
                const downloadResult = await playYouTube(query, true);

                if (downloadResult.tmpFilePath) {
                    await sock.sendMessage(m.key.remoteJid, {
                        audio: { url: downloadResult.tmpFilePath },
                        mimetype: 'audio/mpeg',
                        ptt: false
                    }, { quoted: m });

                    // Delay antes de borrar
                    setTimeout(() => {
                        if (fs.existsSync(downloadResult.tmpFilePath)) fs.unlinkSync(downloadResult.tmpFilePath);
                    }, 10000);

                    await sock.sendMessage(m.key.remoteJid, { react: { text: '✅', key: m.key } });
                } else if (downloadResult.downloadError) {
                    await professionalResponse(sock, chat, downloadResult.downloadError, [realSender], { quoted: m });
                }
            }

        } catch (error) {
            logger.error(`[Play Command Error]: ${error.message}`);
            await sock.sendMessage(chat, { react: { text: '❌', key: m.key } });
            await professionalResponse(sock, chat, `❌ *Error Crítico:* ${error.message || "No se pudo procesar la búsqueda."}`, [realSender], { quoted: m });
        }
    }
};
