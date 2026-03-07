const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const ffmpegStatic = require('ffmpeg-static');
const axios = require('axios');
const { generateImage } = require('../../services/ai');
const { professionalResponse, getCachedMetadata, resolveIdentity, getDisplayNumber } = require('../../utils/group');
const logger = require('../../utils/logger');

module.exports = {
  name: 'attp',
  aliases: ['stickertexto', 'iaattp'],
  description: 'Crea sticker artístico con IA a partir de texto',
  async execute(sock, m, args) {
    const chat = m.key.remoteJid;
    const sender = m.sender || m.key.participant || m.participant;

    const metadata = await getCachedMetadata(sock, chat);
    const participants = metadata?.participants || [];
    const realSender = resolveIdentity(sender, participants);

    if (!args[0]) return professionalResponse(sock, chat, '⚠️ Escribe el texto para el sticker artístico: *!attp Bitcoin Gold*', [realSender], { quoted: m });

    let text = args.join(' ');
    await sock.sendMessage(chat, { react: { text: '⏳', key: m.key } });

    const tempId = Date.now();
    const tmpDir = path.join(__dirname, '../../tmp');
    const inputPath = path.join(tmpDir, `${tempId}_ai.png`);
    const outputPath = path.join(tmpDir, `${tempId}.webp`);
    if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });

    try {
      // --- 🤖 INTENTO CON GEMINI (DISEÑO PREMIUM) ---
      const aiPrompt = `Create a high-quality, vibrant 3D sticker-style typography that says ONLY "${text}". Centered, professional graphic design, glossy finish, pop art style, clear legibility, centered on a neutral background.`;

      const buffer = await generateImage(aiPrompt, { isSticker: true });
      fs.writeFileSync(inputPath, buffer);

      // Conversión a Sticker con FFmpeg (ajustando tamaño y bordes)
      const cmd = `"${ffmpegStatic}" -i "${inputPath}" -vcodec libwebp -filter:v "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=black@0.0" -lossless 1 -loop 0 -preset default -an -vsync 0 "${outputPath}"`;

      await new Promise((resolve, reject) => {
        exec(cmd, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });

      await sock.sendMessage(chat, { sticker: fs.readFileSync(outputPath) }, { quoted: m });
      await professionalResponse(sock, chat, `✨ *Sticker artístico para:* ${getDisplayNumber(realSender, participants)}`, [realSender], { quoted: m });
      await sock.sendMessage(chat, { react: { text: '🎨', key: m.key } });

    } catch (e) {
      logger.warn(`[ATTP] Gemini falló, usando MemeGen: ${e.message}`);

      // --- 🔗 FALLBACK A MEMEGEN (TEXTO CLÁSICO) ---
      try {
        const cleanText = text.replace(/ /g, '_');
        const url = `https://api.memegen.link/images/custom/_/${encodeURIComponent(cleanText)}.png?background=transparent`;
        const res = await axios.get(url, { responseType: 'arraybuffer' });
        fs.writeFileSync(inputPath, res.data);

        const cmd = `"${ffmpegStatic}" -i "${inputPath}" -vcodec libwebp -filter:v "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=white@0.0" -loop 0 -preset default -an -vsync 0 "${outputPath}"`;

        await new Promise((resolve, reject) => {
          exec(cmd, (err) => (err ? reject(err) : resolve()));
        });

        await sock.sendMessage(chat, { sticker: fs.readFileSync(outputPath) }, { quoted: m });
        await professionalResponse(sock, chat, `✨ *Sticker (MemeGen) para:* ${getDisplayNumber(realSender, participants)}`, [realSender], { quoted: m });
        await sock.sendMessage(chat, { react: { text: '✅', key: m.key } });

      } catch (err2) {
        logger.error(`[ATTP Error]: ${err2.message}`);
        await sock.sendMessage(chat, { react: { text: '❌', key: m.key } });
        professionalResponse(sock, chat, '❌ Error crítico generando sticker.', [realSender], { quoted: m });
      }
    } finally {
      // Limpieza de archivos temporales
      if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
      if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
    }
  }
};
