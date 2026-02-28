const axios = require('axios');
const fs = require('fs');
const path = require('path');
const ffmpegStatic = require('ffmpeg-static');
const { exec } = require('child_process');

const { professionalResponse } = require('../../utils/group');
const config = require("../../config/index");

// API KEY DESDE CONFIG
const API_KEY = config.apiKeys.banana;

module.exports = {
    name: 'banana',
    aliases: ['iaimg', 'gensticker', 'crearsticker'],
    description: 'Crea un Sticker ÚNICO usando Google Banana AI',
    async execute(sock, m, args) {
        if (!args[0]) return professionalResponse(sock, m.key.remoteJid, '⚠️ Describe el sticker: *!banana Gato astronauta*', [m.sender || m.key.participant || m.participant], {quoted: m});

        const prompt = args.join(' ');
        await sock.sendMessage(m.key.remoteJid, { react: { text: '🍌', key: m.key } });

        try {
            // LLAMADA A NANO BANANA PRO (API REST)
            // Nota: La URL y formato JSON dependen de la documentación exacta de 2026.
            // Asumimos formato estándar de Google GenAI para Imagen.
            const url = `https://generativelanguage.googleapis.com/v1beta/models/nano-banana-pro:generateContent?key=${API_KEY}`;

            // Banana Pro suele requerir un prompt específico de imagen
            const payload = {
                contents: [{
                    parts: [{ text: `Generate a high quality die-cut sticker of: ${prompt}. White background.` }]
                }]
            };

            const { safePost } = require('../../utils/http');
            const res = await safePost(url, payload);

            // La respuesta suele traer la imagen en Base64 dentro de 'inlineData' o similar
            // Si es texto, es que falló.
            // Buscamos la imagen...
            const candidate = res.data.candidates?.[0]?.content?.parts?.[0];

            if (!candidate || !candidate.inlineData) {
                console.log("Banana Response:", JSON.stringify(res.data));
                throw new Error("No se generó imagen (Banana devolvió texto o error)");
            }

            const base64Image = candidate.inlineData.data;
            const buffer = Buffer.from(base64Image, 'base64');

            // Guardar y Convertir a Sticker WEBP
            const tempId = Date.now();
            const inputPath = path.join(__dirname, `../../tmp/${tempId}_banana.png`);
            const outputPath = path.join(__dirname, `../../tmp/${tempId}.webp`);

            if (!fs.existsSync(path.join(__dirname, '../../tmp'))) fs.mkdirSync(path.join(__dirname, '../../tmp'));
            fs.writeFileSync(inputPath, buffer);

            // FFMPEG (Quitar fondo blanco si Banana no lo hizo transparente y convertir)
            // Usamos un filtro "fuzz" para quitar el blanco (o el color de fondo)
            const cmd = `"${ffmpegStatic}" -i "${inputPath}" -vcodec libwebp -filter:v "scale=512:512:force_original_aspect_ratio=decrease,fps=15, pad=512:512:-1:-1:color=white@0.0, split [a][b]; [a] palettegen=reserve_transparent=on:transparency_color=ffffff [p]; [b][p] paletteuse" -loop 0 -preset default -an -vsync 0 -s 512:512 "${outputPath}"`;

            await new Promise((resolve, reject) => {
                exec(cmd, (err) => {
                    if (err) reject(err);
                    else resolve();
                });
            });

            await sock.sendMessage(m.key.remoteJid, { sticker: fs.readFileSync(outputPath) }, { quoted: m });
            await sock.sendMessage(m.key.remoteJid, { react: { text: '✅', key: m.key } });

            if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
            if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);

        } catch (e) {
            console.error("Banana Error:", e.response ? e.response.data : e.message);
            await sock.sendMessage(m.key.remoteJid, { react: { text: '❌', key: m.key } });
            professionalResponse(sock, m.key.remoteJid, '❌ Banana Pro falló (quizás cuota o modelo incorrecto).', [m.sender || m.key.participant || m.participant], {quoted: m});
        }
    }
};
