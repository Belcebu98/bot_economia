const { updateGroupConfig, getGroupConfig } = require('../../utils/db');
const { isAdmin, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'antiviewonce',
    aliases: ['antiveruna', 'antireveal'],
    description: 'Revela automáticamente los mensajes de "una sola vez"',
    adminOnly: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;

        const gp = getGroupConfig(chat);
        const newValue = !gp.antiviewonce;

        await updateGroupConfig(chat, 'antiviewonce', newValue);

        const content = `👁️ ESTADO: ${newValue ? 'ACTIVADO ✅' : 'DESACTIVADO ❌'}\n\n${newValue ? '⚠️ Los mensajes efímeros serán revelados automáticamente.' : 'Los mensajes de una sola vez ya no se revelarán.'}`;
        const text = style.createCard('Anti-ViewOnce', content, 'Privacidad Transparente');

        await professionalResponse(sock, chat, text, [m.sender || m.key.participant || m.participant], {quoted: m});
    }
};
