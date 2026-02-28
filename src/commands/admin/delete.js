const { isAdmin, isOwner, botAdmin, getCachedMetadata, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');

module.exports = {
    name: 'del',
    aliases: ['delete', 'borrar'],
    description: 'Borra un mensaje (debes responder al mensaje)',
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const sender = m.sender || m.key.participant || m.participant || (m.key.fromMe ? sock.user.id : null);

        if (!isAdmin(participants, sender)) {
            return professionalResponse(sock, chat, '❌ Solo los *Administradores* u *Owners* pueden borrar mensajes ajenos.', [m.sender || m.key.participant || m.participant], {quoted: m});
        }

        const quoted = m.message.extendedTextMessage?.contextInfo;
        if (!quoted || !quoted.stanzaId) return professionalResponse(sock, chat, '⚠️ Responde al mensaje que quieres borrar.', [m.sender || m.key.participant || m.participant], {quoted: m});

        try {
            await sock.sendMessage(chat, {
                delete: {
                    remoteJid: chat,
                    fromMe: quoted.participant === sock.user.id.split(':')[0] + '@s.whatsapp.net',
                    id: quoted.stanzaId,
                    participant: quoted.participant
                }
            });
        } catch (e) {
            await professionalResponse(sock, chat, '❌ Error: No pude borrar el mensaje. Asegúrate de que soy Admin.', [m.sender || m.key.participant || m.participant], {quoted: m});
        }
    }
};
