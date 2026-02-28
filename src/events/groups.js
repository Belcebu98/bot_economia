const { getGroupConfig, saveJidMap } = require('../utils/db');
const { getDisplayNumber } = require('../utils/group');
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

            // Si el bot fue sacado o se salió del grupo
            if (participants.includes(botJid)) {
                await deleteGroupProfile(id);
                // invalidateMetadataCache(id); // (Dependería de importarlo)
                logger.info(`[GRUPOS] Bot expulsado de ${id}. Config borrada.`);
            }
            // NO BORRAMOS PERFILES DE USUARIO: Tienen economía, warns, y estadísticas.
            // (Se mantiene en DB pero ya no formará parte de los nuevos getCachedMetadata)
            return; // Detener flujo para no llamar metadata (podría causar crash si el bot ya no está)
        }

        const meta = await sock.groupMetadata(id);
        if (meta.participants) {
            meta.participants.forEach(p => {
                if (p.id && p.lid && p.id.endsWith('@s.whatsapp.net') && p.lid.endsWith('@lid')) {
                    saveJidMap(p.lid, p.id);
                }
            });
        }

        if (action !== 'add') return;

        const dbConf = getGroupConfig(id);
        if (!dbConf.welcome) return;

        await sock.sendPresenceUpdate('composing', id);
        await delay(Math.floor(Math.random() * 1000) + 1000);

        const list = participants.map(p => `• ${getDisplayNumber(p, meta.participants)}`).join('\n');
        let text = `👋 *¡BIENVENIDOS AL GRUPO!*\n\n${list}\n\n🏰 *Grupo:* ${meta.subject}\n✨ ¡Disfrutad vuestra estancia!`;

        if (dbConf.welcomeMsg?.includes('@desc')) {
            text += `\n\n📝 *Reglas:*\n${meta.desc?.toString() || 'Sin descripción'}`;
        }

        await sock.sendPresenceUpdate('paused', id);
        await sock.sendMessage(id, { text, mentions: participants });
    } catch (e) {
        logger.error(`Group Event Error: ${e.message}`);
    }
};
