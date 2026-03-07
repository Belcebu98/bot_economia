const { downloadTikTok } = require('../../services/downloader');
const { professionalResponse, getCachedMetadata, resolveIdentity } = require("../../utils/group");
const style = require("../../utils/style");
const logger = require('../../utils/logger');

module.exports = {
    name: 'tiktok',
    aliases: ['tk', 'tt', 'tiktokdl'],
    description: 'Descarga un video de TikTok sin marca de agua.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const realSender = resolveIdentity(sender, participants);

        if (!args[0] || !args[0].includes('tiktok')) {
            return professionalResponse(sock, chat, '⚠️ *Uso Incorrecto:*\nEnvía el enlace válido de un video de TikTok.\nEj: *!tiktok https://vm.tiktok.com/ZM...*', [realSender], { quoted: m });
        }

        const url = args[0];
        await sock.sendMessage(m.key.remoteJid, { react: { text: '🔄', key: m.key } });

        try {
            const result = await downloadTikTok(url);

            const caption = style.section(
                'Descargador TikTok',
                `📝 *Título:* ${result.title}\n👤 *Autor:* @${result.author}\n✨ *Calidad:* Sin Marca de Agua`
            );

            await sock.sendMessage(chat, {
                video: { url: result.videoUrl },
                caption: caption,
                mimetype: 'video/mp4',
                mentions: [realSender]
            }, { quoted: m });

            await sock.sendMessage(m.key.remoteJid, { react: { text: '✅', key: m.key } });

        } catch (error) {
            logger.error(`[TikTok Command Error]: ${error.message || error}`);
            await sock.sendMessage(m.key.remoteJid, { react: { text: '❌', key: m.key } }).catch(() => { });
            return professionalResponse(sock, chat, `❌ *Error:*\n${error.message || "No se pudo descargar el video."}`, [realSender], { quoted: m });
        }
    }
};
