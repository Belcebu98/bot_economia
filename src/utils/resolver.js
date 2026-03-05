const config = require('../config/index');

/**
 * Utilidades de Resolución de Identidades
 * Encargado de transformar LIDs, PNs y JIDs complejos en formatos tratables.
 */

const resolver = {
    /**
     * Limpia un JID o número para obtener solo los dígitos.
     */
    getCleanNumber: (jid) => {
        if (!jid) return '';
        const raw = typeof jid === 'object' ? (jid.id || jid.lid || jid.jid || '') : jid.toString();
        return raw.split('@')[0].split(':')[0].replace(/\D/g, '');
    },

    /**
     * Resuelve un JID (LID -> PN) consultando el mapa de identidades.
     */
    resolveJid: (jid) => {
        if (!jid) return null;
        if (!global.db) global.db = { jidMap: {} };
        const s = jid.toString().split(':')[0];
        const full = s.includes('@') ? s : (s + (s.length >= 15 ? '@lid' : '@s.whatsapp.net'));

        if (full.endsWith('@lid')) {
            return global.db.jidMap[full] || full;
        }
        return full;
    },

    /**
     * Formatea un número o JID a un formato legible por humanos.
     */
    formatPhoneNumber: (jid) => {
        const num = resolver.getCleanNumber(jid);
        if (!num) return 'Desconocido';
        return `+${num}`;
    }
};

module.exports = resolver;
