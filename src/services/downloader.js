const axios = require('axios');

/**
 * Servicio genérico para descargas de redes sociales usando APIs gratuitas
 * Estas APIs pueden cambiar, así que abstraemos la lógica aquí.
 */

// Usamos APIs públicas populares en la comunidad de bots
const APIS = {
    siput: 'https://api.siputzx.my.id/api/d',
    delirius: 'https://deliriusapi-official.vercel.app/download',
    vany: 'https://api.vany.id/api/download',
    mirror_yt: 'https://api.lolhuman.xyz/api/ytplay'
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
 * Descarga y búsqueda de Spotify con Resiliencia Extrema
 * @param {string} query - Puede ser link o término de búsqueda
 */
async function downloadSpotify(query) {
    const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36' };

    // INTENTO 1: Delirius API
    try {
        const res = await axios.get(`${APIS.delirius}/spotify?q=${encodeURIComponent(query)}`, { headers });
        if (res.data?.status && res.data?.data?.url) {
            return {
                title: res.data.data.title,
                artist: res.data.data.artist,
                thumbnail: res.data.data.image,
                downloadUrl: res.data.data.url
            };
        }
    } catch (e) {
        console.warn(`[Downloader - Spotify] Delirius falló. Probando Siput...`);
    }

    // INTENTO 2: Siput API
    try {
        const res = await axios.get(`${APIS.siput}/spotify?url=${encodeURIComponent(query)}`, { headers, timeout: 15000 });
        const dl = res.data?.data?.download || res.data?.data?.url || res.data?.data?.dl;
        if (dl) {
            return {
                title: res.data?.data?.title || "Spotify Track",
                artist: res.data?.data?.artist || "Unknown",
                thumbnail: res.data?.data?.thumbnail || "",
                downloadUrl: dl
            };
        }
    } catch (e) {
        console.error(`[Titan-Mesh] Spotify Siput falló: ${e.message}`);
    }

    throw new Error("No se pudo extraer la canción de Spotify desde ninguna vía.");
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
            const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36' };

            try {
                // NIVEL 1: Motor Local yt-dlp (Rápido y flexible)
                await new Promise((resolve, reject) => {
                    execFile(binPath, [
                        '--no-warnings',
                        '--user-agent', headers['User-Agent'],
                        '-x', '--audio-format', 'mp3',
                        '--ffmpeg-location', ffmpegPath,
                        '-o', tmpFile,
                        video.url
                    ], (error) => {
                        if (error) return reject(new Error(`yt-dlp: ${error.message}`));
                        resolve(true);
                    });
                });
            } catch (localError) {
                console.warn(`[Titan-Mesh] Bloqueo Local: ${localError.message}`);

                let success = false;

                // NIVEL 2: API Delirius YouTube
                if (!success) {
                    try {
                        const res = await axios.get(`${APIS.delirius}/ytmp3?url=${encodeURIComponent(video.url)}`, { headers, timeout: 15000 });
                        const dl = res.data?.data?.download?.url || res.data?.data?.url;
                        if (dl) {
                            const audioRes = await axios.get(dl, { responseType: 'arraybuffer', headers, timeout: 30000 });
                            fs.writeFileSync(tmpFile, Buffer.from(audioRes.data));
                            success = true;
                        } else throw new Error("No link in response");
                    } catch (e) { console.warn(`[Titan-Mesh] Delirius falló: ${e.message}`); }
                }

                // NIVEL 3: API Siput YouTube
                if (!success) {
                    try {
                        const res = await axios.get(`${APIS.siput}/youtube?url=${encodeURIComponent(video.url)}`, { headers, timeout: 15000 });
                        const dl = res.data?.data?.dl || res.data?.data?.url;
                        if (dl) {
                            const audioRes = await axios.get(dl, { responseType: 'arraybuffer', headers, timeout: 30000 });
                            fs.writeFileSync(tmpFile, Buffer.from(audioRes.data));
                            success = true;
                        } else throw new Error("No link in response");
                    } catch (e) { console.warn(`[Titan-Mesh] Siput falló: ${e.message}`); }
                }

                // NIVEL 4: API Vany YouTube (Nuevo Refuerzo)
                if (!success) {
                    try {
                        const res = await axios.get(`${APIS.vany}/youtube?url=${encodeURIComponent(video.url)}`, { headers, timeout: 15000 });
                        const dl = res.data?.data?.url || res.data?.url;
                        if (dl) {
                            const audioRes = await axios.get(dl, { responseType: 'arraybuffer', headers, timeout: 30000 });
                            fs.writeFileSync(tmpFile, Buffer.from(audioRes.data));
                            success = true;
                        } else throw new Error("No link in response");
                    } catch (e) { console.warn(`[Titan-Mesh] Vany falló: ${e.message}`); }
                }

                // NIVEL 5: VÍA MAESTRA - Spotify Fallback Mesh
                if (!success) {
                    try {
                        console.warn(`[Titan-Mesh] YouTube bloqueado. Activando Spotify Fallback Mesh...`);
                        const spotify = await downloadSpotify(query);
                        const audioRes = await axios.get(spotify.downloadUrl, { responseType: 'arraybuffer', headers, timeout: 45000 });
                        fs.writeFileSync(tmpFile, Buffer.from(audioRes.data));
                        success = true;
                        console.log(`[Titan-Mesh] Spotify Fallback exitoso.`);
                    } catch (e) {
                        console.error(`[Titan-Mesh] Fallo Crítico Final: ${e.message}`);
                        throw new Error(`Protección Extrema: Bloqueo total detectado en este VPS. Detalle: ${e.message}`);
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
