const { getGroupConfig, saveJidMap, deleteGroupProfile } = require('../utils/db');
const { getDisplayNumber, invalidateMetadataCache } = require('../utils/group');
const logger = require('../utils/logger');

const delay = (ms) => new Promise(res => setTimeout(res, ms));

module.exports = async (sock, update) => {
    const { id, participants, action } = update;

    // --- 🔎 CAPTURA DE IDENTIDADES (LID -> PN) ---
    // Siempre intentamos capturar mapeos en cualquier evento de grupo
    try {
        // --- 🗑️ LIMPIEZA DE CACHÉ DE GRUPOS ---
        if (action === 'remove' || action === 'leave') {
            const botJid = sock.user.id.replace(/:.*/, '') + '@s.whatsapp.net';

            let isBotRemoved = participants.includes(botJid);

            // Verificación extra para grupos de Comunidad que usan LIDs anónimos en eventos
            if (!isBotRemoved && id.endsWith('@g.us')) {
                for (const p of participants) {
                    if (p.endsWith('@lid')) {
                        if (global.db?.jidMap && global.db.jidMap[p] === botJid) {
                            isBotRemoved = true;
                            break;
                        }
                    } else if (p.replace(/:.*/, '') + '@s.whatsapp.net' === botJid) {
                        isBotRemoved = true;
                        break;
                    }
                }
            }

            // Si el bot fue sacado o se salió del grupo
            if (isBotRemoved) {
                await deleteGroupProfile(id);
                invalidateMetadataCache(id);
                logger.info(`[GRUPOS] Bot expulsado de ${id}. Config borrada.`);
            }
            // NO BORRAMOS PERFILES DE USUARIO: Tienen economía, warns, y estadísticas.
            return; // Detener flujo para no llamar metadata (podría causar crash si el bot ya no está)
        }

        const { getCachedMetadata } = require('../utils/group');
        const meta = await getCachedMetadata(sock, id);
        if (meta && meta.participants) {
            meta.participants.forEach(p => {
                if (p.id && p.lid && p.id.endsWith('@s.whatsapp.net') && p.lid.endsWith('@lid')) {
                    saveJidMap(p.lid, p.id);
                }
            });
        }

        if (action !== 'add') return;

    } catch (e) {
        logger.error(`Group Event Error: ${e.message}`);
    }
};
