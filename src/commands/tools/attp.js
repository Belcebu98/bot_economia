const { createCanvas, registerFont } = require('canvas');
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const logger = require('../../utils/logger');
const { professionalResponse, resolveIdentity, getDisplayNumber, getCachedMetadata } = require('../../utils/group');

/**
 * Función para envolver texto y ajustar tamaño automáticamente
 */
function drawAutoText(ctx, text, maxWidth, maxHeight) {
    let fontSize = 100;
    let lines = [];
    
    // Lógica de ajuste dinámico
    do {
        ctx.font = `bold ${fontSize}px sans-serif`;
        lines = [];
        let words = text.split(' ');
        let currentLine = words[0];

        for (let i = 1; i < words.length; i++) {
            let word = words[i];
            let width = ctx.measureText(currentLine + " " + word).width;
            if (width < maxWidth) {
                currentLine += " " + word;
            } else {
                lines.push(currentLine);
                currentLine = word;
            }
        }
        lines.push(currentLine);

        let totalHeight = lines.length * (fontSize * 1.1);
        if (totalHeight <= maxHeight && ctx.measureText(lines.sort((a,b) => ctx.measureText(b).width - ctx.measureText(a).width)[0]).width <= maxWidth) {
            break;
        }
        fontSize -= 5;
    } while (fontSize > 20);

    return { fontSize, lines };
}

module.exports = {
    name: 'attp',
    aliases: ['stickertexto', 'iaattp'],
    description: 'Crea un sticker animado con texto arcoiris auto-ajustable.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;
        
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const realSender = resolveIdentity(sender, participants);

        if (!args[0]) return professionalResponse(sock, m, '⚠️ Escribe el texto para el sticker: *!attp Hola mundo*', [realSender], { quoted: m });

        const text = args.join(' ');
        await sock.sendMessage(chat, { react: { text: '🌈', key: m.key } });

        const tmpDir = path.join(__dirname, '../../tmp');
        if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });

        const frameCount = 10;
        const width = 512;
        const height = 512;
        const tempBase = path.join(tmpDir, `attp_${Date.now()}`);

        try {
            // Pre-calcular el tamaño y líneas una sola vez para consistencia entre frames
            const dummyCanvas = createCanvas(width, height);
            const dummyCtx = dummyCanvas.getContext('2d');
            const { fontSize, lines } = drawAutoText(dummyCtx, text, 460, 460);

            for (let i = 0; i < frameCount; i++) {
                const canvas = createCanvas(width, height);
                const ctx = canvas.getContext('2d');

                ctx.clearRect(0, 0, width, height);
                ctx.font = `bold ${fontSize}px sans-serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';

                const hue = (i * (360 / frameCount)) % 360;
                ctx.fillStyle = `hsl(${hue}, 100%, 50%)`;
                ctx.strokeStyle = 'black';
                ctx.lineWidth = Math.max(4, fontSize / 8);

                // Dibujar multilínea centrada
                const lineHeight = fontSize * 1.1;
                const startY = (height / 2) - ((lines.length - 1) * lineHeight / 2);

                lines.forEach((line, index) => {
                    const y = startY + (index * lineHeight);
                    ctx.strokeText(line, width / 2, y);
                    ctx.fillText(line, width / 2, y);
                });

                fs.writeFileSync(`${tempBase}_${i}.png`, canvas.toBuffer('image/png'));
            }

            const ffmpegStatic = require('ffmpeg-static');
            const { execSync } = require('child_process');
            const outputWebp = `${tempBase}.webp`;

            const cmd = `"${ffmpegStatic}" -framerate 15 -i "${tempBase}_%d.png" -vcodec libwebp -filter:v "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=black@0.0" -lossless 0 -q:v 70 -loop 0 -an -vsync 0 "${outputWebp}"`;
            
            execSync(cmd);

            await sock.sendMessage(chat, { sticker: fs.readFileSync(outputWebp) }, { quoted: m });
            await sock.sendMessage(chat, { react: { text: '✅', key: m.key } });

            // Limpieza
            for(let i=0; i<frameCount; i++) {
                if(fs.existsSync(`${tempBase}_${i}.png`)) fs.unlinkSync(`${tempBase}_${i}.png`);
            }
            if(fs.existsSync(outputWebp)) fs.unlinkSync(outputWebp);

        } catch (error) {
            logger.error(`[ATTP Local Error]: ${error.message}`);
            professionalResponse(sock, m, '❌ Error generando el sticker animado.', [realSender], { quoted: m });
        }
    }
};
