const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const ffmpegStatic = require('ffmpeg-static');
const { professionalResponse } = require('../utils/group');
const { mediaQueue } = require('../utils/queue');

module.exports = {
    name: 'sticker',
    aliases: ['s', 'stick'],
    description: 'Convierte imagen/video/gif a sticker',
    async execute(sock, m, args) {
        return mediaQueue.push(async () => {
            let msg = m.message;

            // 1. Detectar si es respuesta
            if (m.message.extendedTextMessage?.contextInfo?.quotedMessage) {
                msg = m.message.extendedTextMessage.contextInfo.quotedMessage;
            }

            // 2. Desempaquetar ViewOnce si existe
            if (msg.viewOnceMessage || msg.viewOnceMessageV2) {
                msg = msg.viewOnceMessage?.message || msg.viewOnceMessageV2?.message || msg;
            }

            // 3. Determinar qué estamos descargando
            let mediaData, type;
            if (msg.imageMessage) {
                mediaData = msg.imageMessage;
                type = 'image';
            } else if (msg.videoMessage) {
                mediaData = msg.videoMessage;
                type = 'video';
            }

            if (!mediaData) {
                return professionalResponse(sock, m.key.remoteJid, '⚠️ Responde a una imagen o video con *!s*', [m.sender || m.key.participant || m.participant], {quoted: m});
            }

            try {
                await sock.sendMessage(m.key.remoteJid, { react: { text: '⏳', key: m.key } });

                // Límite para videos (GIFs incluidos)
                if (type === 'video' && mediaData.seconds > 10) {
                    await sock.sendMessage(m.key.remoteJid, { react: { text: '❌', key: m.key } });
                    return professionalResponse(sock, m.key.remoteJid, '❌ El video no puede durar más de 10 segundos.', [m.sender || m.key.participant || m.participant], {quoted: m});
                }

                const stream = await downloadContentFromMessage(mediaData, type);
                let buffer = Buffer.from([]);
                for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);

                const tempId = `${Date.now()}_${Math.floor(Math.random() * 1000)}`;
                const inputPath = path.join(__dirname, `../../tmp/${tempId}.${type === 'image' ? 'jpg' : 'mp4'}`);
                const outputPath = path.join(__dirname, `../../tmp/${tempId}.webp`);

                if (!fs.existsSync(path.join(__dirname, '../../tmp'))) fs.mkdirSync(path.join(__dirname, '../../tmp'));
                fs.writeFileSync(inputPath, buffer);

                // Filtro FFmpeg optimizado: escala original manteniendo aspecto y FPS
                const filter = "scale='min(512,iw)':'min(512,ih)':force_original_aspect_ratio=decrease,fps=15";
                const cmd = `"${ffmpegStatic}" -i "${inputPath}" -vcodec libwebp -filter:v "${filter}" -lossless 1 -loop 0 -preset default -an -vsync 0 "${outputPath}"`;

                exec(cmd, async (err) => {
                    if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath);

                    if (err) {
                        console.error('FFmpeg Error:', err);
                        await sock.sendMessage(m.key.remoteJid, { react: { text: '❌', key: m.key } });
                        return professionalResponse(sock, m.key.remoteJid, '❌ Error al convertir el sticker.');
                    }

                    await sock.sendMessage(m.key.remoteJid, { sticker: fs.readFileSync(outputPath) }, { quoted: m });
                    await sock.sendMessage(m.key.remoteJid, { react: { text: '✅', key: m.key } });

                    if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
                });

            } catch (e) {
                console.error('Sticker Error:', e);
                await sock.sendMessage(m.key.remoteJid, { react: { text: '❌', key: m.key } });
                professionalResponse(sock, m.key.remoteJid, '❌ No se pudo descargar el medio. Puede que sea demasiado antiguo o incompatible.', [m.sender || m.key.participant || m.participant], {quoted: m});
            }
        }
        );
    }
};
