const axios = require('axios');
const logger = require('../utils/logger');
const { getMediaFromCache, saveMediaToCache } = require('../utils/db');
const crypto = require('crypto');

/**
 * Genera un ID único para la caché basado en el query o URL
 */
function getCacheId(input) {
    return crypto.createHash('md5').update(input.toLowerCase().trim()).digest('hex');
}

/**
 * Servicio genérico para descargas de redes sociales (Titan Mesh V2)
 */

/**
 * Descarga de TikTok sin Marca de Agua
 */
async function downloadTikTok(url) {
    // Intento 1: TikWM (Más estable)
    try {
        const apiUrl = `https://tikwm.com/api/?url=${encodeURIComponent(url)}`;
        const res = await axios.get(apiUrl, { timeout: 15000 });
        const data = res.data;

        if (data.code === 0 && data.data) {
            return {
                title: data.data.title || "Video de TikTok",
                videoUrl: data.data.play,
                author: data.data.author?.nickname || "Usuario",
                audioUrl: data.data.music
            };
        }
    } catch (e) {
        logger.debug(`[Downloader - TikTok - TikWM]: ${e.message}`);
    }

    // Intento 2: Vreden (Respaldo)
    try {
        const res = await axios.get(`https://api.vreden.my.id/api/tiktok?url=${encodeURIComponent(url)}`, { timeout: 15000 });
        if (res.data?.status === 200 && res.data?.result) {
            const data = res.data.result;
            return {
                title: data.description || data.title || "Video de TikTok",
                videoUrl: data.video || data.play,
                author: data.author?.nickname || "Usuario",
                audioUrl: data.audio || data.music
            };
        }
    } catch (e) {
        logger.debug(`[Downloader - TikTok - Vreden]: ${e.message}`);
    }

    // Intento 3: Botcahx (Respaldo)
    try {
        const res = await axios.get(`https://api.botcahx.eu.org/api/dowloader/tiktok?url=${encodeURIComponent(url)}`, { timeout: 15000 });
        const dl = res.data?.result?.video || res.data?.data?.play || res.data?.data?.dl;
        if (dl) {
            return {
                title: res.data?.result?.title || res.data?.data?.title || "Video de TikTok",
                videoUrl: dl,
                author: "Usuario",
                audioUrl: res.data?.result?.music || res.data?.data?.music
            };
        }
    } catch (e) {
        logger.debug(`[Downloader - TikTok - Botcahx]: ${e.message}`);
    }

    // Intento 4: YanzBotz (Respaldo)
    try {
        const res = await axios.get(`https://api.yanzbotz.my.id/api/downloader/tiktok?url=${encodeURIComponent(url)}`, { timeout: 15000 });
        const dl = res.data?.data?.video || res.data?.data?.nowm || res.data?.data?.no_watermark;
        if (dl) {
            return {
                title: res.data?.data?.title || "Video de TikTok",
                videoUrl: dl,
                author: "Usuario",
                audioUrl: res.data?.data?.music
            };
        }
    } catch (e) {
        logger.debug(`[Downloader - TikTok - YanzBotz]: ${e.message}`);
    }

    throw new Error("No se pudo extraer el TikTok. Las APIs de descarga están fallando en este momento o el video es privado.");
}

/**
 * Descarga y búsqueda de Spotify (Titan Mesh)
 */
