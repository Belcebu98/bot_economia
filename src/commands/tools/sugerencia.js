const { getCleanNumber, getDisplayNumber, getCachedMetadata, professionalResponse, getSafeJid } = require('../../utils/group');
const { resolveJid } = require('../../utils/db');
const config = require('../../config/index');
const logger = require('../../utils/logger');

module.exports = {
    name: 'sugerencia',
    aliases: ['sugerir', 'idea'],
    description: 'Envía una sugerencia al creador',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;
        const text = args.join(' ');

        if (!text) return professionalResponse(sock, chat, '⚠️ Por favor, escribe tu sugerencia.\nEj: *!sugerencia añadir comando de juegos*', [sender], { quoted: m });

        const realSender = resolveJid(sender);

        const ownerJid = getSafeJid(config.owners[0]);
        if (!ownerJid) return professionalResponse(sock, chat, '⚠️ No se pudo enviar la sugerencia. Owner no configurado.', [sender], { quoted: m });
        const groupMetadata = chat.endsWith('@g.us') ? await getCachedMetadata(sock, chat) : null;
        const groupName = groupMetadata?.subject || (chat.endsWith('@g.us') ? chat : 'Chat Privado');

        const suggestMsg = `💡 *NUEVA SUGERENCIA* 💡\n\n` +
            `👤 *User:* ${getDisplayNumber(realSender, groupMetadata?.participants)}\n` +
            `🏠 *Grupo:* ${groupName}\n\n` +
            `📝 *Sugerencia:* ${text}`;

        try {
            await sock.sendMessage(ownerJid, { text: suggestMsg, mentions: [realSender] });
            await professionalResponse(sock, chat, '✅ ¡Gracias! Tu sugerencia ha sido enviada al creador.', [realSender], { quoted: m });
        } catch (e) {
            logger.error(`[SUGERENCIA ERROR]: ${e.message || e}`);
            await professionalResponse(sock, chat, '❌ No se pudo enviar la sugerencia.', [realSender], { quoted: m });
        }
    }
};
