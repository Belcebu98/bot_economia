const { professionalResponse, getCleanNumber } = require('../../utils/group');
const { getUser } = require('../../utils/db');
const { createCard } = require('../../utils/style');
const { getUserEconomy, parseAmount, executeTransactionSafe, getContextInfo } = require('../../utils/economy');

module.exports = {
    name: 'deposit',
    aliases: ['dep', 'depositar', 'd'],
    description: 'Deposita monedas de tu billetera al banco.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        if (args.length === 0) {
            return professionalResponse(sock, m, '♢ Uso: *!dep [cantidad | all]*', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        const userNum = sender; // Usar ID completo (JID o LID)
        const userProfile = getUserEconomy(userNum);

        if (!userProfile) return;

        const wallet = userProfile.economy.wallet;

        if (wallet <= 0) {
            return professionalResponse(sock, m, '✯ Tu billetera está vacía.', [sender], { quoted: m });
        }

        const amount = parseAmount(args[0], wallet);

        if (amount === null) {
            return professionalResponse(sock, m, '✯ Cantidad inválida.', [sender], { quoted: m });
        }

        if (amount > wallet) {
            return professionalResponse(sock, m, `✯ Solo tienes ${wallet}€ en la cartera.`, [sender], { quoted: m });
        }

        const newEconomy = await executeTransactionSafe(userNum, { wallet: -amount, bank: amount });

        const { displayName, participants } = getContextInfo(sender, chat);
        const content = `✯ Depositaste *${amount.toLocaleString()}€*.\n` +
            `✯ Cartera: *${newEconomy.wallet.toLocaleString()}€*\n` +
            `✯ Banco: *${newEconomy.bank.toLocaleString()}€*`;

        professionalResponse(sock, m, createCard('DEPÓSITO EXITOSO', content), [sender], { quoted: m }).catch(() => { });
    }
};
