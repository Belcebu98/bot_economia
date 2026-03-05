const { updateGroupConfig, getGroupConfig } = require('../../utils/db');
const { isAdmin, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'antilink',
    aliases: ['anti-link', 'enlaces'],
    description: 'Activa/Desactiva el bloqueo de enlaces',
    adminOnly: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;

        if (!args[0] || !['on', 'off'].includes(args[0].toLowerCase())) {
            return professionalResponse(sock, chat, '⚠️ *Uso Incorrecto:*\nDebes especificar si quieres encender o apagar esta función.\nEjemplo: *!antilink on* o *!antilink off*', [m.sender || m.key.participant], { quoted: m });
        }

        const newValue = args[0].toLowerCase() === 'on';

        await updateGroupConfig(chat, { antilink: newValue });

        const content = `🛡️ ESTADO: ${newValue ? 'ACTIVADO ✅' : 'DESACTIVADO ❌'}\n\n${newValue ? '⚠️ Los usuarios que envíen enlaces serán expulsados.' : 'Ahora se pueden enviar enlaces en el grupo.'}`;
        const text = style.createCard('Anti-Enlaces', content, 'Seguridad del Bot');

        await professionalResponse(sock, chat, text, [m.sender || m.key.participant || m.participant], { quoted: m });
    }
};
