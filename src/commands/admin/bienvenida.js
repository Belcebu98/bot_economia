const { updateGroupConfig, getGroupConfig } = require('../../utils/db');
const { isAdmin, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'bienvenida',
    aliases: ['welcome', 'bienvenido'],
    description: 'Activa/Desactiva el mensaje de bienvenida',
    adminOnly: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;

        if (!args[0] || !['on', 'off'].includes(args[0].toLowerCase())) {
            return professionalResponse(sock, chat, '⚠️ *Uso Incorrecto:*\nDebes especificar si quieres encender o apagar esta función.\nEjemplo: *!bienvenida on* o *!bienvenida off*', [m.sender || m.key.participant], { quoted: m });
        }

        const newValue = args[0].toLowerCase() === 'on';

        await updateGroupConfig(chat, 'bienvenida', newValue);

        const content = `👋 ESTADO: ${newValue ? 'ACTIVADA ✅' : 'DESACTIVADA ❌'}\n\n${newValue ? 'A partir de ahora saludaré a los nuevos miembros con un estilo premium.' : 'Ya no saludaré a los nuevos miembros.'}`;
        const text = style.createCard('Sistema de Bienvenida', content, 'Interacción Social');

        await professionalResponse(sock, chat, text, [m.sender || m.key.participant || m.participant], { quoted: m });
    }
};
