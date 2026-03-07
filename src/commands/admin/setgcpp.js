const { isAdmin, getCachedMetadata, professionalResponse } = require('../../utils/group');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const config = require('../../config/index');
const style = require('../../utils/style');

module.exports = {
    name: 'setgcpp',
    aliases: ['setpp', 'fotogrupo'],
    description: 'Cambia la foto del grupo',
    adminOnly: true,
    botAdminRequired: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const sender = m.sender || m.key.participant || m.participant || (m.key.fromMe ? sock.user.id : null);

        const quotedMsg = m.message?.extendedTextMessage?.contextInfo?.quotedMessage || null;
        const imageMessage = quotedMsg?.imageMessage || m.message?.imageMessage || null;
        if (!imageMessage) return professionalResponse(sock, chat, '⚠️ Responde a una imagen para cambiar la foto.', [m.sender || m.key.participant || m.participant], { quoted: m });
        if (imageMessage.fileLength && Number(imageMessage.fileLength) > 10 * 1024 * 1024) {
            return professionalResponse(sock, chat, '⚠️ La imagen es demasiado grande. Máximo 10MB.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        try {
            const stream = await downloadContentFromMessage(imageMessage, 'image');
            let buffer = Buffer.from([]);
            for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);

            await sock.updateProfilePicture(chat, buffer);
            const text = style.createCard('Avatar Actualizado', `✅ La foto del grupo ha sido renovada con éxito.`, 'Estética del Grupo');
            await professionalResponse(sock, chat, text);
        } catch (e) {
            await professionalResponse(sock, chat, '❌ Error: No pude cambiar la foto. Revisa mis permisos.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }
    }
};
