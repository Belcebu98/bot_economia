const { isAdmin, getCachedMetadata, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');
const style = require('../../utils/style');

module.exports = {
    name: 'setname',
    aliases: ['nombregrupo'],
    description: 'Cambia el nombre del grupo',
    adminOnly: true,
    botAdminRequired: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;

        const newName = args.join(' ');
        if (!newName) return professionalResponse(sock, chat, '⚠️ Indica el nuevo nombre para el grupo.', [m.sender || m.key.participant || m.participant], { quoted: m });
        if (newName.length > 100) return professionalResponse(sock, chat, '⚠️ El nombre no puede superar 100 caracteres.', [m.sender || m.key.participant || m.participant], { quoted: m });

        try {
            await sock.groupUpdateSubject(chat, newName);

            // --- 🧠 Guardar en DB ---
            const { updateGroupConfig } = require('../../utils/db');
            await updateGroupConfig(chat, { name: newName });

            const text = style.createCard('Nombre Actualizado', `✅ El grupo ahora se llama:\n*${newName}*`, 'Identidad del Grupo');
            await professionalResponse(sock, chat, text);
        } catch (e) {
            await professionalResponse(sock, chat, '❌ Error: No pude cambiar el nombre. Revisa si soy Admin.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }
    }
};
