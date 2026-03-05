const { getDisplayNumber, getCleanNumber } = require('../utils/group');
const style = require('../utils/style');

// Envoltura universal para manejar timeouts financieros
async function economyCommand(sock, m, chat, userObj, configKey, cooldownMinutes, rewardMsgGen, executeFn) {
    const now = Date.now();
    const lastUse = userObj.cooldowns?.[configKey] ? new Date(userObj.cooldowns[configKey]).getTime() : 0;
    const cooldownMs = cooldownMinutes * 60 * 1000;

    if (now - lastUse < cooldownMs) {
        const remaining = cooldownMs - (now - lastUse);
        const hours = Math.floor(remaining / (1000 * 60 * 60));
        const mins = Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60));
        const secs = Math.floor((remaining % (1000 * 60)) / 1000);

        let timeStr = '';
        if (hours > 0) timeStr += `${hours}h `;
        if (mins > 0) timeStr += `${mins}m `;
        if (secs > 0 || (!hours && !mins)) timeStr += `${secs}s`;

        return `⏳ Debes esperar *${timeStr.trim()}* para volver a usar este comando.`;
    }

    // Ejecuta la modificación de la economía
    const result = await executeFn(userObj);

    // Actualizar cooldown en caché RAM
    if (!userObj.cooldowns) userObj.cooldowns = {};
    userObj.cooldowns[configKey] = new Date(now).toISOString();

    // Persistencia inmediata (Crucial para evitar que el intervalo de 30s pierda el cooldown)
    const { User } = require('../database/models/User');
    User.upsert(userObj);

    return rewardMsgGen(result);
}

module.exports = { economyCommand };
