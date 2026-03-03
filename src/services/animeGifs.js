const axios = require('axios');
const logger = require('../utils/logger');

/**
 * Obtiene un GIF animado de anime desde la API de Nekos.best (SFW)
 * Categorías admitidas: hug, kiss, pat, slap, cuddle, happy, cry, yeet, blush, dance, etc.
 * 
 * @param {string} category La categoría del evento en Nekos.best
 * @returns {Promise<string|null>} La URL directa al gif animado o null si falla
 */
async function getAnimeGif(category) {
    try {
        const response = await axios.get(`https://nekos.best/api/v2/${category}`);
        if (response.data && response.data.results && response.data.results.length > 0) {
            return response.data.results[0].url; // Retorna la URL del GIF (y a menudo es un .gif listo)
        }
        return null;
    } catch (e) {
        logger.error(`Error obteniendo GIF de nekos.best (${category}): ${e.message}`);
        return null;
    }
}

module.exports = { getAnimeGif };
