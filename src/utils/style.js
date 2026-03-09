const config = require('../config/index');

/**
 * Utilidades de Estética para JaimeV2
 * Proporciona marcos, divisores y formatos premium.
 */

const style = {
    // Estética v7 Exotic & Compact
    line: '━━━━━━━━━━━━━━━━━━━━',
    headerFull: (title) => `⟡ ${title.toUpperCase()} ⟡`,
    bullet: '',

    // Iconos Aesthetic
    icons: {
        success: '✨',
        error: '☁️',
        info: '🏙️',
        security: '🛡️',
        premium: '⭐',
        config: '⚙️',
        star: '⟡'
    },

    /**
     * Crea una tarjeta compacta con símbolos exóticos.
     */
    createCard: (title, details) => {
        let text = `${style.headerFull(title)}\n`;
        text += `${style.line}\n`;

        const lines = details.split('\n').filter(l => l.trim() !== '');
        lines.forEach(line => {
            text += `${line.trim()}\n`;
        });

        text += `${style.line}`;

        return text.trim();
    },

    /**
     * Alias de createCard para compatibilidad con comandos antiguos/específicos.
     */
    section: (title, details) => style.createCard(title, details),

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
