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
            return professionalResponse(sock, chat, '❌ Solo los *Administradores* u *Owners* pueden restablecer el enlace.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        try {
            await sock.groupRevokeInvite(chat);

            // --- 🧠 Sincronización con DB (Evitar Desfase) ---
            const { updateGroupConfig } = require('../../utils/db');
            const newCode = await sock.groupInviteCode(chat); // Una sola petición para actualizar cache
            await updateGroupConfig(chat, 'inviteCode', newCode);
            await updateGroupConfig(chat, 'inviteLinkFetchedAt', new Date());

            const text = style.createCard('Enlace Revocado', `✅ El enlace anterior ha sido invalidado.\n\n🔗 *Nuevo enlace guardado:* \nhttps://chat.whatsapp.com/${newCode}`, 'Privacidad de Enlace');
            await professionalResponse(sock, chat, text);
        } catch (e) {
            await professionalResponse(sock, chat, '❌ Error: No pude restablecer el enlace. Revisa mis permisos.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }
    }
};
