const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const ffmpegStatic = require('ffmpeg-static');
const axios = require('axios');
const { professionalResponse } = require('../../utils/group');

module.exports = {
  name: 'attp',
  aliases: ['stickertexto'],
  description: 'Crea sticker de texto (Blanco con borde negro)',
  async execute(sock, m, args) {
    if (!args[0]) return professionalResponse(sock, m.key.remoteJid, '⚠️ Escribe texto: *!attp Hola*', [m.sender || m.key.participant || m.participant], { quoted: m });

    let text = args.join(' ');
    // Limpiar texto para Memegen (Sustituir caracteres especiales)
    //  _ por __
    //  - por --
    //  espacio por _
    //  ? by ~q, etc
    text = text
      .replace(/_/g, '__')
      .replace(/-/g, '--')
      .replace(/ /g, '_')
      .replace(/\?/g, '~q')
      .replace(/%/g, '~p')
      .replace(/#/g, '~h')
      .replace(/\//g, '~s');

    await sock.sendMessage(m.key.remoteJid, { react: { text: '⏳', key: m.key } });

    // USANDO MEMEGEN (La API más robusta para texto meme)
    // Fondo transparente, estilo por defecto (Impact Blanco + Borde Negro)
    const url = `https://api.memegen.link/images/custom/_/${encodeURIComponent(text)}.png?background=transparent`;

    try {
      const res = await axios.get(url, {
        responseType: 'arraybuffer',
        headers: {
          'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
      });

      const tempId = Date.now();
      const inputPath = path.join(__dirname, `../../tmp/${tempId}_meme.png`);
      const outputPath = path.join(__dirname, `../../tmp/${tempId}.webp`);

      if (!fs.existsSync(path.join(__dirname, '../../tmp'))) fs.mkdirSync(path.join(__dirname, '../../tmp'));
      fs.writeFileSync(inputPath, res.data);

      const cmd = `"${ffmpegStatic}" -i "${inputPath}" -vcodec libwebp -filter:v "scale=512:512:force_original_aspect_ratio=decrease,fps=15, pad=512:512:-1:-1:color=white@0.0, split [a][b]; [a] palettegen=reserve_transparent=on:transparency_color=ffffff [p]; [b][p] paletteuse" -loop 0 -preset default -an -vsync 0 -s 512:512 "${outputPath}"`;

      await new Promise((resolve, reject) => {
        exec(cmd, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });

      await sock.sendMessage(m.key.remoteJid, { sticker: fs.readFileSync(outputPath) }, { quoted: m });
      await sock.sendMessage(m.key.remoteJid, { react: { text: '✅', key: m.key } });

      // Limpiar
      if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
      if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);

    } catch (e) {
      console.error("MemeGen Error:", e.message);
      await sock.sendMessage(m.key.remoteJid, { react: { text: '❌', key: m.key } });
      professionalResponse(sock, m.key.remoteJid, '❌ Error generando sticker.', [m.sender || m.key.participant || m.participant], { quoted: m });
    }
  }
};
