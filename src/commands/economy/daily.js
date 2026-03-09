const { getCachedMetadata, getCachedMetadataOnly, getCleanNumber, getDisplayNumber, professionalResponse } = require('../../utils/group');
const { economyCommand } = require('../../middlewares/economyLimiter');
const { getUser, resolveJid } = require('../../utils/db');
const style = require('../../utils/style');
const { executeTransactionSafe } = require('../../utils/economy');

module.exports = {
    name: 'daily',
    aliases: ['diario'],
    description: 'Reclama tu recompensa diaria de monedas y experiencia.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        const realSender = resolveJid(sender);
        const userNum = getCleanNumber(realSender);

        const userProfile = getUser(userNum);
        if (!userProfile) return; // Fallback hardcoded por si acaso

        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        // Inyección Middleware Economía
        const finalMsg = await economyCommand(
            sock, m, chat,
            userProfile,
            'lastDaily',
            1440, // 24 Horas = 1440 Minutos
            (result) => {
                const { coins, totalCoins } = result;

                let b = `Recompensa: +${coins} 🪙\nSaldo Total: ${totalCoins} 🪙`;

                return style.createCard('Daily Bonus', b);
            },
            async (userObj) => {
                // Cálculo de Recompensas
                const coins = 250 + Math.floor(Math.random() * 250); // 250 - 500
                const newEconomy = await executeTransactionSafe(userNum, { wallet: coins });

                return {
                    coins,
                    totalCoins: newEconomy.wallet
                };
            }
        );

        professionalResponse(sock, chat, finalMsg, [realSender], { quoted: m }).catch(() => { });
    }
};
