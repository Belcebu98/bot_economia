const { isAdmin, getCachedMetadata, professionalResponse } = require('../../utils/group');
const { downloadMediaMessage } = require('@whiskeysockets/baileys');
const config = require('../../config/index');
const style = require('../../utils/style');

module.exports = {
    name: 'setgcpp',
    aliases: ['setpp', 'fotogrupo'],
    description: 'Cambia la foto del grupo',
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const sender = m.sender || m.key.participant || m.participant || (m.key.fromMe ? sock.user.id : null);

        if (!isAdmin(participants, sender)) {
            return professionalResponse(sock, chat, '❌ Solo los *Administradores* u *Owners* pueden cambiar la foto del grupo.', [m.sender || m.key.participant || m.participant], {quoted: m});
        }

        const quoted = m.message.extendedTextMessage?.contextInfo?.quotedMessage || m.message.imageMessage;
        if (!quoted) return professionalResponse(sock, chat, '⚠️ Responde a una imagen para cambiar la foto.', [m.sender || m.key.participant || m.participant], {quoted: m});

        try {
            const buffer = await downloadMediaMessage(m, 'buffer', {}, {
                logger: null,
                reuploadRequest: sock.updateMediaMessage
            });

            await sock.updateProfilePicture(chat, buffer);
            const text = style.createCard('Avatar Actualizado', `✅ La foto del grupo ha sido renovada con éxito.`, 'Estética del Grupo');
            await professionalResponse(sock, chat, text);
        } catch (e) {
            await professionalResponse(sock, chat, '❌ Error: No pude cambiar la foto. Revisa mis permisos.', [m.sender || m.key.participant || m.participant], {quoted: m});
        }
    }
};
