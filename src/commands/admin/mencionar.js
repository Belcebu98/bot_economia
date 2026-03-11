const { getCachedMetadata, professionalResponse, getDisplayNumber, getCleanNumber } = require('../../utils/group');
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

        // Procesar TODOS los participantes para menciones
        participants.forEach((p, i) => {
            // Intentar obtener el ID correcto
            const id = p.id || p.jid || p.lid;
            if (!id) return;

            // Intentar resolver a JID completo
            const resolved = resolveJid(id);
            let mentionJid = null;
            let phoneNumber = '';

            if (resolved) {
                mentionJid = resolved;
                phoneNumber = getCleanNumber(resolved);
            } else if (id.endsWith('@s.whatsapp.net')) {
                mentionJid = id;
                phoneNumber = getCleanNumber(id);
            } else if (id.endsWith('@lid')) {
                // Para LID, usar el número del LID
                const lidNum = id.split('@')[0];
                // Quitar el prefijo 100 si existe
                phoneNumber = lidNum.startsWith('100') ? lidNum.substring(3) : lidNum;
                mentionJid = `${phoneNumber}@s.whatsapp.net`;
            }

            // Añadir a menciones si es válido
            if (mentionJid && !mentions.includes(mentionJid)) {
                mentions.push(mentionJid);
            }

            // Mostrar número de teléfono
            const display = phoneNumber ? `@${phoneNumber}` : getDisplayNumber(mentionJid || id, participants);
            listText += `  ${i + 1}. ${display}\n`;
        });

        const body = `*MENSAJE:* ${customText}\n\n` +
            `✯ Participantes: ${participants.length}\n` +
            `✯ Mocionados: ${mentions.length}\n\n` +
            `✯ Lista:\n${listText}`;

        const card = style.createCard('MENCIÓN GENERAL', body);

        await professionalResponse(sock, chat, card, mentions, { quoted: m });
    }
};
