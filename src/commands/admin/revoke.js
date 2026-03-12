const { isAdmin, getCachedMetadata, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');
const style = require('../../utils/style');

module.exports = {
    name: 'revoke',
    aliases: ['restablecer', 'resetlink'],
    description: 'Restablece el enlace de invitación del grupo',
    adminOnly: true,
    botAdminRequired: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const sender = m.sender || m.key.participant || m.participant || (m.key.fromMe ? sock.user.id : null);

        try {
            await sock.groupRevokeInvite(chat);

            // --- 🧠 Sincronización con DB (Evitar Desfase) ---
            const { updateGroupConfig } = require('../../utils/db');
            const newCode = await sock.groupInviteCode(chat); // Una sola petición para actualizar cache
            await updateGroupConfig(chat, { inviteCode: newCode });
            await updateGroupConfig(chat, { inviteLinkFetchedAt: new Date().toISOString() });

            const text = style.createCard('Enlace Revocado', `✯ El enlace anterior ha sido invalidado.\n\n✯ *Nuevo enlace guardado:* \nhttps://chat.whatsapp.com/${newCode}?mode=gi_t`, 'Privacidad de Enlace');
            await professionalResponse(sock, m, text);
        } catch (e) {
            await professionalResponse(sock, m, '♢ Error: No pude restablecer el enlace. Revisa mis permisos.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }
    }
};
