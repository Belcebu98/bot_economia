const { getCleanNumber, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');

module.exports = {
    name: 'reporte',
    aliases: ['reportar', 'bug'],
    description: 'Envía un reporte de error al creador',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.key.participant || m.participant || m.key.remoteJid;
        const text = args.join(' ');

        if (!text) return professionalResponse(sock, chat, '⚠️ Por favor, especifica el error o comando que falla.\nEj: *!reporte el comando sticker no carga*', [m.sender || m.key.participant || m.participant], { quoted: m });

        const ownerJid = config.owners[0] + '@s.whatsapp.net';
        const groupMetadata = await getCachedMetadata(sock, chat);
        const groupName = groupMetadata ? groupMetadata.subject : 'Chat Privado';

        const reportMsg = `🚨 *NUEVO REPORTE* 🚨\n\n` +
            `👤 *User:* ${getDisplayNumber(sender, groupMetadata?.participants)}\n` +
            `🏠 *Grupo:* ${groupName}\n\n` +
            `📝 *Reporte:* ${text}`;

        try {
            await sock.sendMessage(ownerJid, { text: reportMsg, mentions: [sender] });
            await professionalResponse(sock, chat, '✅ Tu reporte ha sido enviado al creador. ¡Gracias!', [m.sender || m.key.participant || m.participant], { quoted: m });
        } catch (e) {
            console.error('[REPORTE ERROR]:', e);
            await professionalResponse(sock, chat, '❌ No se pudo enviar el reporte en este momento.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }
    }
};
