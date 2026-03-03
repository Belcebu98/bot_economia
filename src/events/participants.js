const logger = require('../utils/logger');
const { invalidateMetadataCache, getCachedMetadata, getCleanNumber, getDisplayNumber, professionalResponse } = require('../utils/group');
const { resolveJid, getGroupConfig } = require('../utils/db');
const style = require('../utils/style');

/**
 * Escucha y procesa eventos de cambios en participantes de grupos
 * Acciones posibles: 'add', 'remove', 'promote', 'demote'
 */
async function handleParticipantsUpdate(sock, { id, participants, action }) {
    if (!id || !id.endsWith('@g.us') || !participants || participants.length === 0) return;

    logger.debug(`[Group Update] Acción '${action}' en ${id} para ${participants.length} usuarios.`);

    // 1. Invalidar caché del grupo siempre que haya un cambio, para mantener MongoDB fresquísimo
    invalidateMetadataCache(id);
    // Refrescar en background silenciosamente para tener la lista de LIDs vs PNs siempre viva
    getCachedMetadata(sock, id, true).catch(() => { });

    // 2. Obtener configuración del grupo (¿Avisar cumpleaños? ¿Bot activo? ¿Bienvenidas apagadas?)
    const config = getGroupConfig(id);
    if (!config || config.botEnabled === false) return; // Si el bot está apagado aquí, ignorar carteles

    // Para evitar spam, si modifican a muchos a la vez (>3), procesamos en batch o silenciamos
    const multi = participants.length > 2;

    for (const participant of participants) {
        try {
            // Resolver LID a PN si es posible para tener logs más limpios y tags funcionales
            let realUser = resolveJid(participant) || participant;
            const cleanNum = getCleanNumber(realUser);
            const userTag = `@${cleanNum}`;

            switch (action) {
                case 'add':
                    // --- BIENVENIDA (Desactivada a petición del usuario) ---
                    /*
                    if (config.welcomeEnabled !== false) {
                        const welcomeMsg = config.welcomeMessage || `¡Hola {usuario}! 👋\nBienvenido/a al grupo.`;
                        const text = welcomeMsg.replace(/{usuario}/g, userTag).replace(/{user}/g, userTag);
                        const card = style.createCard('Nuevo Miembro', text, '¡Pásalo genial!');

                        // Si entran muchos, mandamos un solo aviso para no hacer flood (pendientes de optimizar el batch real)
                        if (!multi) {
                            await professionalResponse(sock, id, card, [realUser, participant]);
                        }
                    }
                    */
                    break;
                case 'remove':
                    // --- DESPEDIDA (Desactivada a petición del usuario) ---
                    /*
                    if (config.goodbyeEnabled !== false) {
                        const goodbyeMsg = config.goodbyeMessage || `Adiós {usuario}. 🗑️`;
                        const text = goodbyeMsg.replace(/{usuario}/g, userTag).replace(/{user}/g, userTag);
                        const card = style.createCard('Abandono / Expulsión', text, '');

                        if (!multi) {
                            await professionalResponse(sock, id, card, [realUser, participant]);
                        }
                    }
                    */
                    // TODO: Futuro Antibot -> si detectaste que entró un +91 y lo echas preventivamente, pon un rate-limiter
                    break;
                case 'promote':
                    // --- ASCENSO ---
                    logger.info(`[Promote] ${cleanNum} ahora es admin en ${id}`);
                    break;
                case 'demote':
                    // --- DEGRADACIÓN ---
                    logger.info(`[Demote] ${cleanNum} perdió admin en ${id}`);
                    break;
            }
        } catch (e) {
            logger.error(`[ParticipantsUpdate] Error procesando acción '${action}' para ${participant}: ${e.message}`);
        }
    }
}

module.exports = handleParticipantsUpdate;
