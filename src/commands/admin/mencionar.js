const { getCachedMetadata, professionalResponse, getDisplayNumber } = require('../../utils/group');
const { resolveJid } = require('../../utils/db');
const style = require('../../utils/style');

module.exports = {
    name: 'mencionar',
    aliases: ['todos', 'tagall', 'notify'],
    adminOnly: true,
    description: 'Menciona a todos los miembros del grupo.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        if (!chat.endsWith('@g.us')) return professionalResponse(sock, chat, '⚠️ Solo para grupos.', [m.sender || m.key.participant], { quoted: m });

        const meta = await getCachedMetadata(sock, chat);
        if (!meta?.participants) return;

        let customText = args.join(' ');
        if (!customText) {
            const q = m.message?.extendedTextMessage?.contextInfo?.quotedMessage;
            customText = q?.conversation || q?.extendedTextMessage?.text || q?.imageMessage?.caption || q?.videoMessage?.caption || '𝗘𝗟 𝗚𝗥𝗨𝗣𝗢 𝗘𝗦𝗧𝗔 𝗠𝗨𝗥𝗜𝗘𝗡𝗗𝗢 𝗛𝗔𝗕𝗟𝗔𝗥';
        }

        // Convertir LIDs a JIDs para menciones correctas
        const mentions = meta.participants.map(p => {
            const participantId = p.id || p.jid || p.lid;
            // Si es LID, resolver a JID real
            const realJid = resolveJid(participantId);
            // Si se resolvió a un JID válido (@s.whatsapp.net), usarlo; si no, intentar p.id
            return realJid?.endsWith('@s.whatsapp.net') ? realJid : participantId;
        }).filter(id => id);

        let text = `*${customText}*\n\n`;
        text += `╔ Bot - Invencibles\n`;
        text += meta.participants.map(p => {
            const participantId = p.id || p.jid || p.lid;
            const realJid = resolveJid(participantId);
            const displayJid = realJid?.endsWith('@s.whatsapp.net') ? realJid : participantId;
            return `╟ ${getDisplayNumber(displayJid, meta.participants)}`;
        }).join('\n');
        text += `\n╚ Bot - Invencibles`;

        await professionalResponse(sock, chat, text, mentions, { quoted: m });
    }
};
