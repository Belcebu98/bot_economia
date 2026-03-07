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
            return professionalResponse(sock, chat, '⚠️ Uso: *!with [cantidad | all]*', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        const userNum = getCleanNumber(sender);
        const userProfile = getUserEconomy(userNum);

        if (!userProfile) return;

        const bank = userProfile.economy.bank;

        if (bank <= 0) {
            return professionalResponse(sock, chat, '❌ No tienes saldo en el banco.', [sender], { quoted: m });
        }

        const amount = parseAmount(args[0], bank);

        if (amount === null) {
            return professionalResponse(sock, chat, '❌ Cantidad inválida.', [sender], { quoted: m });
        }

        if (amount > bank) {
            return professionalResponse(sock, chat, `❌ Solo tienes ${bank} 🪙 en el banco.`, [sender], { quoted: m });
        }

        // Transacción atómica via helper
        const newEconomy = await executeTransactionSafe(userNum, { wallet: amount, bank: -amount });

        const { displayName, participants } = getContextInfo(sender, chat);
        const contextStr = `[ 💸 Retiro de: ${displayName} ]`;
        const content = `✅ Has retirado **${amount.toLocaleString()} 🪙** del banco.\n\n💳 Billetera: ${newEconomy.wallet.toLocaleString()}\n🏦 Banco: ${newEconomy.bank.toLocaleString()}`;

        professionalResponse(sock, chat, createCard('RETIRO EXITOSO', content, '', contextStr), [sender], { quoted: m }).catch(() => { });
    }
};
