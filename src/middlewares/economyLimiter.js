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

    // 4. Ejecutar acción
    const result = await executeFn(userObj);

    // 5. CRÍTICO: Re-obtener el perfil actualizado de la cache RAM
    // Si executeFn usó addUserEconomy() o updateUser(), el objeto en global.db.users ha cambiado.
    // Debemos usar el objeto más reciente para no sobreescribir datos nuevos con el cooldown antiguo.
    const sender = m.sender || m.key.participant || m.participant || chat;
    const cacheKey = userObj.lid || userObj.jid || sender;
    const currentUser = global.db.users[cacheKey] || userObj;

    // 6. Actualizar cooldown en el objeto más reciente
    if (!currentUser.cooldowns) currentUser.cooldowns = {};
    currentUser.cooldowns[configKey] = new Date().toISOString();

    // 7. Persistencia Total (RAM + SQLite)
    global.db.users[cacheKey] = currentUser;
    const User = require('../database/models/User');
    User.upsert(currentUser);

    return rewardMsgGen(result);
}

module.exports = { economyCommand };
