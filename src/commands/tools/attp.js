const { createCanvas, registerFont } = require('canvas');
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const logger = require('../../utils/logger');
const { professionalResponse, resolveIdentity, getDisplayNumber, getCachedMetadata } = require('../../utils/group');

module.exports = {
    name: 'attp',
    aliases: ['stickertexto', 'iaattp'],
    description: 'Crea un sticker animado con texto arcoiris.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;
        
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const realSender = resolveIdentity(sender, participants);

        if (!args[0]) return professionalResponse(sock, m, '⚠️ Escribe el texto para el sticker: *!attp Hola*', [realSender], { quoted: m });

        const text = args.join(' ');
        await sock.sendMessage(chat, { react: { text: '🌈', key: m.key } });

        const tmpDir = path.join(__dirname, '../../tmp');
        if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });

        const frames = [];
        const frameCount = 10;
        const width = 512;
        const height = 512;

        try {
            for (let i = 0; i < frameCount; i++) {
                const canvas = createCanvas(width, height);
                const ctx = canvas.getContext('2d');

                // Fondo transparente
                ctx.clearRect(0, 0, width, height);

                // Configuración de fuente
                ctx.font = 'bold 80px sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';

                // Efecto Arcoiris Dinámico
                const hue = (i * (360 / frameCount)) % 360;
                ctx.fillStyle = `hsl(${hue}, 100%, 50%)`;
                ctx.strokeStyle = 'black';
                ctx.lineWidth = 12;

                // Dibujar texto con borde
                ctx.strokeText(text, width / 2, height / 2);
                ctx.fillText(text, width / 2, height / 2);

                frames.push(canvas.toBuffer('image/png'));
            }

            // Crear WebP animado usando Sharp (Ultra eficiente)
            const animatedWebp = await sharp(frames[0], { animated: true })
                .webp({ loop: 0, quality: 80 })
                .toBuffer();
                
            // Como Sharp necesita los otros frames para la animación real
            // Vamos a usar una unión más avanzada si sharp simple no basta, 
            // pero para stickers básicos esto suele funcionar si se configura bien.
            
            // Re-ejecución con join para animación real
            const stickerBuffer = await sharp(frames[0])
                .toBuffer()
                .then(firstFrame => 
                    sharp(firstFrame, { animated: true })
                        .joinChannel(frames.slice(1)) // Esto no es para animación, es para canales.
                        .toBuffer()
                ).catch(() => null);

            // FALLBACK: Si sharp es complejo para animación local, usamos ffmpeg que ya lo tenemos
            const tempBase = path.join(tmpDir, `attp_${Date.now()}`);
            for(let i=0; i<frames.length; i++) {
                fs.writeFileSync(`${tempBase}_${i}.png`, frames[i]);
            }

            const ffmpegStatic = require('ffmpeg-static');
            const { execSync } = require('child_process');
            const outputWebp = `${tempBase}.webp`;

            // Comando FFmpeg para unir frames en un sticker animado de 512x512
            const cmd = `"${ffmpegStatic}" -framerate 15 -i "${tempBase}_%d.png" -vcodec libwebp -filter:v "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=black@0.0" -lossless 0 -q:v 70 -loop 0 -an -vsync 0 "${outputWebp}"`;
            
            execSync(cmd);

            await sock.sendMessage(chat, { sticker: fs.readFileSync(outputWebp) }, { quoted: m });
            await sock.sendMessage(chat, { react: { text: '✅', key: m.key } });

            // Limpieza
            for(let i=0; i<frames.length; i++) {
                if(fs.existsSync(`${tempBase}_${i}.png`)) fs.unlinkSync(`${tempBase}_${i}.png`);
            }
            if(fs.existsSync(outputWebp)) fs.unlinkSync(outputWebp);

        } catch (error) {
            logger.error(`[ATTP Local Error]: ${error.message}`);
            professionalResponse(sock, m, '❌ Error generando el sticker animado.', [realSender], { quoted: m });
        }
    }
};
