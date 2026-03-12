const { isAdmin, getCachedMetadata, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');
const style = require('../../utils/style');

module.exports = {
    name: 'setdesc',
    aliases: ['descripciongrupo', 'descrip'],
    description: 'Cambia la descripción del grupo',
    adminOnly: true,
    botAdminRequired: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;

        const newDesc = args.join(' ');
        if (!newDesc) return professionalResponse(sock, m, '♢ Indica la nueva descripción.', [m.sender || m.key.participant || m.participant], { quoted: m });
        if (newDesc.length > 512) return professionalResponse(sock, m, '♢ La descripción no puede superar 512 caracteres.', [m.sender || m.key.participant || m.participant], { quoted: m });

        try {
            await sock.groupUpdateDescription(chat, newDesc);

            // --- 🧠 Guardar en DB ---
            const { updateGroupConfig } = require('../../utils/db');
            await updateGroupConfig(chat, { description: newDesc });

            const text = style.createCard('Descripción Actualizada', `✯ La descripción ha sido actualizada correctamente.`, 'Información del Grupo');
            await professionalResponse(sock, m, text);
        } catch (e) {
            await professionalResponse(sock, m, '♢ Error: No pude cambiar la descripción. Revisa si soy Admin.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }
    }
};
