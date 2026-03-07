const { downloadTikTok } = require('../../services/downloader');
const { professionalResponse } = require("../../utils/group");
const style = require("../../utils/style");
const logger = require('../../utils/logger');

module.exports = {
    name: 'tiktok',
    aliases: ['tk', 'tt', 'tiktokdl'],
    description: 'Descarga un video de TikTok sin marca de agua.',
    async execute(sock, m, args) {
        const sender = m.sender || m.key.participant || m.participant;

        if (!args[0] || !args[0].includes('tiktok')) {
            return professionalResponse(sock, m.key.remoteJid, '⚠️ *Uso Incorrecto:*\nEnvía el enlace válido de un video de TikTok.\nEj: *!tiktok https://vm.tiktok.com/ZM...*', [sender], { quoted: m });
        }

        const url = args[0];
        await sock.sendMessage(m.key.remoteJid, { react: { text: '🔄', key: m.key } });

        try {
            const result = await downloadTikTok(url);

            const caption = style.section(
                'Descargador TikTok',
                `📝 *Título:* ${result.title}\n👤 *Autor:* @${result.author}\n✨ *Calidad:* Sin Marca de Agua`
            );

            // Enviar el video
            await sock.sendMessage(m.key.remoteJid, {
                video: { url: result.videoUrl },
                caption: caption,
                mimetype: 'video/mp4',
                mentions: [sender]
            }, { quoted: m });

            await sock.sendMessage(m.key.remoteJid, { react: { text: '✅', key: m.key } });

        } catch (error) {
            logger.error(`[TikTok Command Error]: ${error.message || error}`);
            try { await sock.sendMessage(m.key.remoteJid, { react: { text: '❌', key: m.key } }); } catch (e) { }
            return professionalResponse(sock, m.key.remoteJid, `❌ *Error:*\n${error.message || "No se pudo descargar el video."}`, [sender], { quoted: m });
        }
    }
};
