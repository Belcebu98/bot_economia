const { professionalResponse, getCleanNumber, getDisplayNumber, getCachedMetadataOnly } = require('../../utils/group');
const { getUser, addUserEconomy, updateUser } = require('../../utils/db');
const { createCard } = require('../../utils/style');

module.exports = {
    name: 'deposit',
    aliases: ['dep', 'depositar'],
    description: 'Deposita monedas de tu billetera al banco.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        if (args.length === 0) {
            return professionalResponse(sock, chat, '⚠️ Uso: *!dep [cantidad | all]*', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        const userNum = getCleanNumber(sender);
        const userProfile = getUser(userNum);

        if (!userProfile || !userProfile.economy) return;

        const wallet = userProfile.economy.wallet;

        if (wallet <= 0) {
            return professionalResponse(sock, chat, '❌ Tu billetera está vacía.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        let amount = args[0].toLowerCase() === 'all' ? wallet : parseInt(args[0]);

        if (isNaN(amount) || amount <= 0) {
            return professionalResponse(sock, chat, '❌ Cantidad inválida.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        if (amount > wallet) {
            return professionalResponse(sock, chat, `❌ Solo tienes ${wallet} 🪙 en la billetera.`, [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        // Transacción Atómica persistente en SQLite + RAM
        const newEconomy = addUserEconomy(userNum, {
            wallet: -amount,
            bank: amount
        });

        // Persistencia inmediata
        updateUser(userNum, { economy: newEconomy });

        // Aseguramos que el perfil en cache tenga el valor actualizado para respuestas
        userProfile.economy = newEconomy;
        const cacheKey = userProfile.lid || userProfile.jid;
        global.db.users[cacheKey] = userProfile;

        let participants = [];
        if (chat.endsWith('@g.us')) participants = getCachedMetadataOnly(chat)?.participants || [];

        const contextStr = `[ 🏛️ Ingreso de: ${getDisplayNumber(sender, participants)} ]`;
        const content = `✅ Has depositado **${amount.toLocaleString()} 🪙** en el banco.\n\n💳 Billetera: ${userProfile.economy.wallet.toLocaleString()}\n🏦 Banco: ${userProfile.economy.bank.toLocaleString()}`;

        professionalResponse(sock, chat, createCard('DEPOSITO EXITOSO', content, '', contextStr), [sender], { quoted: m }).catch(() => { });
    }
};