async function downloadSpotify(query) {
    const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36' };

    // Intento 1: Vreden (Spotify Search & Download)
    try {
        const res = await axios.get(`https://api.vreden.my.id/api/spotify?query=${encodeURIComponent(query)}`, { headers, timeout: 15000 });
        if (res.data?.status === 200 && res.data?.result) {
            const track = Array.isArray(res.data.result) ? res.data.result[0] : res.data.result;
            if (track.music || track.url || track.link) {
                return {
                    title: track.title || "Spotify Track",
                    artist: track.artist || "Unknown",
                    thumbnail: track.thumbnail || "",
                    downloadUrl: track.music || track.url || track.link
                };
            }
        }
    } catch (e) { }

    // Fallback Supremo: Spotify-via-YouTube (Interno)
    // Buscamos el audio directamente en YouTube si las APIs dedicadas de Spotify fallan.
    try {
        const ytRes = await playYouTube(query + " spotify lyrics", true);
        if (ytRes.tmpFilePath) {
            return {
                title: ytRes.title,
                artist: ytRes.channel,
                thumbnail: ytRes.thumbnail,
                downloadUrl: ytRes.tmpFilePath,
                isLocal: true
            };
        }
    } catch (e) { }

    throw new Error("No se pudo extraer de Spotify ni YouTube.");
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

        // 🔍 Check Cache First
        const cacheId = getCacheId(query);
        const cached = getMediaFromCache(cacheId);
        if (cached && cached.localPath && fs.existsSync(cached.localPath)) {
            logger.debug(`[Cache Hit] ${query}`);
            return {
                ...cached,
                tmpFilePath: cached.localPath, // Reusamos el path local
                isCached: true
            };
        }

        // ✅ PASO 1: Búsqueda de metadatos (Casi infalible)
        const searchRes = await ytSearch(query);
        const video = searchRes.videos?.[0];
        if (!video) throw new Error("Canción no encontrada en YouTube.");

        const result = {
            id: cacheId,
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

                const cacheDir = path.resolve(__dirname, '../../src/database/cache/media');
                if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });

                const finalFile = path.join(cacheDir, `${cacheId}.mp3`);
                const tmpFile = path.resolve(__dirname, '../../tmp', `audio_${Date.now()}.mp3`);

                const ffmpegPath = require('ffmpeg-static');
                const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36' };

                let success = false;

                // NIVEL 1: yt-dlp Local
                try {
                    await new Promise((resolve, reject) => {
                        execFile(binPath, [
                            '--no-warnings', '--user-agent', headers['User-Agent'],
                            '-x', '--audio-format', 'mp3', '--ffmpeg-location', ffmpegPath,
                            '--no-playlist', // Evitar bajar listas enteras
                            '-o', tmpFile, video.url
                        ], (error) => {
                            if (error) {
                                logger.debug('[yt-dlp] Error: ' + error.message);
                                return reject(new Error("Local Block"));
                            }
                            resolve(true);
                        });
                    });
                    success = true;
                    logger.debug('[yt-dlp] Descarga exitosa');
                } catch (e) {
                    logger.debug('[yt-dlp] Falló, intentando APIs...');
                }

                // NIVEL 2: APIs de Respaldo (Más APIs y mejor logging)
                if (!success) {
                    const apis = [
                        { name: 'AllVideoDownloader', url: `https://allvideodownloader.cc/wp-json/aio-dl/video-data/`, method: 'POST', getLink: (d) => d?.medias?.[0]?.url },
                        { name: 'Cobalt', url: `https://api.cobalt.tools/api/json`, method: 'POST', body: { url: video.url, aFormat: 'mp3' }, getLink: (d) => d?.url },
                        { name: 'Lolhuman', url: `https://api.lolhuman.xyz/api/ytaudio?apikey=free&url=${encodeURIComponent(video.url)}`, getLink: (d) => d?.result?.link || d?.result?.url },
                        { name: 'Botcahx', url: `https://api.botcahx.eu.org/api/dowloader/ytmp3?url=${encodeURIComponent(video.url)}`, getLink: (d) => d?.data?.url || d?.data?.dl },
                        { name: 'Y2Mate', url: `https://y2mate.nu/api/convert`, method: 'POST', body: { url: video.url, format: 'mp3' }, getLink: (d) => d?.download_url || d?.url },
                        { name: 'Yanzbotz', url: `https://api.yanzbotz.my.id/api/downloader/youtube?url=${encodeURIComponent(video.url)}`, getLink: (d) => d?.data?.url || d?.data?.dl }
                    ];

                    for (const api of apis) {
                        try {
                            let res;
                            if (api.method === 'POST') {
                                res = await axios.post(api.url, api.body || { url: video.url }, { headers, timeout: 20000 });
                            } else {
                                res = await axios.get(api.url, { headers, timeout: 15000 });
                            }

                            const dl = api.getLink(res.data);
                            if (dl) {
                                const audioRes = await axios.get(dl, { responseType: 'arraybuffer', headers, timeout: 40000 });
                                fs.writeFileSync(tmpFile, Buffer.from(audioRes.data));
                                success = true;
                                logger.debug(`[${api.name}] Descarga exitosa`);
                                break;
                            }
                        } catch (e) {
                            logger.debug(`[${api.name}] Falló: ${e.message}`);
                        }
                    }
                }

                if (success && fs.existsSync(tmpFile)) {
                    // Mover a Cache permanente
                    fs.renameSync(tmpFile, finalFile);
                    result.tmpFilePath = finalFile;
                    saveMediaToCache({
                        id: cacheId,
                        localPath: finalFile,
                        title: result.title,
                        views: result.views.toString(),
                        duration: result.duration,
                        thumbnail: result.thumbnail,
                        url: result.url
                    });
                } else {
                    result.downloadError = "⚠️ *Aviso:* Las descargas de audio están bloqueadas en este servidor por el momento.";
                }
            } catch (err) {
                result.downloadError = `⚠️ *Error de Descarga:* ${err.message}`;
            }
        }

        return result;

    } catch (error) {
        logger.error(`[Downloader - Play] ${error.message}`);
        throw error;
    }
}

