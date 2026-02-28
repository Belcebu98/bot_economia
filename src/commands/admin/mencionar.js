const { isAdmin, getCachedMetadata, professionalResponse, getDisplayNumber } = require('../../utils/group');

module.exports = {
    name: 'mencionar',
    aliases: ['todos', 'tagall', 'notify'],
    adminOnly: true,
    description: 'Menciona a todos los miembros del grupo públicamente.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.participant || chat;

        if (!chat.endsWith('@g.us')) {
            return professionalResponse(sock, chat, '⚠️ Comando solo para grupos.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        const meta = await getCachedMetadata(sock, chat);
        if (!meta || !meta.participants) {
            return professionalResponse(sock, chat, '❌ No se pudo obtener la lista de participantes.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        const admin = isAdmin(meta.participants, sender);
        if (!admin) {
            return professionalResponse(sock, chat, '⚠️ Solo los administradores pueden usar este comando.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        // Buscar si citó un mensaje
        const quotedMsg = m.message?.extendedTextMessage?.contextInfo?.quotedMessage;
        let customText = args.join(' ');

        if (!customText && quotedMsg) {
            customText = quotedMsg.conversation ||
                quotedMsg.extendedTextMessage?.text ||
                quotedMsg.imageMessage?.caption ||
                quotedMsg.videoMessage?.caption || '';
        }

        if (!customText) customText = '¡Atención a todos!';
        let responseText = `📢 *MENSAJE DEL ADMIN:*\n${customText}\n\n👥 *MIEMBROS:*\n`;

        const allMentions = [];

        for (let part of meta.participants) {
            const jid = part.id || part.lid;
            allMentions.push(jid);
            // Renderizamos siempre el @numero gracias al parche anterior
            const display = getDisplayNumber(jid, meta.participants);
            responseText += `• ${display}\n`;
        }

        await professionalResponse(sock, chat, responseText, allMentions, { quoted: m });
    }
};
