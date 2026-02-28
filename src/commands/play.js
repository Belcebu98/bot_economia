const YTMusic = require('ytmusic-api');
const { ytmp3 } = require('ruhend-scraper');
const axios = require('axios');
const fs = require('fs');
const path = require('path');

const { professionalResponse } = require('../utils/group');

module.exports = {
    name: 'play',
    aliases: ['p', 'musica'],
    description: 'Busca música en YouTube. Usa !play audio [nombre] para descargar.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;

        if (args.length === 0) {
            return professionalResponse(sock, chat, '⚠️ Uso:\n*!play [nombre]* (Para buscar info)\n*!play audio [nombre]* (Para descargar MP3)', [m.sender || m.key.participant || m.participant], {quoted: m});
        }

        const query = args.join(' ');

        if (!query) {
            return professionalResponse(sock, chat, '⚠️ Escribe el nombre de la canción.', [m.sender || m.key.participant || m.participant], {quoted: m});
        }

        try {
            await sock.sendMessage(chat, { react: { text: '⏳', key: m.key } });

            // 1. BUSCAR EN YOUTUBE MUSIC
            const ytm = new YTMusic();
            await ytm.initialize();

            const search = await ytm.search(query, 'SONG');
            const song = search[0];

            if (!song || !song.videoId) {
                await sock.sendMessage(chat, { react: { text: '❌', key: m.key } });
                return professionalResponse(sock, chat, '❌ No se encontraron canciones en YT Music.', [m.sender || m.key.participant || m.participant], {quoted: m});
            }

            const videoUrl = `https://music.youtube.com/watch?v=${song.videoId}`;

            // --- CALCULAR TIEMPO ACTIVO ---
            const uptimeMs = Date.now() - (global.startTime || Date.now());
            const seconds = Math.floor((uptimeMs / 1000) % 60);
            const minutes = Math.floor((uptimeMs / (1000 * 60)) % 60);
            const hours = Math.floor((uptimeMs / (1000 * 60 * 60)) % 24);
            const uptimeStr = `${hours > 0 ? `${hours} horas, ` : ''}${minutes} minutos, ${seconds} segundos`;

            // 2. CONSTRUIR EL MENSAJE INFORMATIVO
            let infoText = `📌 *TITULO:* ${song.name}\n`;
            infoText += `👤 *ARTISTA:* ${song.artist?.name || 'Desconocido'}\n`;
            infoText += `💿 *ALBUM:* ${song.album?.name || 'Sencillo'}\n`;
            infoText += `🔗 *Enlace:* ${videoUrl}\n\n`;

            infoText += `⏳ *Búsqueda de YT Music Finalizada*`;

            // Obtenemos la miniatura de la propia API de Music
            let thumbnailBuffer;
            const thumbUrl = song.thumbnails?.[0]?.url || song.thumbnails?.[1]?.url;

            const { safeGet } = require('../utils/http');
            if (thumbUrl) {
                try {
                    const response = await safeGet(thumbUrl, { responseType: 'arraybuffer' });
                    thumbnailBuffer = Buffer.from(response.data, 'binary');
                } catch (e) {
                    thumbnailBuffer = { url: thumbUrl }; // Fallback
                }
            }

            // 3. ENVIAR INFO CON LA TARJETA SOLICITADA
            await professionalResponse(sock, chat, infoText, [], {
                quoted: m,
                contextInfo: {
                    externalAdReply: {
                        title: `*🎵 YOUTUBE MUSIC 🎵*`,
                        body: `BotActivo: ${uptimeStr}`,
                        thumbnail: thumbnailBuffer,
                        mediaType: 2,
                        mediaUrl: videoUrl,
                        sourceUrl: videoUrl,
                        renderLargerThumbnail: true
                    }
                }
            });

        } catch (e) {
            console.error('Play Error:', e);
            await sock.sendMessage(chat, { react: { text: '❌', key: m.key } });
            professionalResponse(sock, chat, '❌ Error al procesar.', [m.sender || m.key.participant || m.participant], {quoted: m});
        }
    }
};
