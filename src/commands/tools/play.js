const { playYouTube } = require('../../services/downloader');
const { professionalResponse } = require("../../utils/group");
const style = require("../../utils/style");

module.exports = {
    name: 'play',
    aliases: ['ytmp3', 'cancion', 'musica'],
    description: 'Busca y descarga el audio de un video de YouTube (.mp3).',
    async execute(sock, m, args) {
        if (!args.length) {
            return m.reply('⚠️ *Uso Incorrecto:*\nEscribe el título de la canción a buscar.\nEj: *!play My Universe Coldplay*');
        }

        const wantsAudio = args[0].toLowerCase() === 'audio';

        // Si el usuario puso !play audio, sacamos la palabra "audio" de la búsqueda real
        const cleanArgs = wantsAudio ? args.slice(1) : args;

        if (!cleanArgs.length) {
            return m.reply('⚠️ *Uso Incorrecto:*\nEscribe el título de la canción a buscar.\nEj: *!play My Universe Coldplay*\nPara descargar: *!play audio My Universe*');
        }

        const query = cleanArgs.join(' ');
        await sock.sendMessage(m.key.remoteJid, { react: { text: '🎵', key: m.key } });

        try {
            const fs = require('fs');
            // Le decimos al Downloader que SÓLO baje el archivo si 'wantsAudio' es verdadero
            const result = await playYouTube(query, wantsAudio);

            let footerText = wantsAudio ? `✅ Archivo MP3 Extraído` : `💡 Para bajar el MP3 escribe: !play audio ${query}`;

            const caption = style.section(
                'Music Downloader',
                `🎧 *Encontrado:* ${result.title}\n👤 *Canal:* ${result.channel}\n⏱️ *Duración:* ${result.duration}\n👁️ *Vistas:* ${result.views}\n🔗 *Link:* ${result.url}\n\n${footerText}`
            );

            // Enviar miniatura como aviso de texto
            await sock.sendMessage(m.key.remoteJid, {
                image: { url: result.thumbnail },
                caption: caption
            }, { quoted: m });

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
            await m.reply(`❌ *Error:*\n${error.message || "No se pudo descargar la canción."}`);
        }
    }
};
