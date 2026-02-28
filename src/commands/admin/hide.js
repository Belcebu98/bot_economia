const { isAdmin, getCachedMetadata, professionalResponse } = require('../../utils/group');

module.exports = {
    name: 'hide',
    aliases: ['h', 'fantasma'],
    adminOnly: true,
    description: 'Envía un mensaje notificando a todos los miembros sin mostrar sus números (Mención silenciosa).',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.participant || chat;

        if (!chat.endsWith('@g.us')) {
            return professionalResponse(sock, chat, '⚠️ Comando solo para grupos.', [m.sender || m.key.participant || m.participant], {quoted: m});
        }

        const meta = await getCachedMetadata(sock, chat);
        if (!meta || !meta.participants) {
            return professionalResponse(sock, chat, '❌ No se pudo obtener la lista de participantes.', [m.sender || m.key.participant || m.participant], {quoted: m});
        }

        const admin = isAdmin(meta.participants, sender);
        if (!admin) {
            return professionalResponse(sock, chat, '⚠️ Solo los administradores pueden usar este comando.', [m.sender || m.key.participant || m.participant], {quoted: m});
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

        if (!customText) {
            return professionalResponse(sock, chat, '⚠️ Debes escribir un mensaje o responder a uno para enviarlo ocultamente.', [m.sender || m.key.participant || m.participant], {quoted: m});
        }

        // El truco de Ghost Mentions: solo incluimos sus jids en el array de menciones internas. 
        // No los escribimos en la interfaz visual `text`.
        const allMentions = meta.participants.map(part => part.lid || part.id);

        await professionalResponse(sock, chat, `📢 *MENSAJE DEL ADMIN:*\n\n${customText}`, allMentions, {});

        // Borrar el mensaje original del admin (opcional) para más secretismo:
        try {
            await sock.sendMessage(chat, { delete: m.key });
        } catch (e) { }
    }
};
