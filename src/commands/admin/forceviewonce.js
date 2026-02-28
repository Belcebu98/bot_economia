const { updateGroupConfig, getGroupConfig } = require('../../utils/db');
const { isAdmin, getCachedMetadata, professionalResponse } = require('../../utils/group');

module.exports = {
    name: 'forceviewonce',
    aliases: ['forzarveruna', 'forceonce'],
    description: 'Convierte todos los archivos en "Ver una sola vez"',
    adminOnly: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;

        const gp = getGroupConfig(chat);
        const newValue = !gp.forceviewonce;

        await updateGroupConfig(chat, 'forceviewonce', newValue);

        await professionalResponse(sock, chat, `🎭 *FORZAR VIEWONCE:* ${newValue ? 'ACTIVADO ✅' : 'DESACTIVADO ❌'}\n\n${newValue ? '⚠️ Todas las imágenes/videos se enviarán como "ver una vez".' : 'Las imágenes se enviarán normalmente.'}`, [m.sender || m.key.participant || m.participant], {quoted: m});
    }
};
