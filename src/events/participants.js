const logger = require('../utils/logger');
const { invalidateMetadataCache, getCachedMetadata, getCleanNumber, resolveJid } = require('../utils/group');
const { getGroupConfig } = require('../utils/db');

/**
 * Escucha y procesa eventos de cambios en participantes de grupos
 * Acciones posibles: 'add', 'remove', 'promote', 'demote'
 */
async function handleParticipantsUpdate(sock, { id, participants, action }) {
    if (!id || !id.endsWith('@g.us') || !participants || participants.length === 0) return;

    logger.debug(`[Group Update] Acción '${action}' en ${id} para ${participants.length} usuarios.`);

    // 1. Invalidar caché del grupo siempre que haya un cambio, para mantener MongoDB fresquísimo
    invalidateMetadataCache(id);

    // 2. Cosechadora de Identidades Activa: Refrescar metadata para captar nuevos LIDs/PNs
    logger.debug(`[Cosechadora] Escaneando identidades en ${id} tras cambio de participantes...`);
    getCachedMetadata(sock, id, true).catch(() => { });

    // 2. Obtener configuración del grupo
    const config = getGroupConfig(id);
    if (!config || config.botEnabled === false) return;

    for (const participant of participants) {
        try {
            // Resolver LID a PN si es posible para tener logs más limpios
            let realUser = resolveJid(participant) || participant;
            const cleanNum = getCleanNumber(realUser);

            switch (action) {
                case 'add':
                    // Bienvenidas eliminadas por petición del usuario
                    break;
                case 'remove':
                    // Despedidas eliminadas por petición del usuario
                    break;
                case 'promote':
                    logger.info(`[Promote] ${cleanNum} ahora es admin en ${id}`);
                    break;
                case 'demote':
                    logger.info(`[Demote] ${cleanNum} perdió admin en ${id}`);
                    break;
            }
        } catch (e) {
            logger.error(`[ParticipantsUpdate] Error procesando acción '${action}' para ${participant}: ${e.message}`);
        }
    }
}

module.exports = handleParticipantsUpdate;
