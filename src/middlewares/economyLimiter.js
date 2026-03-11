const { getDisplayNumber, getCleanNumber } = require('../utils/group');
const style = require('../utils/style');

const cooldownLocks = new Map();

async function withCooldownLock(lockKey, fn) {
    const prev = cooldownLocks.get(lockKey) || Promise.resolve();
    let release;
    const current = new Promise(resolve => { release = resolve; });
    const chain = prev.then(() => current);
    cooldownLocks.set(lockKey, chain);

    await prev;
    try {
        return await fn();
    } finally {
        release();
        Promise.resolve(chain).then(() => {
            if (cooldownLocks.get(lockKey) === chain) cooldownLocks.delete(lockKey);
        }).catch(() => {
            if (cooldownLocks.get(lockKey) === chain) cooldownLocks.delete(lockKey);
        });
    }
}

// Envoltura universal para manejar timeouts financieros
async function economyCommand(sock, m, chat, userObj, configKey, cooldownMinutes, rewardMsgGen, executeFn) {
    const sender = m.sender || m.key.participant || m.participant || chat;
    const lockKey = `${(userObj.jid || sender)}:${configKey}`;

    return withCooldownLock(lockKey, async () => {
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

            return `♢ Debes esperar *${timeStr.trim()}* para volver a usar este comando.`;
        }

        const result = await executeFn(userObj);

        const cacheKey = userObj.lid || userObj.jid || sender;
        const currentUser = global.db.users[cacheKey] || userObj;

        if (!currentUser.cooldowns) currentUser.cooldowns = {};
        currentUser.cooldowns[configKey] = new Date().toISOString();

        global.db.users[cacheKey] = currentUser;
        const User = require('../database/models/User');
        User.upsert(currentUser);

        return rewardMsgGen(result);
    });
}

module.exports = { economyCommand };
