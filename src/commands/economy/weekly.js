const { getCachedMetadata, getDisplayNumber, professionalResponse } = require('../../utils/group');
const { economyCommand } = require('../../middlewares/economyLimiter');
const { getUser } = require('../../utils/db');
const style = require('../../utils/style');
const { executeTransactionSafe } = require('../../utils/economy');

module.exports = {
    name: 'weekly',
    aliases: ['semanal'],
    description: 'Reclama tu botín semanal. ¡Gemas aseguradas!',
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
        const userNum = getCleanNumber(realSender);
        const userProfile = getUser(userNum);

        if (!userProfile) return professionalResponse(sock, chat, '⚠️ Registrando tu cuenta, por favor envía otro mensaje primero.', [realSender], { quoted: m });

        const finalMsg = await economyCommand(
            sock, m, chat,
            userProfile,
            'lastWeekly',
            10080, // 168 Horas = 10080 Minutos
            (result) => {
                const { coins, gems, streak } = result;

                let b = `Monedas: +${coins.toLocaleString()} 🪙\n`;
                b += `Gemas: +${gems} 💎\n`;
                b += `Racha: ${streak} semanas 🔥`;

                return style.createCard(`S E M A N A L`, b);
            },
            async (userObj) => {
                const now = Date.now();
                const lastWeekly = userObj.cooldowns?.lastWeekly ? new Date(userObj.cooldowns.lastWeekly).getTime() : 0;

                let streak = userObj.cooldowns?.weeklyStreak || 0;
                const diff = now - lastWeekly;
                const weekMs = 7 * 24 * 60 * 60 * 1000;

                // Si han pasado más de 14 días (2 semanas), reset de racha
                if (diff > (weekMs * 2)) {
                    streak = 1;
                } else {
                    streak++;
                }

                const base = 125000;
                const bonus = (streak - 1) * 25000;
                const totalReward = base + bonus;
                const gems = 1 + Math.floor(Math.random() * 3);

                await executeTransactionSafe(userNum, { wallet: totalReward, gems });

                // Guardar racha
                if (!userObj.cooldowns) userObj.cooldowns = {};
                userObj.cooldowns.weeklyStreak = streak;

                return {
                    coins: totalReward,
                    gems,
                    streak
                };
            }
        );

        professionalResponse(sock, chat, finalMsg, [realSender], { quoted: m }).catch(() => { });
    }
};
