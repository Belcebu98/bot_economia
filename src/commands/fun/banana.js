const axios = require('axios');
const fs = require('fs');
const path = require('path');
const ffmpegStatic = require('ffmpeg-static');
const { exec } = require('child_process');

const { professionalResponse } = require('../../utils/group');
const config = require("../../config/index");
const logger = require('../../utils/logger');

// API KEY DESDE CONFIG
const API_KEY = config.apiKeys.banana;

module.exports = {
    name: 'banana',
    aliases: ['iaimg', 'gensticker', 'crearsticker'],
    description: 'Crea un Sticker ÚNICO usando Google Gemini AI',
    async execute(sock, m, args) {
        if (!args[0]) return professionalResponse(sock, m.key.remoteJid, '⚠️ Describe el sticker: *!banana Gato astronauta*', [m.sender || m.key.participant || m.participant], {quoted: m});

        const prompt = args.join(' ');
        await sock.sendMessage(m.key.remoteJid, { react: { text: '🍌', key: m.key } });

        try {
            // Usar Google Gemini API (actualizado 2026)
            const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${API_KEY}`;

            // Prompt mejorado para generar stickers
            const payload = {
                contents: [{
                    parts: [{ 
                        text: `Create a cute die-cut sticker design of: ${prompt}. The sticker should be colorful, expressive, and suitable for WhatsApp. Use a transparent or white background. Make it high quality and detailed.` 
                    }]
                }],
                generationConfig: {
                    temperature: 0.8,
                    topK: 40,
                    topP: 0.95,
                    maxOutputTokens: 1024
                }
            };

            const res = await axios.post(url, payload, {
                headers: { 'Content-Type': 'application/json' },
                timeout: 30000
            });

            // Extraer la imagen de la respuesta
            const candidate = res.data?.candidates?.[0]?.content?.parts?.[0];

            if (!candidate?.inlineData?.data) {
                logger.error('[Banana] API response:', JSON.stringify(res.data).substring(0, 500));
                throw new Error("No se generó imagen válida desde Gemini");
            }

            const base64Image = candidate.inlineData.data;
            const buffer = Buffer.from(base64Image, 'base64');

            // Convertir a Sticker WEBP
            const tempId = Date.now();
            const tmpDir = path.join(__dirname, '../../tmp');
            if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });

            const inputPath = path.join(tmpDir, `${tempId}_banana.png`);
            const outputPath = path.join(tmpDir, `${tempId}.webp`);

            fs.writeFileSync(inputPath, buffer);

            // FFmpeg simplificado: convertir a WebP sin recortar
            const cmd = `"${ffmpegStatic}" -i "${inputPath}" -vcodec libwebp -filter:v "scale=512:-1" -lossless 0 -q:v 85 -preset 5 -an "${outputPath}"`;

            await new Promise((resolve, reject) => {
                exec(cmd, (err) => {
                    if (err) {
                        logger.error('[Banana FFmpeg Error]:', err.message);
                        reject(err);
                    } else {
                        resolve();
                    }
                });
            });

            const stickerBuffer = fs.readFileSync(outputPath);
            await sock.sendMessage(m.key.remoteJid, { sticker: stickerBuffer }, { quoted: m });
            await sock.sendMessage(m.key.remoteJid, { react: { text: '✅', key: m.key } });

            if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
            if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);

        } catch (e) {
            logger.error('[Banana Command Error]:', e.message);
            await sock.sendMessage(m.key.remoteJid, { react: { text: '❌', key: m.key } });
            await professionalResponse(sock, m.key.remoteJid, `❌ *Fallo en generación de imagen*\n_${e.message}_`, [m.sender || m.key.participant || m.participant], {quoted: m});
        }
    }
};
