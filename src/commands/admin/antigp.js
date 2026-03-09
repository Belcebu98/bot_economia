const { updateGroupConfig, getGroupConfig } = require('../../utils/db');
const { isAdmin, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'antigp',
    aliases: ['antigrupo', 'antigroup'],
    description: 'Bloquea enlaces a otros grupos de WhatsApp',
    adminOnly: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;

        if (!args[0] || !['on', 'off'].includes(args[0].toLowerCase())) {
            return professionalResponse(sock, chat, '⚠️ *Uso Incorrecto:*\nDebes especificar si quieres encender o apagar esta función.\nEjemplo: *!antigp on* o *!antigp off*', [m.sender || m.key.participant], { quoted: m });
        }

        const newValue = args[0].toLowerCase() === 'on';

        await updateGroupConfig(chat, { antigp: newValue });

        const statusLabel = newValue ? 'ACTIVADO ✅' : 'DESACTIVADO ❌';
        const detailMsg = newValue ? 'Los enlaces de otros grupos serán eliminados automáticamente.' : 'Ahora se permiten enlaces de otros grupos.';

        const content = `Estado: ${statusLabel}\nDetails: ${detailMsg}`;
        const text = style.createCard('Antigrupos', content);

        await professionalResponse(sock, chat, text, [m.sender || m.key.participant || m.participant], { quoted: m });
    }
};
