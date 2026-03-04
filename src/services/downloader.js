const axios = require('axios');

/**
 * Servicio genérico para descargas de redes sociales usando APIs gratuitas (Actualizado 2024-2025)
 */

const APIS = {
    lolhuman: 'https://api.lolhuman.xyz/api/ytplay?apikey=free',
    botcahx: 'https://api.botcahx.eu.org/api/download/ytmp3',
    yanzbotz: 'https://api.yanzbotz.my.id/api/downloader/youtube',
    betabotz: 'https://api.betabotz.org/api/download/ytmp3',
};

/**
 * Descarga de TikTok sin Marca de Agua
 */
async function downloadTikTok(url) {
    try {
        const apiUrl = `https://www.tikwm.com/api/?url=${encodeURIComponent(url)}`;
        const res = await axios.get(apiUrl);
        const data = res.data;

        if (data.code !== 0 || !data.data) {
            throw new Error("El video es privado o el enlace no es válido.");
        }

        return {
            title: data.data.title || "Video de TikTok",
            videoUrl: data.data.play,
            author: data.data.author?.nickname || "Usuario",
            audioUrl: data.data.music
        };
    } catch (error) {
        console.error("[Downloader - TikTok]:", error.message);
        throw new Error("No se pudo extraer el TikTok.");
    }
}

/**
 * Descarga y búsqueda de Spotify con Resiliencia Extrema (Titan Mesh)
 */
async function downloadSpotify(query) {
    const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36' };

    // Intento con Lolhuman
    try {
        const res = await axios.get(`${APIS.lolhuman}&query=${encodeURIComponent(query)}`, { headers, timeout: 15000 });
        if (res.data?.status === 200 && res.data?.result?.link) {
            return {
                title: res.data.result.title,
                artist: "",
                thumbnail: res.data.result.thumbnail,
                downloadUrl: res.data.result.link
            };
        }
    } catch (e) { console.warn(`[Titan-Mesh] Spotify Lolhuman falló.`); }

    // Intento con Botcahx
    try {
        const res = await axios.get(`${APIS.botcahx}/spotify?url=${encodeURIComponent(query)}`, { headers, timeout: 15000 });
        const dl = res.data?.data?.url || res.data?.data?.download || res.data?.data?.dl;
        if (dl) {
            return {
                title: res.data?.data?.title || "Spotify Track",
                artist: res.data?.data?.artist || "Unknown",
                thumbnail: res.data?.data?.thumbnail || "",
                downloadUrl: dl
            };
        }
    } catch (e) { console.warn(`[Titan-Mesh] Spotify Botcahx falló.`); }

    throw new Error("No se pudo extraer de Spotify.");
}

/**
 * Búsqueda y Descarga Mp3 de YouTube (Motores Titan Mesh V2)
 */
async function playYouTube(query, downloadAudio = true) {
    try {
        const ytSearch = require('yt-search');
        const { execFile } = require('child_process');
        const path = require('path');
        const fs = require('fs');

        // 1. Encontrar el Video
        const searchRes = await ytSearch(query);
        const video = searchRes.videos?.[0];
        if (!video) throw new Error("Canción no encontrada en YouTube.");

        let tmpFile = null;

        if (downloadAudio) {
            const isWin = process.platform === 'win32';
            const binName = isWin ? 'yt-dlp.exe' : 'yt-dlp';
            let binPath = path.resolve(__dirname, '../../', binName);
            if (!fs.existsSync(binPath)) binPath = binName;

            tmpFile = path.resolve(__dirname, '../../tmp', `audio_${Date.now()}.mp3`);
            const tmpDir = path.dirname(tmpFile);
            if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });

            const ffmpegPath = require('ffmpeg-static');
            const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36' };

            let success = false;

            // NIVEL 1: Motor Local yt-dlp
            try {
                await new Promise((resolve, reject) => {
                    execFile(binPath, [
                        '--no-warnings', '--user-agent', headers['User-Agent'],
                        '-x', '--audio-format', 'mp3', '--ffmpeg-location', ffmpegPath,
                        '-o', tmpFile, video.url
                    ], (error) => {
                        if (error) return reject(new Error(`yt-dlp: ${error.message}`));
                        resolve(true);
                    });
                });
                success = true;
            } catch (e) {
                console.warn(`[Titan-Mesh] yt-dlp bloqueado localmente. Iniciando malla de APIs...`);
            }

            // NIVEL 2: Malla de APIs Externas
            if (!success) {
                const trials = [
                    { name: 'Lolhuman', url: `${APIS.lolhuman}&query=${encodeURIComponent(video.url)}`, getLink: (d) => d?.result?.link || d?.result?.url },
                    { name: 'Botcahx', url: `${APIS.botcahx}?url=${encodeURIComponent(video.url)}`, getLink: (d) => d?.data?.url || d?.data?.dl },
                    { name: 'Yanzbotz', url: `${APIS.yanzbotz}?url=${encodeURIComponent(video.url)}`, getLink: (d) => d?.data?.url || d?.data?.dl },
                    { name: 'Betabotz', url: `${APIS.betabotz}?url=${encodeURIComponent(video.url)}`, getLink: (d) => d?.result?.url || d?.result?.mp3 }
                ];

                for (const api of trials) {
                    try {
                        console.log(`📡 Probando vía ${api.name}...`);
                        const res = await axios.get(api.url, { headers, timeout: 15000 });
                        const dl = api.getLink(res.data);
                        if (dl) {
                            const audioRes = await axios.get(dl, { responseType: 'arraybuffer', headers, timeout: 30000 });
                            fs.writeFileSync(tmpFile, Buffer.from(audioRes.data));
                            success = true;
                            console.log(`✅ [Titan-Mesh] Éxito vía ${api.name}`);
                            break;
                        }
                    } catch (e) {
                        console.warn(`❌ [Titan-Mesh] Vía ${api.name} falló: ${e.message}`);
                    }
                }
            }

            // NIVEL Final: Spotify Fallback
            if (!success) {
                try {
                    console.warn(`[Titan-Mesh] YouTube 100% bloqueado. Activando Spotify Fallback Mesh...`);
                    const spotify = await downloadSpotify(query);
                    const audioRes = await axios.get(spotify.downloadUrl, { responseType: 'arraybuffer', headers, timeout: 45000 });
                    fs.writeFileSync(tmpFile, Buffer.from(audioRes.data));
                    success = true;
                    console.log(`✅ [Titan-Mesh] Spotify Fallback exitoso.`);
                } catch (e) {
                    throw new Error("Protección Extrema: Ni YouTube ni Spotify permiten descargas en este VPS.");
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
            tmpFilePath: tmpFile,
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
