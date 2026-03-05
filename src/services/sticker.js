const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const ffmpegStatic = require('ffmpeg-static');
const webp = require('node-webpmux');

/**
 * Crea el buffer EXIF requerido por WhatsApp para mostrar el Autor del Sticker
 */
function createExif(packname, author) {
    const json = {
        'sticker-pack-id': 'me.jaime.system',
        'sticker-pack-name': packname,
        'sticker-pack-publisher': author,
        emojis: ['🤖', '🎉']
    };

    const str = JSON.stringify(json);
    const byteLength = Buffer.byteLength(str, 'utf-8');
    const exifData = Buffer.concat([
        Buffer.from([0x49, 0x49, 0x2A, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00]),
        Buffer.from(str, 'utf-8')
    ]);

    exifData.writeUIntLE(byteLength, 14, 4);
    return exifData;
}

/**
 * Agrega el EXIF a un archivo WebP existente manipulando sus metadatos multiplexados
 */
async function addExif(webpPath, packname, author) {
    const img = new webp.Image();
    await img.load(webpPath);

    const exifBuffer = createExif(packname, author);
    img.exif = exifBuffer;

    await img.save(webpPath);
}

/**
 * Convierte imagen o video a Sticker WebP con Autoría y máxima calidad
 */
async function buildSticker(inputPath, type, packname = "Jaime Premium", author = "Bot System") {
    return new Promise((resolve, reject) => {
        const outputPath = `${inputPath}.webp`;

        // Filtro FFmpeg optimizado: recorta bordes (crop) y escala a 512x512 exactos
        // Para videos añade control de FPS y loop
        // MÁXIMA CALIDAD: lossless=1, q:v=100, preset=6 (máximo)
        let filter = '';
        let qualityFlags = '';
        
        if (type === 'image') {
            filter = "scale=512:512:force_original_aspect_ratio=increase,crop=512:512";
            // Imágenes: máxima calidad con lossless
            qualityFlags = "-lossless 1 -q:v 100";
        } else {
            filter = "scale=512:512:force_original_aspect_ratio=increase,crop=512:512,fps=15";
            // Videos: alta calidad lossy (q:v 75-90)
            qualityFlags = "-lossless 0 -q:v 85";
        }

        const cmd = `"${ffmpegStatic}" -i "${inputPath}" -vcodec libwebp -filter:v "${filter}" ${qualityFlags} -loop 0 -preset 6 -an -fps_mode passthrough "${outputPath}"`;

        exec(cmd, async (err) => {
            if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath); // Siempre limpiar src

            if (err) {
                if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
                return reject(err);
            }

            try {
                // Inyectar la Autoría en el WebP generado
                await addExif(outputPath, packname, author);

                // Leer el archivo final para mandarlo por WA
                const stickerBuffer = fs.readFileSync(outputPath);
                fs.unlinkSync(outputPath); // Limpieza

                resolve(stickerBuffer);
            } catch (exifErr) {
                if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
                reject(exifErr);
            }
        });
    });
}

module.exports = {
    buildSticker,
    createExif,
    addExif
};
