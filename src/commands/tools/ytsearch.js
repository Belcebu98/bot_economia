const { searchYouTube } = require('../../services/downloader');
const { professionalResponse, getCachedMetadata, resolveIdentity } = require("../../utils/group");
const style = require("../../utils/style");
const logger = require('../../utils/logger');

module.exports = {
    name: 'ytsearch',
    aliases: ['search', 'yts'],
    description: 'Busca videos en YouTube.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const realSender = resolveIdentity(sender, participants);

        if (!args.length) {
            return professionalResponse(sock, chat, '⚠️ *Uso Incorrecto:*\nEscribe lo que quieres buscar en YouTube.', [realSender], { quoted: m });
        }

        const query = args.join(' ');
        await sock.sendMessage(chat, { react: { text: '🔍', key: m.key } });

        try {
            const results = await searchYouTube(query);
            if (!results.length) throw new Error("No se encontraron resultados.");

            let text = `🔍 *RESULTADOS DE BÚSQUEDA*\n\n`;
            results.forEach((v, i) => {
                text += `*${i + 1}.* ${v.title}\n`;
                text += `  ➞ ⏱️ Duración: ${v.timestamp}\n`;
                text += `  ➞ 🔗 Link: ${v.url}\n\n`;
            });

            const card = style.createCard('YOUTUBE SEARCH', text, 'Resultados ordenados por relevancia');
            await professionalResponse(sock, chat, card, [realSender], { quoted: m });
            await sock.sendMessage(chat, { react: { text: '✅', key: m.key } });
        } catch (error) {
            logger.error(`[YTSearch Command Error]: ${error.message}`);
            await professionalResponse(sock, chat, `❌ *Error:* ${error.message}`, [realSender], { quoted: m });
        }
    }
};
