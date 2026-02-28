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

        const gp = getGroupConfig(chat);
        const newValue = !gp.antigp;

        await updateGroupConfig(chat, 'antigp', newValue);

        const content = `🛡️ ESTADO: ${newValue ? 'ACTIVADO ✅' : 'DESACTIVADO ❌'}\n\n${newValue ? '⚠️ Los enlaces de otros grupos serán eliminados automáticamente.' : 'Ahora se permiten enlaces de otros grupos.'}`;
        const text = style.createCard('Anti-Grupos', content, 'Seguridad del Bot');

        await professionalResponse(sock, chat, text, [m.sender || m.key.participant || m.participant], {quoted: m});
    }
};
