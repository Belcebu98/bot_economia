const { getCleanNumber, getDisplayNumber, getCachedMetadata, professionalResponse, getSafeJid } = require('../../utils/group');
const { resolveJid } = require('../../utils/db');
const config = require('../../config/index');
const logger = require('../../utils/logger');

module.exports = {
    name: 'reporte',
    aliases: ['reportar', 'bug'],
    description: 'Envía un reporte de error al creador',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;
        const text = args.join(' ');

        if (!text) return professionalResponse(sock, chat, '⚠️ Por favor, especifica el error o comando que falla.\nEj: *!reporte el comando sticker no carga*', [sender], { quoted: m });

        const realSender = resolveJid(sender);

        const ownerJid = getSafeJid(config.owners[0]);
        if (!ownerJid) return professionalResponse(sock, chat, '⚠️ No se pudo enviar el reporte. Owner no configurado.', [sender], { quoted: m });
        const groupMetadata = chat.endsWith('@g.us') ? await getCachedMetadata(sock, chat) : null;
        const groupName = groupMetadata?.subject || (chat.endsWith('@g.us') ? chat : 'Chat Privado');

        const reportMsg = `🚨 *NUEVO REPORTE* 🚨\n\n` +
            `👤 *User:* ${getDisplayNumber(realSender, groupMetadata?.participants)}\n` +
            `🏠 *Grupo:* ${groupName}\n\n` +
            `📝 *Reporte:* ${text}`;

        try {
            await sock.sendMessage(ownerJid, { text: reportMsg, mentions: [realSender] });
            await professionalResponse(sock, chat, '✅ Tu reporte ha sido enviado al creador. ¡Gracias!', [realSender], { quoted: m });
        } catch (e) {
            logger.error(`[REPORTE ERROR]: ${e.message || e}`);
            await professionalResponse(sock, chat, '❌ No se pudo enviar el reporte en este momento.', [realSender], { quoted: m });
        }
    }
};
