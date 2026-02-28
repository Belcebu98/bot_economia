const { isAdmin, getCachedMetadata, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');
const style = require('../../utils/style');

module.exports = {
    name: 'revoke',
    aliases: ['restablecer', 'resetlink'],
    description: 'Restablece el enlace de invitación del grupo',
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const sender = m.sender || m.key.participant || m.participant || (m.key.fromMe ? sock.user.id : null);

        if (!isAdmin(participants, sender)) {
            return professionalResponse(sock, chat, '❌ Solo los *Administradores* u *Owners* pueden restablecer el enlace.', [m.sender || m.key.participant || m.participant], {quoted: m});
        }

        try {
            await sock.groupRevokeInvite(chat);
            const text = style.createCard('Enlace Revocado', `✅ El enlace de invitación anterior ya no es válido. Se ha generado uno nuevo.`, 'Privacidad de Enlace');
            await professionalResponse(sock, chat, text);
        } catch (e) {
            await professionalResponse(sock, chat, '❌ Error: No pude restablecer el enlace. Revisa mis permisos.', [m.sender || m.key.participant || m.participant], {quoted: m});
        }
    }
};
