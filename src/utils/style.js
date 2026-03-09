const config = require('../config/index');

/**
 * Utilidades de Estética para JaimeV2
 * Proporciona marcos, divisores y formatos premium.
 */

const style = {
    // Estética Soft Clouds & Stars (Variación 5.2 Modificada)
    line: '─── ⋆⋅☆⋅⋆ ───',
    headerFull: (title) => `─── ⋆⋅ ${title.toUpperCase()} ⋅⋆ ───`,
    bullet: '  ◦ ',

    // Iconos Aesthetic
    icons: {
        success: ' ✨ ',
        error: ' ☁️ ',
        info: ' 🏙️ ',
        security: ' 🛡️ ',
        premium: ' ⭐ ',
        config: ' ⚙️ ',
        star: ' ⋆ '
    },

    /**
     * Crea una tarjeta con el título integrado en el separador de estrellas.
     * Los pies de página han sido eliminados por petición del usuario.
     */
    createCard: (title, details) => {
        let text = `${style.headerFull(title)}\n`;

        // Formatear detalles con el punto circular '◦'
        const lines = details.split('\n').filter(l => l.trim() !== '');
        lines.forEach(line => {
            text += `${style.bullet}${line.trim()}\n`;
        });

        text += `${style.line}`;

        return text.trim();
    },

    /**
     * Respuesta rápida para estados de éxito.
     */
    success: (title, message) => {
        return `✨ *${title.toUpperCase()}* ✨\n${style.line}\n${message}`;
    },

    /**
     * Respuesta rápida para estados de error.
     */
    error: (title, message) => {
        return `☁️ *${title.toUpperCase()}* ☁️\n${style.line}\n${message}`;
    }
};

module.exports = style;
