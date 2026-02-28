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

        const gp = getGroupConfig(chat);
        const newValue = !gp.bienvenida;

        await updateGroupConfig(chat, 'bienvenida', newValue);

        const content = `👋 ESTADO: ${newValue ? 'ACTIVADA ✅' : 'DESACTIVADA ❌'}\n\n${newValue ? 'A partir de ahora saludaré a los nuevos miembros con un estilo premium.' : 'Ya no saludaré a los nuevos miembros.'}`;
        const text = style.createCard('Sistema de Bienvenida', content, 'Interacción Social');

        await professionalResponse(sock, chat, text, [m.sender || m.key.participant || m.participant], {quoted: m});
    }
};
