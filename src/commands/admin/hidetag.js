const { getCachedMetadata, professionalResponse, getDisplayNumber } = require('../../utils/group');
const { resolveJid } = require('../../utils/db');
const style = require('../../utils/style');

module.exports = {
    name: 'hidetag',
    aliases: ['hidetall', 'tt', 'hide'],
    description: 'Menciona a todos de forma invisible (con o sin texto)',
    adminOnly: true,
    botAdminRequired: false,
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        if (!chat.endsWith('@g.us')) return;

        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        if (participants.length === 0) return;

        // 1. Obtener texto: args, o del mensaje citado, o emoji por defecto
        let userMsg = args.join(' ');
        
        if (!userMsg) {
            // Si no hay args, buscar en mensaje citado
            const quoted = m?.message?.extendedTextMessage?.contextInfo?.quotedMessage;
            if (quoted?.conversation) {
                userMsg = quoted.conversation;
            } else if (quoted?.extendedTextMessage?.text) {
                userMsg = quoted.extendedTextMessage.text;
            } else if (quoted?.imageMessage?.caption) {
                userMsg = quoted.imageMessage.caption;
            } else if (quoted?.videoMessage?.caption) {
                userMsg = quoted.videoMessage.caption;
            }
        }

        // Si aún no hay texto, usar emoji
        userMsg = userMsg || '📢';

        const mentions = [];

        // Convertir LIDs a JIDs reales
        participants.forEach(p => {
            const participantId = p.id || p.lid;
            const realJid = resolveJid(participantId);
            const finalJid = realJid?.endsWith('@s.whatsapp.net') ? realJid : participantId;
            if (finalJid) mentions.push(finalJid);
        });

        // HideTag no lista los números en el texto, solo los mete en mentions
        await professionalResponse(sock, chat, userMsg, mentions, { quoted: m });
    }
};
