const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const ffmpegStatic = require('ffmpeg-static'); // Usamos el bueno
const logger = require('../../utils/logger');

module.exports = {
    name: 'toimg',
    description: 'Convierte un sticker en imagen',
    aliases: ['img'],
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        let webpPath = null;
        let pngPath = null;

        try {
            if (!m.message.extendedTextMessage?.contextInfo?.quotedMessage?.stickerMessage) {
                return sock.sendMessage(chat, { text: '⚠️ Responde a un sticker con *!toimg*' }, { quoted: m });
            }

            if (!ffmpegStatic) {
                logger.error('[ToImg] ffmpeg-static no disponible.');
                return sock.sendMessage(chat, { text: '❌ FFmpeg no está disponible en este servidor.' }, { quoted: m });
            }

            const stickerMsg = m.message.extendedTextMessage.contextInfo.quotedMessage.stickerMessage;
            const stream = await downloadContentFromMessage(stickerMsg, 'sticker');

            await sock.sendMessage(chat, { react: { text: '⏳', key: m.key } });

            let buffer = Buffer.from([]);
            for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);

            const fileName = `${Date.now()}`;
            const tmpDir = path.join(__dirname, '../../tmp');
            webpPath = path.join(tmpDir, `${fileName}.webp`);
            pngPath = path.join(tmpDir, `${fileName}.png`);

            if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
            fs.writeFileSync(webpPath, buffer);

            const cmd = `"${ffmpegStatic}" -i "${webpPath}" -vframes 1 "${pngPath}"`;

            await new Promise((resolve, reject) => {
                exec(cmd, (err) => {
                    if (err) return reject(err);
                    resolve(true);
                });
            });

            await sock.sendMessage(chat, {
                image: { url: pngPath },
                caption: '🖼️ Imagen recuperada'
            }, { quoted: m });

            await sock.sendMessage(chat, { react: { text: '✅', key: m.key } });
        } catch (err) {
            logger.error(`[ToImg] Error general: ${err.message || err}`);
            await sock.sendMessage(chat, { react: { text: '❌', key: m.key } }).catch(() => { });
            await sock.sendMessage(chat, { text: '❌ Error al convertir el sticker a imagen.' }, { quoted: m }).catch(() => { });
        } finally {
            if (webpPath && fs.existsSync(webpPath)) fs.unlinkSync(webpPath);
            if (pngPath && fs.existsSync(pngPath)) fs.unlinkSync(pngPath);
        }
    }
};
