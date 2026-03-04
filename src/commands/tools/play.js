const { playYouTube } = require('../../services/downloader');
const { professionalResponse } = require("../../utils/group");
const style = require("../../utils/style");

module.exports = {
    name: 'play',
    aliases: ['ytmp3', 'cancion', 'musica'],
    description: 'Busca y descarga el audio de un video de YouTube (.mp3).',
    async execute(sock, m, args) {
        if (!args.length) {
            return professionalResponse(sock, m.key.remoteJid, '⚠️ *Uso Incorrecto:*\nEscribe el título de la canción a buscar.\nEj: *.play My Universe Coldplay*', [m.sender], { quoted: m });
        }

        const wantsAudio = args[0].toLowerCase() === 'audio';

        // Si el usuario puso !play audio, sacamos la palabra "audio" de la búsqueda real
        const cleanArgs = wantsAudio ? args.slice(1) : args;

        if (!cleanArgs.length) {
            return professionalResponse(sock, m.key.remoteJid, '⚠️ *Uso Incorrecto:*\nEscribe el título de la canción a buscar.\nEj: *.play My Universe Coldplay*\nPara descargar: *.play audio My Universe*', [m.sender], { quoted: m });
        }

        const query = cleanArgs.join(' ');
        await sock.sendMessage(m.key.remoteJid, { react: { text: '🎵', key: m.key } });

        try {
            const fs = require('fs');
            const result = await playYouTube(query, wantsAudio);

            // Calcular Uptime
            const upMs = Date.now() - (global.startTime || Date.now());
            const s = Math.floor((upMs / 1000) % 60);
            const mn = Math.floor((upMs / (1000 * 60)) % 60);
            const h = Math.floor((upMs / (1000 * 60 * 60)) % 24);
            const up = `${h > 0 ? `${h}h ` : ''}${mn}m ${s}s`;

            const sectionTitle = wantsAudio ? 'AUDIO DOWNLOADER' : 'YOUTUBE MUSIC';
            const footerText = wantsAudio ? `✅ Archivo MP3 Enviado` : `💡 Bajar MP3: *.play audio ${query}*`;

            const caption = style.section(
                sectionTitle,
                `📝 *Título:* ${result.title}\n` +
                `� *Publicado:* ${result.published || 'Desconocido'}\n` +
                `👁️ *Vistas:* ${result.views}\n` +
                `⏱️ *Duración:* ${result.duration}\n` +
                `🔗 *Enlace:* ${result.url}\n\n` +
                `${footerText}`
            );

            // Opciones Premium con externalAdReply (Igual que .menu y .top)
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

            // Enviar respuesta profesional
            await professionalResponse(sock, m.key.remoteJid, caption, [m.sender], options);

            // Solo enviamos y borramos si el usuario pidió descagar el audio físicamente
            if (wantsAudio && result.tmpFilePath) {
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
            await professionalResponse(sock, m.key.remoteJid, `❌ *Error:*\n${error.message || "No se pudo descargar la canción."}`, [m.sender], { quoted: m });
        }
    }
};
