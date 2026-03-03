const { saveJidMap } = require('../utils/db');
const logger = require('../utils/logger');

/**
 * Maneja el evento de actualización de contactos.
 * Baileys recibe mapeos de identidad (LID -> PN) de forma masiva aquí.
 */
module.exports = async (sock, contacts) => {
    try {
        let count = 0;
        for (const contact of contacts) {
            const jid = contact.id;
            const lid = contact.lid;

            // Si tenemos ambos y son del tipo correcto, los guardamos en el mapa
            if (jid && lid && jid.endsWith('@s.whatsapp.net') && lid.endsWith('@lid')) {
                saveJidMap(lid, jid);
                count++;
            }
        }
        if (count > 0) {
            logger.debug(`[CONTACTS] Se han mapeado ${count} identidades nuevas.`);
        }
    } catch (e) {
        logger.error(`Error en evento de contactos: ${e.message}`);
    }
};
