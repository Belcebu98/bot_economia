const fs = require('fs');
const path = require('path');
const ffmpegStatic = require('ffmpeg-static');
const { exec } = require('child_process');

const { generateImage } = require('../../services/ai');
const { professionalResponse, getCachedMetadata, resolveIdentity, getDisplayNumber } = require('../../utils/group');
const logger = require('../../utils/logger');

module.exports = {
    name: 'banana',
    aliases: ['iaimg', 'gensticker', 'crearsticker'],
    description: 'Crea un Sticker ÚNICO usando IA (Gemini 2.0)',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const realSender = resolveIdentity(sender, participants);

        if (!args[0]) {
            return professionalResponse(sock, chat, '⚠️ Describe el sticker: *!banana Gato astronauta*', [realSender], { quoted: m });
        }

        const prompt = args.join(' ');
        await sock.sendMessage(chat, { react: { text: '🍌', key: m.key } });

        let inputPath = null;
        let outputPath = null;

        try {
            // Usar el servicio unificado con modo sticker
            const buffer = await generateImage(prompt, { isSticker: true });

            // Convertir a Sticker WEBP
            const tempId = Date.now();
            const tmpDir = path.join(__dirname, '../../tmp');
            if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });

            inputPath = path.join(tmpDir, `${tempId}_banana.png`);
            outputPath = path.join(tmpDir, `${tempId}.webp`);

            fs.writeFileSync(inputPath, buffer);

            // FFmpeg para convertir a WebP (formato sticker)
            const cmd = `"${ffmpegStatic}" -i "${inputPath}" -vcodec libwebp -filter:v "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=white@0" -lossless 1 -preset 5 -an "${outputPath}"`;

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
            await sock.sendMessage(chat, { sticker: stickerBuffer }, { quoted: m });
            await sock.sendMessage(chat, { react: { text: '✅', key: m.key } });

        } catch (e) {
            logger.error(`[Banana Command Error]: ${e.message}`);
            await sock.sendMessage(chat, { react: { text: '❌', key: m.key } });
            await professionalResponse(sock, chat, `❌ *Fallo en generación:* ${e.message}`, [realSender], { quoted: m });
        } finally {
            if (inputPath && fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
            if (outputPath && fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
        }
    }
};
