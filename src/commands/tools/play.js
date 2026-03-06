const { playYouTube } = require('../../services/downloader');
const { professionalResponse } = require("../../utils/group");
const style = require("../../utils/style");

module.exports = {
    name: 'play',
    aliases: ['ytmp3', 'cancion', 'musica'],
    description: 'Busca y descarga el audio de un video de YouTube (.mp3).',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;
        if (!args.length) {
            return professionalResponse(sock, m.key.remoteJid, '⚠️ *Uso Incorrecto:*\nEscribe el título de la canción a buscar.\nEj: *.play My Universe Coldplay*', [sender], { quoted: m });
        }

        // NUEVA LÓGICA: Por defecto siempre descarga (true)
        // Solo si el primer arg es "info" entonces NO descarga (false)
        const onlyInfo = args[0].toLowerCase() === 'info';
        const cleanArgs = onlyInfo ? args.slice(1) : args;

        if (!cleanArgs.length) {
            return professionalResponse(sock, m.key.remoteJid, '⚠️ *Uso Incorrecto:*\nEscribe el título de la canción a buscar.\nEj: *.play My Universe Coldplay*\nPara solo info: *.play info My Universe*', [sender], { quoted: m });
        }

        const query = cleanArgs.join(' ');
        await sock.sendMessage(m.key.remoteJid, { react: { text: '🎵', key: m.key } });

        try {
            const fs = require('fs');
            // TRUE = descarga siempre, excepto si pusieron "info"
            const result = await playYouTube(query, !onlyInfo);

            const sectionTitle = 'YOUTUBE MUSIC';
            const downloadNotice = result.downloadError ? `\n\n${result.downloadError}` : '';
            
            // Nuevo footer: Si no pidió solo info y se descargó, mostrar que se enviará
            let footerText = '';
            if (onlyInfo) {
                footerText = `💡 Descargar: *.play ${query}*`;
            } else if (result.tmpFilePath) {
                footerText = `✅ Enviando Audio MP3...`;
            } else if (result.downloadError) {
                footerText = `⚠️ No se pudo descargar`;
            }

            const caption = style.section(
                sectionTitle,
                `📝 *Título:* ${result.title}\n` +
                `🕒 *Publicado:* ${result.published || 'Desconocido'}\n` +
                `👁️ *Vistas:* ${result.views}\n` +
                `⏱️ *Duración:* ${result.duration}\n` +
                `🔗 *Enlace:* ${result.url}` +
                `${downloadNotice}\n\n` +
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

            // Enviar respuesta profesional (Información + Link)
            await professionalResponse(sock, m.key.remoteJid, caption, [sender], options);

            // Si se descargó con éxito, enviar el audio (ahora por defecto siempre, excepto si pusieron "info")
            if (!onlyInfo && result.tmpFilePath) {
                const audioBuffer = fs.readFileSync(result.tmpFilePath);
                fs.unlinkSync(result.tmpFilePath);

                await sock.sendMessage(m.key.remoteJid, {
                    audio: audioBuffer,
                    mimetype: 'audio/mpeg',
                    ptt: false
                }, { quoted: m });
            }

            await sock.sendMessage(m.key.remoteJid, { react: { text: '✅', key: m.key } });

        } catch (error) {
            console.error("[Play Command Error]:", error);
            await sock.sendMessage(m.key.remoteJid, { react: { text: '❌', key: m.key } });
            await professionalResponse(sock, m.key.remoteJid, `❌ *Error Crítico:* ${error.message || "No se pudo procesar la búsqueda."}`, [sender], { quoted: m });
        }
    }
};
