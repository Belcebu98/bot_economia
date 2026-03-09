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
                const { coins, totalCoins, streak } = result;

                let b = `Recompensa: +${coins.toLocaleString()} 🪙\n`;
                b += `Racha: ${streak} días 🔥\n`;
                b += `Saldo Total: ${totalCoins.toLocaleString()} 🪙`;

                return style.createCard('Daily Bonus', b);
            },
            async (userObj) => {
                const now = Date.now();
                const lastDaily = userObj.cooldowns?.lastDaily ? new Date(userObj.cooldowns.lastDaily).getTime() : 0;

                let streak = userObj.cooldowns?.dailyStreak || 0;
                const diff = now - lastDaily;
                const dayMs = 24 * 60 * 60 * 1000;

                // Si han pasado más de 48 horas, reset de racha
                if (diff > (dayMs * 2)) {
                    streak = 1;
                } else {
                    streak++;
                }

                const base = 30000;
                const bonus = (streak - 1) * 5000;
                const totalReward = base + bonus;

                const newEconomy = await executeTransactionSafe(userNum, { wallet: totalReward });

                // Guardar racha en el objeto de usuario (persiste vía economyCommand)
                if (!userObj.cooldowns) userObj.cooldowns = {};
                userObj.cooldowns.dailyStreak = streak;

                return {
                    coins: totalReward,
                    streak,
                    totalCoins: newEconomy.wallet
                };
            }
        );

        professionalResponse(sock, chat, finalMsg, [realSender], { quoted: m }).catch(() => { });
    }
};
