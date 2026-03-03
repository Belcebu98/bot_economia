const { getCleanNumber, getDisplayNumber, getCachedMetadataOnly } = require('../utils/group');
const { getGroupConfig } = require('../utils/db');
const logger = require('../utils/logger');

// Cooldown por usuario: último comando y conteo de violations
const cooldowns = new Map();

const COOLDOWN_MS = 2000; // 2s entre comandos (antes 3s)
const WARN_AT = 3;    // Avisar al usuario en la 3ª violación
const SILENCE_AT = 6;    // Silenciar al usuario (no banear) en la 6ª
const RESET_AFTER_MS = 15000; // Resetear contador tras 15s sin spam

/**
 * Verifica si el usuario está haciendo flood.
 * CAMBIO FASE 6: Ya no auto-banea. Solo silencia temporalmente.
 * El admin puede banear manualmente si quiere.
 */
async function checkFlood(sock, sender, chat, owner, prefix) {
    if (owner || !prefix) return false;

    // Usuarios baneados del grupo: bloquear todos sus mensajes nativamente
    const groupCfg = getGroupConfig(chat);
    if (!groupCfg) return false;

    const num = getCleanNumber(sender);
    if (groupCfg.bannedUsers?.includes(num) || groupCfg.bannedUsers?.includes(sender)) {
        return true;
    }

    const now = Date.now();
    const prev = cooldowns.get(sender);

    if (!prev) {
        cooldowns.set(sender, { time: now, count: 0, silenced: false });
        return false;
    }

    const elapsed = now - prev.time;

    // Resetear tras 15s de calma
    if (elapsed > RESET_AFTER_MS) {
        cooldowns.set(sender, { time: now, count: 0, silenced: false });
        return false;
    }

    // Si el silencio temporal ya expiró (30s), liberar
    if (prev.silenced && elapsed > 30000) {
        cooldowns.set(sender, { time: now, count: 0, silenced: false });
        return false;
    }

    // Si está silenciado, bloquear sin responder
    if (prev.silenced) return true;

    if (elapsed < COOLDOWN_MS) {
        prev.count++;
        prev.time = now;
        // BUGFIX: Guardar el estado actualizado explícitamente — antes solo se hacía en el path no-spam
        cooldowns.set(sender, prev);

        if (prev.count === WARN_AT) {
            // Aviso amistoso
            const participants = getCachedMetadataOnly(chat)?.participants || [];
            sock.sendMessage(chat, {
                text: `⚠️ ${getDisplayNumber(sender, participants)}, despacio por favor. ${SILENCE_AT - prev.count} avisos más y te silencio temporalmente.`
            }).catch(() => { });
        }

        if (prev.count >= SILENCE_AT) {
            prev.silenced = true;
            cooldowns.set(sender, prev);
            const participants = getCachedMetadataOnly(chat)?.participants || [];
            sock.sendMessage(chat, {
                text: `🔇 ${getDisplayNumber(sender, participants)} silenciado por spam durante 30 segundos.`
            }).catch(() => { });
            logger.warn(`[FLOOD] ${num} silenciado en ${chat}`);
        }

        return true;
    }

    // Mensaje ok pero dentro de cooldown normal
    prev.time = now;
    cooldowns.set(sender, prev);
    return false;
}

// Limpiar cooldowns viejos cada 5 minutos (evitar memory leak de Maps de Node.js)
setInterval(() => {
    const now = Date.now();
    const limit = 60_000;
    for (const [key, val] of cooldowns.entries()) {
        if (now - val.time > limit) cooldowns.delete(key);
    }
}, 5 * 60 * 1000);

module.exports = { checkFlood };
