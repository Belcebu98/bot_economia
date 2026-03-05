const { professionalResponse, getCleanNumber } = require('../../utils/group');
const { getUser } = require('../../utils/db');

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
        const userProfile = getUser(userNum);

        if (!userProfile || !userProfile.economy) return;

        const bank = userProfile.economy.bank;

        if (bank <= 0) {
            return professionalResponse(sock, chat, '❌ No tienes saldo en el banco.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        let amount = args[0].toLowerCase() === 'all' ? bank : parseInt(args[0]);

        if (isNaN(amount) || amount <= 0) {
            return professionalResponse(sock, chat, '❌ Cantidad inválida.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        if (amount > bank) {
            return professionalResponse(sock, chat, `❌ Solo tienes ${bank} 🪙 en el banco.`, [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        // Ejecutar Transacción
        userProfile.economy.bank -= amount;
        userProfile.economy.wallet += amount;

        const { updateUser } = require('../../utils/db');
        updateUser(userNum, { economy: userProfile.economy });

        const { getDisplayNumber } = require('../../utils/group');
        let participants = [];
        if (chat.endsWith('@g.us')) {
            const { getCachedMetadataOnly } = require('../../utils/group');
            participants = getCachedMetadataOnly(chat)?.participants || [];
        }

        const contextStr = `[ 💸 Retiro de: ${getDisplayNumber(sender, participants)} ]`;
        const content = `✅ Has retirado **${amount.toLocaleString()} 🪙** del banco.\n\n💳 Billetera: ${userProfile.economy.wallet.toLocaleString()}\n🏦 Banco: ${userProfile.economy.bank.toLocaleString()}`;
        const { createCard } = require('../../utils/style');

        professionalResponse(sock, chat, createCard('RETIRO EXITOSO', content, '', contextStr), [sender], { quoted: m }).catch(() => { });
    }
};
