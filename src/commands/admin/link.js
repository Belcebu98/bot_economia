const { isAdmin, getCachedMetadata, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');

module.exports = {
    name: 'link',
    aliases: ['enlace', 'invitacion'],
    description: 'Obtiene el enlace de invitación del grupo',
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const sender = m.sender || m.key.participant || m.participant || (m.key.fromMe ? sock.user.id : null);

        if (!isAdmin(participants, sender)) {
            return professionalResponse(sock, chat, '❌ Solo los *Administradores* u *Owners* pueden pedir el enlace.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        try {
            const code = await sock.groupInviteCode(chat);
            const response = `🔗 *Enlace de Invitación:*\nhttps://chat.whatsapp.com/${code}`;
            await professionalResponse(sock, chat, response, [m.sender || m.key.participant || m.participant], { quoted: m });
        } catch (e) {
            await professionalResponse(sock, chat, '❌ Error: No pude obtener el enlace. Revisa si soy Admin.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }
    }
};
