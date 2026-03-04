const axios = require('axios');

/**
 * Servicio genérico para descargas de redes sociales usando APIs gratuitas
 * Estas APIs pueden cambiar, así que abstraemos la lógica aquí.
 */

// Usamos APIs públicas populares en la comunidad de bots
const APIS = {
    siput: 'https://api.siputzx.my.id/api/d',
    delirius: 'https://deliriusapi-official.vercel.app/download',
    mirror_yt: 'https://api.lolhuman.xyz/api/ytplay' // Ejemplo de mirror alternativo (requiere key o es limitado)
};

/**
 * Descarga de TikTok sin Marca de Agua
 * @param {string} url - El enlace del Tiktok
 * @returns {object} { title, videoUrl, author }
 */
async function downloadTikTok(url) {
    try {
        const apiUrl = `https://www.tikwm.com/api/?url=${encodeURIComponent(url)}`;
        const res = await axios.get(apiUrl);
        const data = res.data;

        if (data.code !== 0 || !data.data) {
            throw new Error("El video es privado, ha sido eliminado o el enlace no es válido.");
        }

        return {
            title: data.data.title || "Video de TikTok",
            videoUrl: data.data.play, // MP4 sin marca de agua
            author: data.data.author?.nickname || "Usuario",
            audioUrl: data.data.music
        };
    } catch (error) {
        console.error("[Downloader - TikTok]:", error.message);
        throw new Error("No se pudo extraer el TikTok. Verifica que el enlace sea público.");
    }
}

/**
 * Descarga y búsqueda de Spotify
 * @param {string} url - Puede ser link o término de búsqueda
 */
async function downloadSpotify(query) {
    try {
        // Delirius API soporta tanto Links de spotify como Búsquedas por nombre de canción
        const res = await axios.get(`${APIS.delirius}/spotify?q=${encodeURIComponent(query)}`);
        const data = res.data;

        if (!data.status || !data.data) throw new Error("No se encontró la canción en Spotify.");

        return {
            title: data.data.title,
            artist: data.data.artist,
            thumbnail: data.data.image,
            downloadUrl: data.data.url, // Enlace al mp3
        };
    } catch (error) {
        console.error("[Downloader - Spotify]:", error.message);
        throw new Error("Error conectando con los servidores de Spotify.");
    }
}

/**
 * Búsqueda y Descarga Mp3 de YouTube (Motores de Extracción de Alta Potencia)
 * Aprovechamos yt-search para buscar los metadatos y yt-dlp como motor central local para no depender de REST APIs saturadas.
 */
async function playYouTube(query, downloadAudio = true) {
    try {
        const ytSearch = require('yt-search');
        const { execFile } = require('child_process');
        const path = require('path');
        const fs = require('fs');

        // 1. Encontrar el Audio
        const searchRes = await ytSearch(query);
        const video = searchRes.videos?.[0];
        if (!video) throw new Error("Canción no encontrada en YouTube.");

        let tmpFile = null;

        if (downloadAudio) {
            // 2. Resolver binario (yt-dlp.exe en Windows, yt-dlp en Linux)
            const isWin = process.platform === 'win32';
            const binName = isWin ? 'yt-dlp.exe' : 'yt-dlp';

            // Buscar en root (../) o en el PATH del sistema
            let binPath = path.resolve(__dirname, '../../', binName);

            if (!fs.existsSync(binPath)) {
                // Fallback: tratar de usar el del sistema si no está en root
                binPath = binName;
            }

            tmpFile = path.resolve(__dirname, '../../tmp', `audio_${Date.now()}.mp3`);
            // Asegurar que carpeta tmp existe
            const tmpDir = path.dirname(tmpFile);
            if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });

            const ffmpegPath = require('ffmpeg-static');

            try {
                // NIVEL 1: Motor Local yt-dlp (Rápido y flexible)
                await new Promise((resolve, reject) => {
                    execFile(binPath, [
                        '--no-warnings',
                        '--user-agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
                        '-x',
                        '--audio-format', 'mp3',
                        '--ffmpeg-location', ffmpegPath,
                        '-o', tmpFile,
                        video.url
                    ], (error) => {
                        if (error) return reject(error);
                        resolve(true);
                    });
                });
            } catch (localError) {
                console.warn(`[Downloader - YT] Motor local bloqueado. Probando Vía de Emergencia 1 (YouTube API)...`);

                // NIVEL 2: API Externa de YouTube (Resiste bloqueos de IP del VPS)
                try {
                    const fallbackRes = await axios.get(`${APIS.delirius}/ytmp3?url=${encodeURIComponent(video.url)}`);
                    const downloadUrl = fallbackRes.data?.data?.download?.url || fallbackRes.data?.data?.url;

                    if (!downloadUrl) throw new Error("API YouTube falló");

                    const audioRes = await axios.get(downloadUrl, { responseType: 'arraybuffer' });
                    fs.writeFileSync(tmpFile, Buffer.from(audioRes.data));
                } catch (fallbackError) {
                    console.warn(`[Downloader - YT] YouTube 100% bloqueado. Activando VÍA MAESTRA: Spotify Fallback...`);

                    // NIVEL 3: Spotify Fallback (Si YouTube muere, bajamos de Spotify)
                    try {
                        const spotify = await downloadSpotify(query);
                        const audioRes = await axios.get(spotify.downloadUrl, { responseType: 'arraybuffer' });
                        fs.writeFileSync(tmpFile, Buffer.from(audioRes.data));
                        console.log(`[Downloader - YT] Spotify Fallback exitoso.`);
                    } catch (spotErr) {
                        throw new Error("Protección Extrema detectada: YouTube y Spotify bloqueados en este VPS.");
                    }
                }
            }

            if (!fs.existsSync(tmpFile)) throw new Error("Ocurrió un error escribiendo el archivo temporal MP3.");
        }

        return {
            title: video.title,
            channel: video.author.name,
            thumbnail: video.thumbnail,
            views: video.views,
            duration: video.timestamp,
            url: video.url,
            published: video.ago,
            tmpFilePath: tmpFile, // Ruta local real absoluta (nulo si downloadAudio es false)
        };

    } catch (error) {
        console.error(`[Downloader - YT Play] Error:`, error.message);
        throw new Error(`Fallo al descargar YouTube. Detalle: ${error.message}`);
    }
}

module.exports = {
    downloadTikTok,
    downloadSpotify,
    playYouTube
};
