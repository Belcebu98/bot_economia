const { updateGroupConfig, getGroupConfig } = require('../../utils/db');
const { professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'onlyadmins',
    aliases: ['soloadmins', 'adminonly'],
    description: 'Restringe el uso del bot solo a administradores en este grupo',
    adminOnly: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;
        const groupConfig = getGroupConfig(chat);

        if (!args[0]) {
            return professionalResponse(sock, chat, `⚠️ *Estado actual:* El modo Solo Admins está *${groupConfig.onlyAdmins ? 'ACTIVADO ✅' : 'DESACTIVADO ❌'}*.\n\nUso: \`.onlyadmins on/off\``, [m.sender], { quoted: m });
        }

        const action = args[0].toLowerCase();

        if (action === 'on') {
            await updateGroupConfig(chat, { onlyAdmins: true });
            const text = style.createCard('Modo Solo Admins', '✅ A partir de ahora, **solo los Administradores** pueden usar los comandos del bot en este grupo.', 'Seguridad de Grupo');
            await professionalResponse(sock, chat, text, [m.sender]);
        } else if (action === 'off') {
            await updateGroupConfig(chat, { onlyAdmins: false });
            const text = style.createCard('Modo Solo Admins', '❌ Se ha desactivado el modo Solo Admins. **Todos los usuarios** pueden volver a usar el bot.', 'Seguridad de Grupo');
            await professionalResponse(sock, chat, text, [m.sender]);
        } else {
            await professionalResponse(sock, chat, '⚠️ Opción inválida. Usa `.onlyadmins on` o `.onlyadmins off`.', [m.sender], { quoted: m });
        }
    }
};
