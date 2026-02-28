const { getCachedMetadata, getDisplayNumber, professionalResponse } = require('../../utils/group');
const { economyCommand, addXP } = require('../../middlewares/economyLimiter');
const style = require('../../utils/style');

module.exports = {
    name: 'daily',
    aliases: ['diario'],
    description: 'Reclama tu recompensa diaria de monedas y experiencia.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        const { getCleanNumber } = require('../../utils/group');
        const userNum = getCleanNumber(sender);

        // Cargar caché del DB
        const { initStats } = require('../../utils/db');
        const cache = await initStats();

        if (!cache[userNum]) return professionalResponse(sock, chat, '⚠️ Registrando tu cuenta, envía un mensaje normal e inténtalo de nuevo.', [m.sender || m.key.participant || m.participant], {quoted: m});

        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        // Inyección Middleware Economía
        const finalMsg = await economyCommand(
            sock, m, chat,
            cache[userNum],
            'lastDaily',
            24, // 24 Horas
            (result) => {
                const { coins, xpGained, leveledUp, level, totalCoins } = result;

                let b = `🎉 ¡Recompensa Diaria Recogida!\n\n`;
                b += `💰 Monedas: +${coins} 🪙\n`;
                b += `🌟 Experiencia: +${xpGained} XP\n\n`;
                b += `💳 Billetera Total: ${totalCoins} 🪙`;

                if (leveledUp) {
                    b += `\n\n⬆️ ¡Subiste de Nivel! Ahora eres Nivel ${level} 🏆`;
                }

                const { getDisplayNumber } = require('../../utils/group');
                let participants = [];
                if (chat.endsWith('@g.us')) {
                    const { getCachedMetadataOnly } = require('../../utils/group');
                    participants = getCachedMetadataOnly(chat)?.participants || [];
                }
                const contextStr = `[ 🎁 Reclamado por: ${getDisplayNumber(sender, participants)} ]`;

                return style.createCard(`D I A R I O`, b, `Vuelve mañana para más.`, contextStr);
            },
            async (userObj) => {
                // Cálculo de Recompensas
                const coins = 250 + Math.floor(Math.random() * 250); // 250 - 500
                const xp = 50;

                // Agregar a DB
                if (!userObj.economy) userObj.economy = { wallet: 0, bank: 0, gems: 0, xp: 0, level: 1 };
                userObj.economy.wallet += coins;
                const leveledUp = addXP(userObj, xp);

                return {
                    coins,
                    xpGained: xp,
                    leveledUp,
                    level: userObj.economy.level,
                    totalCoins: userObj.economy.wallet
                };
            }
        );

        professionalResponse(sock, chat, finalMsg, [sender], { quoted: m }).catch(() => { });
    }
};
