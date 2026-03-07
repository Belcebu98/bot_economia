const axios = require('axios');
const cheerio = require('cheerio');
const { professionalResponse, getCachedMetadata, resolveIdentity } = require("../../utils/group");
const style = require("../../utils/style");
const logger = require('../../utils/logger');

module.exports = {
    name: 'mediafire',
    aliases: ['mf', 'mfdl'],
    description: 'Descarga archivos de MediaFire.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const realSender = resolveIdentity(sender, participants);

        if (!args[0] || !args[0].includes('mediafire')) {
            return professionalResponse(sock, chat, '⚠️ *Uso Incorrecto:*\nEnvía un enlace de MediaFire.', [realSender], { quoted: m });
        }

        await sock.sendMessage(chat, { react: { text: '📂', key: m.key } });

        try {
            const res = await axios.get(args[0]);
            const $ = cheerio.load(res.data);
            const downloadUrl = $('#downloadButton').attr('href');
            const fileName = $('.dl-info > .intro > .filename').text().trim();
            const fileSize = $('.dl-info > .intro > .filetype > span').text().trim().replace('(', '').replace(')', '');

            if (!downloadUrl) throw new Error("No se pudo encontrar el botón de descarga.");

            await sock.sendMessage(chat, {
                document: { url: downloadUrl },
                fileName: fileName || 'archivo_mediafire',
                mimetype: 'application/octet-stream',
                caption: style.section('MediaFire', `📝 *Nombre:* ${fileName}\n📦 *Tamaño:* ${fileSize}`)
            }, { quoted: m });

            await sock.sendMessage(chat, { react: { text: '✅', key: m.key } });
        } catch (error) {
            logger.error(`[MediaFire Command Error]: ${error.message}`);
            await professionalResponse(sock, chat, `❌ *Error:* No se pudo descargar el archivo.`, [realSender], { quoted: m });
        }
    }
};
