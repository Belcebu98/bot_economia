const { getDisplayNumber, getCachedMetadata, professionalResponse, getSafeJid, resolveIdentity } = require('../../utils/group');
const config = require('../../config/index');
const logger = require('../../utils/logger');
const style = require('../../utils/style');

module.exports = {
    name: 'feedback',
    aliases: ['reporte', 'sugerencia', 'bug', 'idea', 'reportar', 'sugerir'],
    description: 'Envía un reporte de error o una sugerencia al creador',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;
        const text = args.join(' ');

        // Determinar tipo según el comando usado
        const usedCommand = m.body.slice(1).trim().split(' ')[0].toLowerCase();
        const isBug = ['reporte', 'bug', 'reportar'].includes(usedCommand);
        const typeLabel = isBug ? 'REPORTE DE ERROR' : 'SUGERENCIA / IDEA';
        const typeEmoji = isBug ? '🚨' : '💡';

        if (!text) {
            const example = isBug ? '*!reporte el comando sticker no carga*' : '*!sugerencia añadir comando de juegos*';
            return professionalResponse(sock, chat, `⚠️ Por favor, especifica tu ${isBug ? 'error' : 'sugerencia'}.\nEj: ${example}`, [sender], { quoted: m });
        }

        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const realSender = resolveIdentity(sender, participants);

        const ownerJid = getSafeJid(config.owners[0]);
        if (!ownerJid) return professionalResponse(sock, chat, '⚠️ No se pudo enviar el mensaje. Owner no configurado.', [sender], { quoted: m });

        const groupName = metadata?.subject || (chat.endsWith('@g.us') ? chat : 'Chat Privado');

        const reportMsg = `${typeEmoji} *NUEVO ${typeLabel}* ${typeEmoji}\n\n` +
            `👤 *User:* ${getDisplayNumber(realSender, participants)}\n` +
            `🏠 *Grupo:* ${groupName}\n\n` +
            `📝 *Contenido:* ${text}`;

        try {
            await sock.sendMessage(ownerJid, { text: reportMsg, mentions: [realSender] });
            const successMsg = isBug
                ? '✅ Tu reporte ha sido enviado al creador. ¡Gracias!'
                : '✅ ¡Gracias! Tu sugerencia ha sido enviada al creador.';

            await professionalResponse(sock, chat, successMsg, [realSender], { quoted: m });
            await sock.sendMessage(chat, { react: { text: typeEmoji, key: m.key } });
        } catch (e) {
            logger.error(`[FEEDBACK ERROR]: ${e.message || e}`);
            await professionalResponse(sock, chat, '❌ No se pudo enviar el mensaje en este momento.', [realSender], { quoted: m });
        }
    }
};
