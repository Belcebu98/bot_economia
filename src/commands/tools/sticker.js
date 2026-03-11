const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const fs = require('fs');
const path = require('path');
const { professionalResponse } = require('../../utils/group');
const { mediaQueue } = require('../../utils/queue');
const { buildSticker } = require('../../services/sticker');
const User = require('../../database/models/User');
const { getUser } = require('../../utils/db');
const logger = require('../../utils/logger');

module.exports = {
    name: 'sticker',
    aliases: ['s', 'stick', 'stiker'],
    description: 'Convierte imagen/video/gif a sticker animado con marca Premium.',
    async execute(sock, m, args) {
        return mediaQueue.push(async () => {
            const sender = m.sender || m.key.participant || m.participant || m.key.remoteJid;
            let msg = m.message;

            // 1. Detectar si es respuesta
            if (m.message?.extendedTextMessage?.contextInfo?.quotedMessage) {
                msg = m.message.extendedTextMessage.contextInfo.quotedMessage;
            }

            // 2. Desempaquetar ViewOnce si existe
            if (msg?.viewOnceMessage || msg?.viewOnceMessageV2) {
                msg = msg.viewOnceMessage?.message || msg.viewOnceMessageV2?.message || msg;
            }

            // 3. Determinar el tipo de archivo adjunto
            let mediaData, type;
            if (msg?.imageMessage) {
                mediaData = msg.imageMessage;
                type = 'image';
            } else if (msg?.videoMessage) {
                mediaData = msg.videoMessage;
                type = 'video';
            }

            if (!mediaData) {
                return professionalResponse(sock, m, '♢ *Uso Incorrecto:*\nResponde a una imagen, gif o video corto con *!s*', [sender], { quoted: m });
            }

            try {
                await sock.sendMessage(m.key.remoteJid, { react: { text: '⏳', key: m.key } });

                // Límite para videos (GIFs incluidos) máximo 10 segundos para no saturar FFMPEG local
                if (type === 'video' && mediaData.seconds > 10) {
                    await sock.sendMessage(m.key.remoteJid, { react: { text: '❌', key: m.key } });
                    return professionalResponse(sock, m, '♢ El video no puede superar los *10 segundos* de duración.', [sender], { quoted: m });
                }

                // 4. Descargar el archivo localmente (máxima calidad)
                const stream = await downloadContentFromMessage(mediaData, type);
                let buffer = Buffer.alloc(0);

                for await (const chunk of stream) {
                    // Usar Buffer.concat que es más eficiente para streams largos
                    buffer = Buffer.concat([buffer, chunk]);
                }

                // Verificar que se descargó correctamente
                if (buffer.length === 0) {
                    await sock.sendMessage(m.key.remoteJid, { react: { text: '❌', key: m.key } });
                    return professionalResponse(sock, m, '♢ No se pudo descargar la foto o el video.', [sender], { quoted: m });
                }

                const tmpDir = path.join(__dirname, '../../tmp');
                if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });

                const tempId = `stk_${Date.now()}`;
                // Usamos .png para imágenes para preservar transparencias si existen
                const inputPath = path.join(tmpDir, `${tempId}.${type === 'image' ? 'png' : 'mp4'}`);
                fs.writeFileSync(inputPath, buffer);

                // 5. Configurar Autoría y Opciones
                let packname = "";
                let author = "";
                
                // Detectar si el usuario quiere recorte cuadrado (!s crop)
                const isSquare = args.some(a => ['crop', 'square', 'c', 'cuadrado'].includes(a.toLowerCase()));
                const cleanArgs = args.filter(a => !['crop', 'square', 'c', 'cuadrado'].includes(a.toLowerCase()));

                if (cleanArgs.length > 0) {
                    const text = cleanArgs.join(' ');
                    if (text.includes('|') || text.includes('-')) {
                        const parts = text.split(/\||\-/);
                        packname = parts[0].trim();
                        author = parts[1].trim();
                    } else {
                        packname = text;
                    }
                }

                // Sanitizar para evitar corrupción del buffer EXIF
                const sanitize = (str) => str.replace(/[\x00-\x1F\x7F]/g, '').slice(0, 50) || '?';
                packname = sanitize(packname) === '?' ? "Jaime Premium" : sanitize(packname);
                author = sanitize(author) === '?' ? "Bot System" : sanitize(author);

                // 6. Enviar al core del Sticker Engine (FFMPEG + WebpMux)
                const stickerBuffer = await buildSticker(inputPath, type, packname, author, { isSquare });

                // 6.5. Enviar el sticker
                await sock.sendMessage(m.key.remoteJid, {
                    sticker: stickerBuffer
                }, { quoted: m });

                // 7. Guardar en favoritos (crear usuario si no existe)
                const userJid = m.sender;
                let user = getUser(userJid);
                if (!user) {
                    User.add({ jid: userJid, name: 'Usuario' });
                    user = getUser(userJid);
                }

                if (user) {
                    const result = User.addFavoriteSticker(userJid, stickerBuffer, packname, author);
                    if (result) {
                        logger.info(`[Sticker] Saved to favorites: ${packname} by ${author}`);
                    }
                }

                await sock.sendMessage(m.key.remoteJid, { react: { text: '✅', key: m.key } });

            } catch (error) {
                logger.error(`[Sticker Command Error]: ${error.message || error}`);
                await sock.sendMessage(m.key.remoteJid, { react: { text: '❌', key: m.key } });
                await professionalResponse(sock, m, '❌ Lo siento, la conversión falló por un error interno.', [sender], { quoted: m });
            }
        });
    }
};
