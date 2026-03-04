const { getCleanNumber, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');

module.exports = {
    name: 'sugerencia',
    aliases: ['sugerir', 'idea'],
    description: 'Envía una sugerencia al creador',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.key.participant || m.participant || m.key.remoteJid;
        const text = args.join(' ');

        if (!text) return professionalResponse(sock, chat, '⚠️ Por favor, escribe tu sugerencia.\nEj: *!sugerencia añadir comando de juegos*', [m.sender || m.key.participant || m.participant], { quoted: m });

        const ownerJid = config.owners[0] + '@s.whatsapp.net';
        const groupMetadata = await getCachedMetadata(sock, chat);
        const groupName = groupMetadata ? groupMetadata.subject : 'Chat Privado';

        const suggestMsg = `💡 *NUEVA SUGERENCIA* 💡\n\n` +
            `👤 *User:* ${getDisplayNumber(sender, groupMetadata?.participants)}\n` +
            `🏠 *Grupo:* ${groupName}\n\n` +
            `📝 *Sugerencia:* ${text}`;

        try {
            await sock.sendMessage(ownerJid, { text: suggestMsg, mentions: [sender] });
            await professionalResponse(sock, chat, '✅ ¡Gracias! Tu sugerencia ha sido enviada al creador.', [m.sender || m.key.participant || m.participant], { quoted: m });
        } catch (e) {
            console.error('[SUGERENCIA ERROR]:', e);
            await professionalResponse(sock, chat, '❌ No se pudo enviar la sugerencia.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }
    }
};
