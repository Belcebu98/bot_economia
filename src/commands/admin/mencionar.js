const { getCachedMetadata, professionalResponse, getDisplayNumber } = require('../../utils/group');
const { resolveJid, harvestIdentities } = require('../../utils/db');
const style = require('../../utils/style');

module.exports = {
    name: 'mencionar',
    aliases: ['todos', 'tagall', 'notify'],
    adminOnly: true,
    description: 'Menciona a todos los miembros del grupo.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;
        if (!chat.endsWith('@g.us')) return professionalResponse(sock, chat, '⚠️ Solo para grupos.', [sender], { quoted: m });

        await sock.sendMessage(chat, { react: { text: '📢', key: m.key } });

        const meta = await getCachedMetadata(sock, chat);
        if (!meta?.participants?.length) {
            return professionalResponse(sock, chat, '⚠️ No pude obtener los participantes del grupo.', [sender], { quoted: m });
        }

        // Cosechar identidades para mejorar resolución LID -> PN
        await harvestIdentities(meta.participants);

        let customText = args.join(' ');
        if (!customText) {
            const q = m.message?.extendedTextMessage?.contextInfo?.quotedMessage;
            customText = q?.conversation || q?.extendedTextMessage?.text || q?.imageMessage?.caption || q?.videoMessage?.caption || '📣 Atención comunidad';
        }

        const participants = meta.participants;
        const mentions = [];
        let listText = '';

        // Procesar en un solo loop para eficiencia
        participants.forEach((p, i) => {
            const id = p.id || p.jid || p.lid;
            const resolved = resolveJid(id);
            const mentionJid = resolved?.endsWith('@s.whatsapp.net') ? resolved : (id.endsWith('@s.whatsapp.net') ? id : null);

            if (mentionJid && !mentions.includes(mentionJid)) {
                mentions.push(mentionJid);
            }

            const display = getDisplayNumber(mentionJid || id, participants);
            listText += `  ${i + 1}. ${display}\n`;
        });

        const body = `*𝗠𝗘𝗡𝗦𝗔𝗝𝗘:* ${customText}\n\n` +
            `👥 *Participantes:* ${participants.length}\n` +
            `🔔 *Mocionados:* ${mentions.length}\n\n` +
            `📝 *Lista:*\n${listText}`;

        const card = style.createCard('MENCIÓN GENERAL', body, 'Bot System v7 Premium');

        await professionalResponse(sock, chat, card, mentions, { quoted: m });
    }
};
