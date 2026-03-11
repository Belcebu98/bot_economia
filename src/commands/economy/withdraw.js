const { professionalResponse, getCleanNumber } = require('../../utils/group');
const { getUser } = require('../../utils/db');
const { createCard } = require('../../utils/style');
const { getUserEconomy, parseAmount, executeTransactionSafe, getContextInfo } = require('../../utils/economy');

module.exports = {
    name: 'withdraw',
    aliases: ['with', 'retirar', 'sacar'],
    description: 'Saca monedas del banco a la billetera.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        if (args.length === 0) {
            return professionalResponse(sock, m, '♢ Uso: *!with [cantidad | all]*', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        const userNum = sender; // Usar ID completo (JID o LID)
        const userProfile = getUserEconomy(userNum);

        if (!userProfile) return;

        const bank = userProfile.economy.bank;

        if (bank <= 0) {
            return professionalResponse(sock, m, '♢ No tienes saldo en el banco.', [sender], { quoted: m });
        }

        const amount = parseAmount(args[0], bank);

        if (amount === null) {
            return professionalResponse(sock, m, '♢ Cantidad inválida.', [sender], { quoted: m });
        }

        if (amount > bank) {
            return professionalResponse(sock, m, `♢ Solo tienes *${bank}€* en el banco.`, [sender], { quoted: m });
        }

        // Transacción atómica via helper
        const newEconomy = await executeTransactionSafe(userNum, { wallet: amount, bank: -amount });

        const { displayName, participants } = getContextInfo(sender, chat);
        const content = `✯ Has retirado *${amount.toLocaleString()}€*.\n` +
            `✯ Cartera: *${newEconomy.wallet.toLocaleString()}€*\n` +
            `✯ Banco: *${newEconomy.bank.toLocaleString()}€*`;

        professionalResponse(sock, m, createCard('RETIRO EXITOSO', content), [sender], { quoted: m }).catch(() => { });
    }
};
