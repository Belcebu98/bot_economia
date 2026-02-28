const { getCachedMetadata, getDisplayNumber } = require('../utils/group');
const { getGroupConfig } = require('../utils/db');
const style = require('../utils/style');

// Envoltura universal para manejar timeouts financieros
async function economyCommand(sock, m, chat, userObj, configKey, cooldownHours, rewardMsgGen, executeFn) {
    const now = Date.now();
    const lastUse = userObj.cooldowns?.[configKey] ? new Date(userObj.cooldowns[configKey]).getTime() : 0;
    const cooldownMs = cooldownHours * 60 * 60 * 1000;

    if (now - lastUse < cooldownMs) {
        const remaining = cooldownMs - (now - lastUse);
        const hours = Math.floor(remaining / (1000 * 60 * 60));
        const mins = Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60));

        let timeStr = '';
        if (hours > 0) timeStr += `${hours}h `;
        timeStr += `${mins}m`;

        return `⏳ Debes esperar *${timeStr}* para volver a usar este comando.`;
    }

    // Ejecuta la modificación de la economía
    const result = await executeFn(userObj);

    // Actualizamos el cooldown en caché para evitar spam instantáneo
    if (!userObj.cooldowns) userObj.cooldowns = {};
    userObj.cooldowns[configKey] = new Date(now);

    return rewardMsgGen(result);
}

// Función auxiliar para calcular XP -> Nivel automático
function addXP(userObj, amount) {
    if (!userObj.economy) userObj.economy = { wallet: 0, bank: 0, gems: 0, xp: 0, level: 1 };

    userObj.economy.xp += amount;
    const requiredXP = userObj.economy.level * 150;

    let leveledUp = false;
    if (userObj.economy.xp >= requiredXP) {
        userObj.economy.level += 1;
        leveledUp = true;
    }
    return leveledUp;
}

module.exports = { economyCommand, addXP };
