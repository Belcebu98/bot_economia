const { getCachedMetadata, professionalResponse, getDisplayNumber } = require('../../utils/group');
const { resolveJid } = require('../../utils/db');

module.exports = {
    name: 'mencionar',
    aliases: ['todos', 'tagall', 'notify'],
    adminOnly: true,
    description: 'Menciona a todos los miembros del grupo.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;
        if (!chat.endsWith('@g.us')) return professionalResponse(sock, chat, '⚠️ Solo para grupos.', [sender], { quoted: m });

        const meta = await getCachedMetadata(sock, chat);
        if (!meta?.participants?.length) {
            return professionalResponse(sock, chat, '⚠️ No pude obtener los participantes del grupo.', [sender], { quoted: m });
        }

        let customText = args.join(' ');
        if (!customText) {
            const q = m.message?.extendedTextMessage?.contextInfo?.quotedMessage;
            customText = q?.conversation || q?.extendedTextMessage?.text || q?.imageMessage?.caption || q?.videoMessage?.caption || '𝗘𝗟 𝗚𝗥𝗨𝗣𝗢 𝗘𝗦𝗧𝗔 𝗠𝗨𝗥𝗜𝗘𝗡𝗗𝗢 𝗛𝗔𝗕𝗟𝗔𝗥';
        }

        // Normalizar participantes (LID/PN) para evitar menciones rotas o duplicadas
        const normalized = meta.participants
            .map((p) => {
                const participantId = p.id || p.jid || p.lid;
                if (!participantId) return null;

                const resolved = resolveJid(participantId);
                const mentionJid = resolved?.endsWith('@s.whatsapp.net')
                    ? resolved
                    : (participantId.endsWith('@s.whatsapp.net') ? participantId : null);

                return {
                    mentionJid,
                    displayJid: mentionJid || participantId
                };
            })
            .filter(Boolean);

        // Dedupe de menciones
        const mentionSet = new Set();
        const mentions = [];
        for (const u of normalized) {
            if (!u.mentionJid) continue;
            if (mentionSet.has(u.mentionJid)) continue;
            mentionSet.add(u.mentionJid);
            mentions.push(u.mentionJid);
        }

        if (!mentions.length) {
            return professionalResponse(sock, chat, '⚠️ No pude construir menciones válidas para el grupo.', [sender], { quoted: m });
        }

        let text = `*${customText}*\n\n`;
        text += `📣 *Mención general* (${mentions.length})\n`;
        text += normalized
            .map((u) => `• ${getDisplayNumber(u.displayJid, meta.participants)}`)
            .join('\n');

        await professionalResponse(sock, chat, text, mentions, { quoted: m });
    }
};
