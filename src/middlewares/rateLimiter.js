const { getCleanNumber, getDisplayNumber, getCachedMetadata } = require('../utils/group');
const { getGroupConfig, updateGroupConfig } = require('../utils/db');
const logger = require('../utils/logger');

const cooldowns = new Map();
const floodCounts = new Map();
const COOLDOWN_TIME = 3000;
const MAX_FLOOD_VIOLATIONS = 3;

/**
 * Comprueba si un usuario está enviando demasiados comandos rápidamente.
 * @param {object} sock - Socket de Baileys
 * @param {string} sender - JID del remitente
 * @param {string} chat - JID del chat actual
 * @param {boolean} owner - Si el remitente es dueño del bot
 * @param {string} prefix - Prefijo detectado (si aplica)
 * @returns {Promise<boolean>} - True si debe ignorarse el mensaje por flood, False si está bien
 */
async function checkFlood(sock, sender, chat, owner, prefix) {
    if (owner || !prefix) return false;

    const now = Date.now();
    if (cooldowns.has(sender)) {
        const last = cooldowns.get(sender);
        if (now - last < COOLDOWN_TIME) {
            const v = (floodCounts.get(sender) || 0) + 1;
            floodCounts.set(sender, v);

            if (v >= MAX_FLOOD_VIOLATIONS) {
                const bans = getGroupConfig(chat).bannedUsers || [];
                const num = getCleanNumber(sender);

                if (!bans.includes(num) && !bans.includes(sender)) {
                    bans.push(sender);
                    await updateGroupConfig(chat, 'bannedUsers', bans);
                    logger.warn(`[AUTO-BAN] ${num}`);

                    // Usar formato uniforme para auto-ban
                    const metadata = await getCachedMetadata(sock, chat);
                    const participants = metadata?.participants || [];
                    const { professionalResponse } = require('../utils/group');
                    await professionalResponse(sock, chat, `🚫 *AUTO-BAN:* ${getDisplayNumber(sender, participants)} expulsado por spam.`, [sender]);
                }
                floodCounts.set(sender, 0);
            }
            return true; // Mensaje bloqueado por flood
        }

        // Reducir violaciones si pasó suficiente tiempo
        if (now - last > 10000) {
            floodCounts.set(sender, Math.max(0, (floodCounts.get(sender) || 0) - 1));
        }
    }

    cooldowns.set(sender, now);
    return false; // Mensaje permitido
}

module.exports = {
    checkFlood
};
