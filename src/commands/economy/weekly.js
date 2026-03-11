const { getCachedMetadata, getDisplayNumber, professionalResponse } = require('../../utils/group');
const { economyCommand } = require('../../middlewares/economyLimiter');
const { getUser } = require('../../utils/db');
const style = require('../../utils/style');
const { executeTransactionSafe } = require('../../utils/economy');

module.exports = {
    name: 'weekly',
    aliases: ['semanal'],
    description: 'Reclama tu recompensa semanal.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        // --- 🔎 RESOLUCIÓN DE IDENTIDAD (LID -> PN) ---
        const { resolveJid } = require('../../utils/db');
        let realSender = resolveJid(sender);
        const { getCachedMetadataOnly } = require('../../utils/group');
        const metadata = getCachedMetadataOnly(chat);
        const participants = metadata?.participants || [];

        if (realSender.endsWith('@lid')) {
            const p = participants.find(p => p.lid === realSender || p.id === realSender);
            if (p && p.id.endsWith('@s.whatsapp.net')) realSender = p.id;
        }

        const { getCleanNumber } = require('../../utils/group');
        const userNum = realSender; // Usar ID completo (JID o LID)
        const userProfile = getUser(userNum);

        if (!userProfile) return professionalResponse(sock, m, '♢ Registrando tu cuenta, por favor envía otro mensaje primero.', [realSender], { quoted: m });

        const finalMsg = await economyCommand(
            sock, m, chat,
            userProfile,
            'lastWeekly',
            10080, // 168 Horas = 10080 Minutos
            (result) => {
                const { coins, streak, totalCoins } = result;

                let b = `✯ Recompensa: *+${coins.toLocaleString()}€*\n`;
                b += `✯ Racha: *${streak} semanas*\n`;
                b += `✯ Cartera: *${totalCoins.toLocaleString()}€*`;

                return style.createCard(`RECOMPENSA SEMANAL`, b);
            },
            async (userObj) => {
                const now = Date.now();
                const lastWeekly = userObj.cooldowns?.lastWeekly ? new Date(userObj.cooldowns.lastWeekly).getTime() : 0;

                let streak = userObj.cooldowns?.weeklyStreak || 0;
                const diff = now - lastWeekly;
                const weekMs = 7 * 24 * 60 * 60 * 1000;

                if (diff > (weekMs * 2)) {
                    streak = 1;
                } else {
                    streak++;
                }

                const base = 125000;
                const bonus = (streak - 1) * 25000;
                const totalReward = base + bonus;

                const newEco = await executeTransactionSafe(userNum, { wallet: totalReward });

                if (!userObj.cooldowns) userObj.cooldowns = {};
                userObj.cooldowns.weeklyStreak = streak;

                return {
                    coins: totalReward,
                    streak,
                    totalCoins: newEco.wallet
                };
            }
        );

        professionalResponse(sock, m, finalMsg, [realSender], { quoted: m }).catch(() => { });
    }
};
