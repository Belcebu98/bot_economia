const config = require('../config/index');

/**
 * Utilidades de Estética para JaimeV2
 * Proporciona marcos, divisores y formatos premium.
 */

const style = {
    // Divisores y Marcos Premium
    line: '◈───────────────────◈',
    shortLine: '───────',

    // Títulos elegantes con micro-iconos
    header: (title) => `⭐ *${title.toUpperCase()}* ⭐`,

    /**
     * Crea una tarjeta visualmente atractiva con un diseño moderno.
     */
    createCard: (title, details, footerNote = '', contextFooter = '') => {
        let text = `╔═ 「 *${title.toUpperCase()}* 」\n`;
        text += `╟ ${style.line}\n`;

        // Formatear detalles con borde lateral ║
        const lines = details.split('\n');
        lines.forEach(line => {
            text += `║ ${line}\n`;
        });

        text += `╟ ${style.line}\n`;
        if (footerNote || contextFooter) {
            text += `╚═ _${footerNote || contextFooter}_\n`;
        } else {
            text += `╚═══════════════════╝\n`;
        }

        return text.trim();
    },

    // Sección simple con estilo
    section: (title, content) => {
        return `┃ *${title}*\n┗ ${content}`;
    }
};

module.exports = style;
