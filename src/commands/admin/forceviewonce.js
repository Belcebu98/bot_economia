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

        if (!args[0] || !['on', 'off'].includes(args[0].toLowerCase())) {
            return professionalResponse(sock, m, '♢ *Uso Incorrecto:*\nDebes especificar si quieres encender o apagar esta función.\nEjemplo: *!forceviewonce on* o *!forceviewonce off*', [m.sender || m.key.participant], { quoted: m });
        }

        const newValue = args[0].toLowerCase() === 'on';

        await updateGroupConfig(chat, { forceviewonce: newValue });

        await professionalResponse(sock, m, `✯ *FORZAR VIEWONCE:* *${newValue ? '✔ Activado' : '✖ Desactivado'}*\n\n${newValue ? '✯ Todas las imágenes/videos se enviarán como "ver una vez".' : '✯ Las imágenes se enviarán normalmente.'}`, [m.sender || m.key.participant || m.participant], { quoted: m });
    }
};
