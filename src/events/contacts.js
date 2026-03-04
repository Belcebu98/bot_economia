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
            const jid = contact.id; // Puede ser PN o LID
            const lid = contact.lid; // El alias de ID técnico

            if (jid && lid && jid !== lid) {
                const isJidPN = jid.endsWith('@s.whatsapp.net');
                const isLidTechnical = lid.endsWith('@lid');

                if (isJidPN && isLidTechnical) {
                    saveJidMap(lid, jid);
                    count++;
                } else if (jid.endsWith('@lid') && lid.endsWith('@s.whatsapp.net')) {
                    saveJidMap(jid, lid);
                    count++;
                }
            }
        }
        if (count > 0) {
            logger.debug(`[CONTACTS] Se han mapeado ${count} identidades nuevas.`);
        }
    } catch (e) {
        logger.error(`Error en evento de contactos: ${e.message}`);
    }
};
