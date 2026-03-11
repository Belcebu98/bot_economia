const { getCachedMetadata, professionalResponse, getDisplayNumber, getCleanNumber } = require('../../utils/group');
const { resolveJid, harvestIdentities, getUser } = require('../../utils/db');
const style = require('../../utils/style');

module.exports = {
    name: 'mencionar',
    aliases: ['todos', 'tagall', 'notify'],
    adminOnly: true,
    description: 'Menciona a todos los miembros del grupo.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;
        if (!chat.endsWith('@g.us')) return professionalResponse(sock, m, '⚠️ Solo para grupos.', [sender], { quoted: m });

        await sock.sendMessage(chat, { react: { text: '📢', key: m.key } });

        const meta = await getCachedMetadata(sock, chat);
        if (!meta?.participants?.length) {
            return professionalResponse(sock, m, '⚠️ No pude obtener los participantes del grupo.', [sender], { quoted: m });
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

        const { resolveIdentity } = require('../../utils/group');

        // Procesar TODOS los participantes para menciones
        for (let i = 0; i < participants.length; i++) {
            const p = participants[i];
            const id = p.id || p.jid || p.lid;
            if (!id) continue;

            // Intentar resolver a JID completo de forma robusta
            const resolved = resolveIdentity(id, participants);
            
            if (resolved && !mentions.includes(resolved)) {
                mentions.push(resolved);
            }

            // Mostrar display (ej: @346...)
            const display = getDisplayNumber(resolved || id, participants);
            listText += `  ${i + 1}. ${display}\n`;
        }

        const body = `*MENSAJE:* ${customText}\n\n` +
            `✯ Participantes: ${participants.length}\n\n` +
            `✯ Lista:\n${listText}`;

        const card = style.createCard('MENCIÓN GENERAL', body);

        // Usar la 'manera vieja' de pasar los participantes directamente
        await m.reply(card, { mentions: participants });
    }
};
