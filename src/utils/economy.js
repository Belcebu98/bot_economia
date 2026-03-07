const { getUser, addUserEconomy, updateUser } = require('./db');
const { getDisplayNumber, getCachedMetadataOnly } = require('./group');

// Locks en memoria para serializar operaciones financieras por usuario
const economyLocks = new Map();

async function withLocks(keys, fn) {
    const normalized = [...new Set(keys.filter(Boolean).map(k => String(k)))].sort();
    const lockChain = [];

    for (const key of normalized) {
        const previous = economyLocks.get(key) || Promise.resolve();
        let releaseCurrent;
        const current = new Promise(resolve => { releaseCurrent = resolve; });
        const chain = previous.then(() => current);
        economyLocks.set(key, chain);
        lockChain.push({ key, previous, chain, releaseCurrent });
    }

    await Promise.all(lockChain.map(lock => lock.previous));

    try {
        return await fn();
    } finally {
        for (const lock of lockChain) lock.releaseCurrent();
        for (const lock of lockChain) {
            Promise.resolve(lock.chain).then(() => {
                if (economyLocks.get(lock.key) === lock.chain) economyLocks.delete(lock.key);
            }).catch(() => {
                if (economyLocks.get(lock.key) === lock.chain) economyLocks.delete(lock.key);
            });
        }
    }
}

/**
 * Obtiene el perfil de economía de un usuario
 * @param {string} userNum - Número limpio del usuario
 * @returns {Object|null} Perfil del usuario o null
 */
function getUserEconomy(userNum) {
    const userProfile = getUser(userNum);
    if (!userProfile || !userProfile.economy) return null;
    return userProfile;
}

/**
 * Valida y parsea una cantidad (soporta 'all' o número)
 * @param {string} input - Input del usuario
 * @param {number} max - Máximo permitido
 * @returns {number|null} Cantidad parseada o null si es inválida
 */
function parseAmount(input, max) {
    if (input === undefined || input === null) return null;
    const normalized = String(input).trim().toLowerCase();
    if (!normalized) return null;
    if (normalized === 'all') return max;
    const amount = parseInt(normalized, 10);
    if (isNaN(amount) || amount <= 0) return null;
    return amount;
}

/**
 * Realiza una transacción bancaria atómica
 * @param {string} userNum - Número limpio del usuario
 * @param {Object} delta - Cambios a aplicar {wallet: number, bank: number}
 * @returns {Object} Economía actualizada
 */
function executeTransaction(userNum, delta) {
    // Transacción atómica en SQLite + RAM
    const newEconomy = addUserEconomy(userNum, delta);
    
    // Persistencia inmediata
    updateUser(userNum, { economy: newEconomy });
    
    // Actualizar cache global
    const userProfile = getUser(userNum);
    userProfile.economy = newEconomy;
    const cacheKey = userProfile.lid || userProfile.jid;
    global.db.users[cacheKey] = userProfile;
    
    return newEconomy;
}

/**
 * Ejecuta una transacción serializada por usuario (evita carreras en comandos simultáneos)
 * @param {string} userNum
 * @param {Object} delta
 * @returns {Promise<Object>}
 */
async function executeTransactionSafe(userNum, delta) {
    return withLocks([userNum], async () => executeTransaction(userNum, delta));
}

/**
 * Transfiere dinero entre dos usuarios de forma serializada por ambas cuentas
 * @param {string} fromUserNum
 * @param {string} toUserNum
 * @param {number} amount
 * @returns {Promise<{fromEconomy:Object,toEconomy:Object}>}
 */
async function executeTransfer(fromUserNum, toUserNum, amount) {
    return withLocks([fromUserNum, toUserNum], async () => {
        const senderProfile = getUser(fromUserNum);
        const targetProfile = getUser(toUserNum);

        if (!senderProfile || !targetProfile) {
            throw new Error('USER_NOT_FOUND');
        }

        if (!senderProfile.economy) senderProfile.economy = { wallet: 0, bank: 0, gems: 0 };
        if (!targetProfile.economy) targetProfile.economy = { wallet: 0, bank: 0, gems: 0 };

        if (amount <= 0) throw new Error('INVALID_AMOUNT');
        if (senderProfile.economy.wallet < amount) throw new Error('INSUFFICIENT_FUNDS');

        senderProfile.economy.wallet -= amount;
        targetProfile.economy.wallet += amount;

        updateUser(fromUserNum, { economy: senderProfile.economy });
        updateUser(toUserNum, { economy: targetProfile.economy });

        return {
            fromEconomy: senderProfile.economy,
            toEconomy: targetProfile.economy
        };
    });
}

/**
 * Obtiene información de contexto para respuestas (nombre display + participantes)
 * @param {string} sender - JID del remitente
 * @param {string} chat - JID del chat
 * @returns {Object} {displayName: string, participants: Array}
 */
function getContextInfo(sender, chat) {
    const participants = chat.endsWith('@g.us') 
        ? (getCachedMetadataOnly(chat)?.participants || [])
        : [];
    const displayName = getDisplayNumber(sender, participants);
    return { displayName, participants };
}

module.exports = {
    getUserEconomy,
    parseAmount,
    executeTransaction,
    executeTransactionSafe,
    executeTransfer,
    getContextInfo
};
