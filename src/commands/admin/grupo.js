const { isAdmin, getCachedMetadata, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');

module.exports = {
    name: 'grupo',
    aliases: ['group', 'chat'],
    description: 'Abre o cierra el chat del grupo',
    adminOnly: true,
    botAdminRequired: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const sender = m.sender || m.key.participant || m.participant || (m.key.fromMe ? sock.user.id : null);

        const action = args[0]?.toLowerCase();
        if (action !== 'abrir' && action !== 'cerrar') {
            return professionalResponse(sock, m, '♢ Usa: *!grupo abrir* o *!grupo cerrar*', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        const state = action === 'abrir' ? 'not_announcement' : 'announcement';

        try {
            await sock.groupSettingUpdate(chat, state);
            await professionalResponse(sock, m, `✯ Grupo *${action === 'abrir' ? 'Abierto' : 'Cerrado'}* con éxito.`, [m.sender || m.key.participant || m.participant], { quoted: m });
        } catch (e) {
            await professionalResponse(sock, m, '♢ Error: No pude cambiar el estado del grupo. Asegúrate de que soy Admin.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }
    }
};
