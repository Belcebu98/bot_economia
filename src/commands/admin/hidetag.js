const { getCachedMetadata, professionalResponse, getDisplayNumber } = require('../../utils/group');
const { resolveJid } = require('../../utils/db');
const style = require('../../utils/style');

module.exports = {
    name: 'hidetag',
    aliases: ['hidetall', 'tt'],
    description: 'Menciona a todos de forma invisible',
    adminOnly: true,
    botAdminRequired: false,
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        if (!chat.endsWith('@g.us')) return;

        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        if (participants.length === 0) return;

        const userMsg = args.join(' ') || '';
        const mentions = [];

        // Convertir LIDs a JIDs reales
        participants.forEach(p => {
            const participantId = p.id || p.lid;
            const realJid = resolveJid(participantId);
            const finalJid = realJid?.endsWith('@s.whatsapp.net') ? realJid : participantId;
            if (finalJid) mentions.push(finalJid);
        });

        // HideTag no lista los números en el texto, solo los mete en mentions
        await professionalResponse(sock, chat, userMsg || '📢', mentions, { quoted: m });
    }
};