/**
 * Descargador Universal (Usa Cobalt API)
 * Soporta: Twitter, Instagram, Facebook, Pinterest, etc.
 */
async function universalDownload(url) {
    const headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
        'Accept': 'application/json',
        'Content-Type': 'application/json'
    };

    const cacheId = getCacheId(url);
    const cached = getMediaFromCache(cacheId);
    if (cached && fs.existsSync(cached.localPath)) {
        return {
            ...cached,
            tmpPath: cached.localPath,
            isCached: true
        };
    }

    // --- NIVEL 0: yt-dlp Local (POTENCIA MÁXIMA) ---
    try {
        const { execFile } = require('child_process');
        const path = require('path');
        const fs = require('fs');

        const isWin = process.platform === 'win32';
        const binName = isWin ? 'yt-dlp.exe' : 'yt-dlp';
        let binPath = path.resolve(__dirname, '../../', binName);
        if (!fs.existsSync(binPath)) binPath = binName;

        const cacheDir = path.resolve(__dirname, '../../src/database/cache/media');
        if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });

        const finalFile = path.join(cacheDir, `${cacheId}.mp4`);
        const tmpFile = path.resolve(__dirname, '../../tmp', `media_${Date.now()}.mp4`);

        const ffmpegPath = require('ffmpeg-static');

        let metadata = {};
        try {
            // PASO 1: Obtener metadatos con yt-dlp (Rápido)
            metadata = await new Promise((resolve, reject) => {
                execFile(binPath, ['--dump-json', '--no-warnings', url], (error, stdout) => {
                    if (error) return resolve({});
                    try { resolve(JSON.parse(stdout)); } catch (e) { resolve({}); }
                });
            });
        } catch (e) { logger.debug(`[Downloader - JSON]: ${e.message}`); }

        await new Promise((resolve, reject) => {
            // Calidad máxima: Priorizamos mejor video (hasta 2160p) + mejor audio compatible
            execFile(binPath, [
                '--no-warnings', '--user-agent', headers['User-Agent'],
                // Intentamos 1080p, si no lo que sea mejor, pero siempre H.264/AAC para WhatsApp
                '-f', 'bestvideo[vcodec^=avc1]+bestaudio[acodec^=mp4a]/best[ext=mp4]/best',
                '--merge-output-format', 'mp4',
                '--ffmpeg-location', ffmpegPath,
                '--no-playlist',
                '-o', tmpFile, url
            ], (error) => {
                if (error) {
                    logger.error(`[yt-dlp Local Error]: ${error.message}`);
                    return reject(error);
                }
                resolve(true);
            });
        });

        if (fs.existsSync(tmpFile)) {
            // Mover a Cache
            fs.renameSync(tmpFile, finalFile);
            const result = {
                id: cacheId,
                url,
                tmpPath: finalFile,
                title: metadata.title || 'Video Local',
                views: metadata.view_count ? metadata.view_count.toLocaleString('es-ES') : 'N/A',
                duration: metadata.duration_string || 'N/A',
                type: 'video'
            };
            saveMediaToCache(result);
            return result;
        }
    } catch (e) {
        logger.debug(`[Downloader - Universal - Local]: ${e.message}`);
    }

    // --- NIVEL 1.5: Vreden API (Respaldo Moderno) ---
    try {
        const vredenRes = await axios.get(`https://api.vreden.my.id/api/downloader?url=${encodeURIComponent(url)}`, { headers, timeout: 15000 });
        if (vredenRes.data?.status === 200 && vredenRes.data?.result) {
            const res = vredenRes.data.result;
            const dl = res.url || res.video || res.media || (res.medias && res.medias[0]?.url);
            if (dl) {
                return {
                    url: dl,
                    title: res.title || "Descarga Universal",
                    type: dl.includes('.mp3') || dl.includes('.ogg') ? 'audio' : 'video'
                };
            }
        }
    } catch (e) { }

    // --- NIVEL 2: APIs Multivía (Loop de respaldo) ---
    try {
        const apis = [
            { name: 'facebook', rx: /facebook\.com|fb\.watch/i, api: `https://api.lolhuman.xyz/api/facebook?apikey=free&url=${encodeURIComponent(url)}` },
            { name: 'twitter', rx: /twitter\.com|x\.com/i, api: `https://api.lolhuman.xyz/api/twitter?apikey=free&url=${encodeURIComponent(url)}` },
            { name: 'instagram', rx: /instagram\.com/i, api: `https://api.lolhuman.xyz/api/instagram?apikey=free&url=${encodeURIComponent(url)}` },
            { name: 'pinterest', rx: /pinterest\.com|pin\.it/i, api: `https://api.lolhuman.xyz/api/pinterest?apikey=free&url=${encodeURIComponent(url)}` },
            { name: 'youtube_lol', rx: /youtu\.be|youtube\.com/i, api: `https://api.lolhuman.xyz/api/ytvideo?apikey=free&url=${encodeURIComponent(url)}` },
            { name: 'youtube_bot', rx: /youtu\.be|youtube\.com/i, api: `https://api.botcahx.eu.org/api/dowloader/ytmp4?url=${encodeURIComponent(url)}` }
        ];

        const matches = apis.filter(a => a.rx.test(url));
        for (const match of matches) {
            try {
                const res = await axios.get(match.api, { timeout: 15000 });
                const dl = res.data?.result || res.data?.data?.url || res.data?.data?.dl;
                if (dl) {
                    return {
                        url: typeof dl === 'string' ? dl : (dl.link || dl.url || dl[0]),
                        title: `Descarga de ${match.name}`,
                        type: 'video'
                    };
                }
            } catch (e) {
                logger.debug(`[Downloader - Universal - API ${match.name}]: ${e.message}`);
            }
        }
    } catch (e) {
        logger.debug(`[Downloader - Universal - Fallback Loop]: ${e.message}`);
    }

    // --- NIVEL EXTRA: Extracción Directa para Pinterest ---
    if (url.includes('pinterest.com') || url.includes('pin.it')) {
        try {
            logger.debug(`[Pinterest Link] Intentando extracción directa mejorada: ${url}`);
            const res = await axios.get(url, { headers, timeout: 10000 });
            const html = res.data;

            // Intento 1: Buscar video en ld+json
            const videoMatch = html.match(/<script [^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/s);
            if (videoMatch) {
                try {
                    const ldData = JSON.parse(videoMatch[1]);
                    const videoUrl = ldData.video?.contentUrl || ldData.contentUrl;
                    if (videoUrl && videoUrl.includes('.mp4')) {
                        return {
                            url: videoUrl,
                            title: ldData.name || "Pinterest Video",
                            type: 'video'
                        };
                    }
                } catch (e) { }
            }

            // Intento 2: Buscar imagen original con Regex más robusto
            // El formato originals es el de máxima calidad
            const originalsMatch = html.match(/https:\/\/i\.pinimg\.com\/originals\/[^\s"']+/g);
            if (originalsMatch) {
                // Limpiar posible basura al final del link (como )} o \")
                const cleanUrl = originalsMatch[0].replace(/[)}\"'].*$/, '');
                return {
                    url: cleanUrl,
                    title: "Pinterest Image (Original)",
                    type: 'image'
                };
            }

            // Intento 3: Otros formatos de imagen si no hay originals
            const anyImgMatch = html.match(/https:\/\/i\.pinimg\.com\/[^\s"']+\.jpg/g);
            if (anyImgMatch) {
                const cleanUrl = anyImgMatch[0].replace(/[)}\"'].*$/, '');
                return {
                    url: cleanUrl,
                    title: "Pinterest Image",
                    type: 'image'
                };
            }

            // Intento 4: Metadatos estándar
            const metaImg = html.match(/property="og:image" content="(https:\/\/i\.pinimg\.com\/[^"]+)"/);
            if (metaImg) {
                return {
                    url: metaImg[1],
                    title: "Pinterest Image (Meta)",
                    type: 'image'
                };
            }

            // Intento 5: Buscar en script de datos de la página (anterior Intento 3)
            const dataMatch = html.match(/"v7":\s*\{"url":\s*"(https:\/\/v1\.pinit\.com\/[^"]+\.mp4)"/);
            if (dataMatch) {
                return {
                    url: dataMatch[1],
                    title: "Pinterest Video (Direct)",
                    type: 'video'
                };
            }

            // Intento 6: Pins directos con "?" al final
            if (url.includes('pinimg.com')) {
                return {
                    url: url.split('?')[0],
                    title: "Pinterest Image (Raw)",
                    type: 'image'
                };
            }

        } catch (e) {
            logger.debug(`[Pinterest Direct Extraction Failed]: ${e.message}`);
        }
    }

    throw new Error("No se pudo extraer el contenido de este enlace. Prueba con otro.");
}

/**
 * Búsqueda de imágenes en Pinterest
 */
async function searchPinterest(query) {
    const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36' };

    // Intento 1: API de Respaldo Moderna (Vreden)
    try {
        const res = await axios.get(`https://vreden.my.id/api/pinterest?q=${encodeURIComponent(query)}`, { headers, timeout: 5000 });
        if (res.data?.result && res.data.result.length > 0) return res.data.result;
    } catch (e) { }

    // Intento 2: API de Respaldo (Botcahx)
    try {
        const res = await axios.get(`https://api.botcahx.eu.org/api/search/pinterest?query=${encodeURIComponent(query)}`, { headers, timeout: 5000 });
        const results = res.data?.result || res.data?.data;
        if (results && results.length > 0) return results;
    } catch (e) { }

    // Intento 3: API de Respaldo (Lolhuman)
    try {
        const res = await axios.get(`https://api.lolhuman.xyz/api/pinterest?apikey=free&query=${encodeURIComponent(query)}`, { headers, timeout: 5000 });
        if (res.data?.result && res.data.result.length > 0) return res.data.result;
    } catch (e) { }

    // --- FALLBACK SUPREMO: Google Images (site:pinterest.com) ---
    try {
        logger.debug(`[Pinterest Search] Usando Fallback Supremo (Google)`);
        const googleUrl = `https://www.google.com/search?q=site:pinterest.com+${encodeURIComponent(query)}&tbm=isch`;
        const res = await axios.get(googleUrl, {
            headers: {
                ...headers,
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
            },
            timeout: 10000
        });
        const html = res.data;

        // Regex para extraer links de imagen de los resultados de Google (formato moderno)
        const results = [];
        const regexes = [
            /\["(https:\/\/i\.pinimg\.com\/originals\/[^"]+)"/g,
            /\["(https:\/\/i\.pinimg\.com\/[^"]+\/(?:originals|736x)\/[^"]+)"/g,
            /"(https:\/\/i\.pinimg\.com\/736x\/[^"]+)"/g
        ];

        for (const regex of regexes) {
            let match;
            while ((match = regex.exec(html)) !== null && results.length < 20) {
                if (!results.includes(match[1])) results.push(match[1]);
            }
        }

        if (results.length > 0) return results;

        // Fallback a thumbnails si no hay originales
        const regex2 = /"(https:\/\/encrypted-tbn0\.gstatic\.com\/images\?q=tbn:[^"]+)"/g;
        let match;
        while ((match = regex2.exec(html)) !== null && results.length < 10) {
            results.push(match[1]);
        }

        if (results.length > 0) return results;
    } catch (e) {
        logger.error(`[Downloader - Pinterest Fallback]: ${e.message}`);
    }

    throw new Error("No se encontraron resultados en Pinterest ni Google.");
}

/**
 * Solo búsqueda de YouTube
 */
async function searchYouTube(query) {
    const ytSearch = require('yt-search');
    const res = await ytSearch(query);
    return res.videos.slice(0, 5);
}

module.exports = {
    downloadTikTok,
    downloadSpotify,
    playYouTube,
    universalDownload,
    searchYouTube,
    searchPinterest
};
