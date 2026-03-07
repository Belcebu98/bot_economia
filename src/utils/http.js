const axios = require('axios');
const logger = require('./logger');

/**
 * Función genérica de petición con Backoff Exponencial
 * @param {string} method - 'GET' o 'POST'
 * @param {string} url - URL de la petición
 * @param {object} options - Opciones de axios
 * @param {object} data - Datos para el POST (opcional)
 * @param {number} maxRetries - Máximo de reintentos (defecto 3)
 */
async function requestWithBackoff(method, url, options = {}, data = null, maxRetries = 3) {
    let retryCount = 0;
    let delay = 2000; // Iniciamos con 2 segundos

    while (retryCount <= maxRetries) {
        try {
            const config = { method, url, ...options };
            if (data) config.data = data;

            return await axios(config);
        } catch (error) {
            const isRateLimit = error.response && error.response.status === 429;
            const isServerBusy = error.response && error.response.status >= 500;

            if ((isRateLimit || isServerBusy) && retryCount < maxRetries) {
                retryCount++;
                logger.warn(`⚠️ [HTTP ${error.response.status}] Error en ${url}. Reintento ${retryCount}/${maxRetries} en ${delay}ms...`);

                await new Promise(resolve => setTimeout(resolve, delay));
                delay *= 2; // Duplicamos el tiempo de espera (Exponencial)
            } else {
                throw error;
            }
        }
    }
}

/**
 * Realiza una petición GET segura con Backoff Exponencial
 */
async function safeGet(url, options = {}) {
    return requestWithBackoff('GET', url, options);
}

/**
 * Realiza una petición POST segura con Backoff Exponencial
 */
async function safePost(url, data, options = {}) {
    return requestWithBackoff('POST', url, options, data);
}

module.exports = { safeGet, safePost };
