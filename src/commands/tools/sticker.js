const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const fs = require('fs');
const path = require('path');
const { professionalResponse } = require('../../utils/group');
const { mediaQueue } = require('../../utils/queue');
const { buildSticker } = require('../../services/sticker');
const User = require('../../database/models/User');
const logger = require('../../utils/logger');

module.exports = {
    name: 'sticker',
    aliases: ['s', 'stick', 'stiker'],
    description: 'Convierte imagen/video/gif a sticker animado con marca Premium.',
    async execute(sock, m, args) {
        return mediaQueue.push(async () => {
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
                return professionalResponse(sock, m.key.remoteJid, '⚠️ *Uso Incorrecto:*\nResponde a una imagen, gif o video corto con *!s*', [m.sender], { quoted: m });
            }

            try {
                await sock.sendMessage(m.key.remoteJid, { react: { text: '⏳', key: m.key } });

                // Límite para videos (GIFs incluidos) máximo 10 segundos para no saturar FFMPEG local
                if (type === 'video' && mediaData.seconds > 10) {
                    await sock.sendMessage(m.key.remoteJid, { react: { text: '❌', key: m.key } });
                    return professionalResponse(sock, m.key.remoteJid, '❌ *Error:*\nEl video no puede superar los 10 segundos de duración.', [m.sender], { quoted: m });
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
                    return professionalResponse(sock, m.key.remoteJid, '❌ Error: No se pudo descargar la media.', [m.sender], { quoted: m });
                }

                const tmpDir = path.join(__dirname, '../../tmp');
                if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });

                const tempId = `stk_${Date.now()}`;
                const inputPath = path.join(tmpDir, `${tempId}.${type === 'image' ? 'jpg' : 'mp4'}`);
                fs.writeFileSync(inputPath, buffer);

                // 5. Configurar Autoría Personalizada (EXIF Metadata)
                // Usamos el argumento del usuario si puso texto, sino default. Ej: !s Paquete - Creador
                let packname = "Jaime Premium";
                let author = "Bot System";

                if (args.length > 0) {
                    const text = args.join(' ');
                    if (text.includes('|') || text.includes('-')) {
                        const parts = text.split(/\||\-/);
                        packname = parts[0].trim();
                        author = parts[1].trim();
                    } else {
                        packname = text;
                    }
                }

                // 6. Enviar al core del Sticker Engine (FFMPEG + WebpMux)
                const stickerBuffer = await buildSticker(inputPath, type, packname, author);

                // 7. Guardar en favoritos
                const userId = m.sender.split('@')[0];
                const result = User.addFavoriteSticker(userId, stickerBuffer, packname, author);
                
                if (result) {
                    await sock.sendMessage(m.key.remoteJid, { 
                        text: `✅ Sticker guardado en favoritos\n📦 *Paquete:* ${packname}\n👤 *Autor:* ${author}\n📍 *Posición:* ${result.position}/30` 
                    }, { quoted: m });
                } else {
                    logger.error('[Sticker] Error saving to favorites');
                }

                await sock.sendMessage(m.key.remoteJid, { react: { text: '✅', key: m.key } });

            } catch (error) {
                console.error('[Sticker Command Error]:', error);
                await sock.sendMessage(m.key.remoteJid, { react: { text: '❌', key: m.key } });
                await professionalResponse(sock, m.key.remoteJid, '❌ Lo siento, la conversión falló por un error interno.', [m.sender], { quoted: m });
            }
        });
    }
};
