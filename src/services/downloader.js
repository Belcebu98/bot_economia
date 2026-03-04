const axios = require('axios');

/**
 * Servicio genérico para descargas de redes sociales (Titan Mesh V2)
 */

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
 * Descarga y búsqueda de Spotify (Titan Mesh)
 */
async function downloadSpotify(query) {
    const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36' };

    // Intento con Lolhuman
    try {
        const res = await axios.get(`https://api.lolhuman.xyz/api/ytaudio?apikey=free&url=${encodeURIComponent(query)}`, { headers, timeout: 15000 });
        if (res.data?.status === 200 && res.data?.result?.link) {
            return {
                title: res.data.result.title,
                thumbnail: res.data.result.thumbnail,
                downloadUrl: res.data.result.link
            };
        }
    } catch (e) { }

    // Intento con Botcahx
    try {
        const res = await axios.get(`https://api.botcahx.eu.org/api/dowloader/ytmp3?url=${encodeURIComponent(query)}`, { headers, timeout: 15000 });
        const dl = res.data?.data?.url || res.data?.data?.download || res.data?.data?.dl;
        if (dl) {
            return {
                title: res.data?.data?.title || "Spotify Track",
                thumbnail: res.data?.data?.thumbnail || "",
                downloadUrl: dl
            };
        }
    } catch (e) { }

    throw new Error("No se pudo extraer de Spotify.");
}

/**
 * Búsqueda y Descarga Mp3 de YouTube (Smart Mode)
 * Este modo garantiza metadatos incluso si la descarga falla.
 */
async function playYouTube(query, downloadRequested = true) {
    try {
        const ytSearch = require('yt-search');
        const { execFile } = require('child_process');
        const path = require('path');
        const fs = require('fs');

        // ✅ PASO 1: Búsqueda de metadatos (Casi infalible)
        const searchRes = await ytSearch(query);
        const video = searchRes.videos?.[0];
        if (!video) throw new Error("Canción no encontrada en YouTube.");

        const result = {
            title: video.title,
            channel: video.author.name,
            thumbnail: video.thumbnail,
            views: video.views,
            duration: video.timestamp,
            url: video.url,
            published: video.ago,
            tmpFilePath: null,
            downloadError: null
        };

        // ✅ PASO 2: Intentar descarga solo si es solicitado y posible
        if (downloadRequested) {
            try {
                const isWin = process.platform === 'win32';
                const binName = isWin ? 'yt-dlp.exe' : 'yt-dlp';
                let binPath = path.resolve(__dirname, '../../', binName);
                if (!fs.existsSync(binPath)) binPath = binName;

                const tmpFile = path.resolve(__dirname, '../../tmp', `audio_${Date.now()}.mp3`);
                const tmpDir = path.dirname(tmpFile);
                if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });

                const ffmpegPath = require('ffmpeg-static');
                const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36' };

                let success = false;

                // NIVEL 1: yt-dlp Local
                try {
                    await new Promise((resolve, reject) => {
                        execFile(binPath, [
                            '--no-warnings', '--user-agent', headers['User-Agent'],
                            '-x', '--audio-format', 'mp3', '--ffmpeg-location', ffmpegPath,
                            '-o', tmpFile, video.url
                        ], (error) => {
                            if (error) return reject(new Error("Local Block"));
                            resolve(true);
                        });
                    });
                    success = true;
                } catch (e) { }

                // NIVEL 2: APIs de Respaldo
                if (!success) {
                    const apis = [
                        { name: 'Lolhuman', url: `https://api.lolhuman.xyz/api/ytaudio?apikey=free&url=${encodeURIComponent(video.url)}`, getLink: (d) => d?.result?.link || d?.result?.url },
                        { name: 'Botcahx', url: `https://api.botcahx.eu.org/api/dowloader/ytmp3?url=${encodeURIComponent(video.url)}`, getLink: (d) => d?.data?.url || d?.data?.dl },
                        { name: 'Yanzbotz', url: `https://api.yanzbotz.my.id/api/downloader/youtube?url=${encodeURIComponent(video.url)}`, getLink: (d) => d?.data?.url || d?.data?.dl }
                    ];

                    for (const api of apis) {
                        try {
                            const res = await axios.get(api.url, { headers, timeout: 15000 });
                            const dl = api.getLink(res.data);
                            if (dl) {
                                const audioRes = await axios.get(dl, { responseType: 'arraybuffer', headers, timeout: 30000 });
                                fs.writeFileSync(tmpFile, Buffer.from(audioRes.data));
                                success = true;
                                break;
                            }
                        } catch (e) { }
                    }
                }

                if (success && fs.existsSync(tmpFile)) {
                    result.tmpFilePath = tmpFile;
                } else {
                    result.downloadError = "⚠️ *Aviso:* Las descargas de audio están bloqueadas en este servidor por el momento.";
                }
            } catch (err) {
                result.downloadError = `⚠️ *Error de Descarga:* ${err.message}`;
            }
        }

        return result;

    } catch (error) {
        console.error(`[Downloader - Play]`, error.message);
        throw error;
    }
}

module.exports = {
    downloadTikTok,
    downloadSpotify,
    playYouTube
};
