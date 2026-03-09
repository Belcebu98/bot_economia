const { getCachedMetadata, professionalResponse } = require('../../utils/group');
const { resolveJid } = require('../../utils/db');

module.exports = {
    name: 'hidetag',
    aliases: ['hidetall', 'ht'],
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

        // Limpiar posibles JIDs crudos en el texto para que no aparezcan como @id@s.whatsapp.net
        userMsg = userMsg
            .replace(/@(\d{7,20})(?::\d+)?@s\.whatsapp\.net/gi, '@$1')
            .replace(/(\d{7,20})(?::\d+)?@s\.whatsapp\.net/gi, '@$1')
            .replace(/@[a-z0-9._-]+(?::\d+)?@lid/gi, '@usuario')
            .replace(/[a-z0-9._-]+(?::\d+)?@lid/gi, '@usuario');

        // 1. Cosechar identidades para mejorar resolución LID -> PN
        await harvestIdentities(participants);

        const mentions = [];

        // Si el usuario menciona explícitamente, usar SOLO esas menciones
        const explicitMentioned = (m.mentioned || m.message?.extendedTextMessage?.contextInfo?.mentionedJid || [])
            .map(j => resolveJid(j))
            .filter(j => j && j.endsWith('@s.whatsapp.net'));

        if (explicitMentioned.length > 0) {
            for (const j of explicitMentioned) {
                if (!mentions.includes(j)) mentions.push(j);
            }
        } else {
            // Si no hay mención explícita, mencionar a todos
            participants.forEach(p => {
                const participantId = p.id || p.lid;
                const realJid = resolveJid(participantId);
                const finalJid = realJid?.endsWith('@s.whatsapp.net') ? realJid : (participantId.endsWith('@s.whatsapp.net') ? participantId : null);
                if (finalJid && !mentions.includes(finalJid)) mentions.push(finalJid);
            });
        }

        // HideTag no lista los números en el texto, solo los mete en mentions
        await professionalResponse(sock, chat, userMsg, mentions, { quoted: m });
    }
};
