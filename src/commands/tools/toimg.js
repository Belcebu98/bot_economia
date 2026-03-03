const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const ffmpegStatic = require('ffmpeg-static'); // Usamos el bueno

module.exports = {
    name: 'toimg',
    description: 'Convierte un sticker en imagen',
    aliases: ['img'],
    async execute(sock, m, args) {
        if (!m.message.extendedTextMessage?.contextInfo?.quotedMessage?.stickerMessage) {
            return sock.sendMessage(m.key.remoteJid, { text: '⚠️ Responde a un sticker con *!toimg*' }, { quoted: m });
        }

        const stickerMsg = m.message.extendedTextMessage.contextInfo.quotedMessage.stickerMessage;
        const stream = await downloadContentFromMessage(stickerMsg, 'sticker');

        // 1. REACCIÓN DE ESPERA (⏳)
        await sock.sendMessage(m.key.remoteJid, { react: { text: '⏳', key: m.key } });

        let buffer = Buffer.from([]);
        for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);

        const fileName = `${Date.now()}`;
        const webpPath = path.join(__dirname, `../../tmp/${fileName}.webp`);
        const pngPath = path.join(__dirname, `../../tmp/${fileName}.png`);

        if (!fs.existsSync(path.join(__dirname, '../../tmp'))) fs.mkdirSync(path.join(__dirname, '../../tmp'));
        fs.writeFileSync(webpPath, buffer);

        // COMANDO FFMPEG MEJORADO
        // "-vframes 1" -> Saca solo la primera foto si es animado
        // Usa ffmpegStatic que es más moderno
        const cmd = `"${ffmpegStatic}" -i "${webpPath}" -vframes 1 "${pngPath}"`;

        exec(cmd, async (err) => {
            // Borrar original siempre
            if (fs.existsSync(webpPath)) fs.unlinkSync(webpPath);

            if (err) {
                console.error('Error FFmpeg:', err);
                await sock.sendMessage(m.key.remoteJid, { react: { text: '❌', key: m.key } });
                return sock.sendMessage(m.key.remoteJid, { text: '❌ Error al convertir.' });
            }

            await sock.sendMessage(m.key.remoteJid, {
                image: { url: pngPath },
                caption: '🖼️ Imagen recuperada'
            }, { quoted: m });

            // 2. REACCIÓN DE ÉXITO (✅)
            await sock.sendMessage(m.key.remoteJid, { react: { text: '✅', key: m.key } });

            if (fs.existsSync(pngPath)) fs.unlinkSync(pngPath);
        });
    }
};
