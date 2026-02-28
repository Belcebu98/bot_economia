const { getCachedMetadata, getDisplayNumber, professionalResponse } = require('../../utils/group');
const { economyCommand, addXP } = require('../../middlewares/economyLimiter');
const style = require('../../utils/style');

module.exports = {
    name: 'weekly',
    aliases: ['semanal'],
    description: 'Reclama tu botín semanal. ¡Gemas aseguradas!',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        const { getCleanNumber } = require('../../utils/group');
        const userNum = getCleanNumber(sender);

        const { initStats } = require('../../utils/db');
        const cache = await initStats();

        if (!cache[userNum]) return professionalResponse(sock, chat, '⚠️ Registrando tu cuenta, por favor envía otro mensaje primero.', [m.sender || m.key.participant || m.participant], {quoted: m});

        const finalMsg = await economyCommand(
            sock, m, chat,
            cache[userNum],
            'lastWeekly',
            168, // 168 Horas = 7 Días
            (result) => {
                const { coins, gems, xpGained, leveledUp, level } = result;

                let b = `🎉 ¡Caja Semanal Extraída!\n\n`;
                b += `💰 Monedas: +${coins} 🪙\n`;
                b += `💎 Gemas: +${gems} 💎\n`;
                b += `🌟 Experiencia: +${xpGained} XP\n`;

                if (leveledUp) {
                    b += `\n⬆️ ¡Subiste de Nivel! Ahora eres Nivel ${level} 🏆`;
                }

                const { getDisplayNumber } = require('../../utils/group');
                let participants = [];
                if (chat.endsWith('@g.us')) {
                    const { getCachedMetadataOnly } = require('../../utils/group');
                    participants = getCachedMetadataOnly(chat)?.participants || [];
                }

                return style.createCard(`S E M A N A L`, b, `Nos vemos la semana que viene.`);
            },
            async (userObj) => {
                const coins = 1500 + Math.floor(Math.random() * 1000); // 1500 - 2500
                const gems = 1 + Math.floor(Math.random() * 3); // 1 - 3 Gemas garantizadas
                const xp = 250;

                if (!userObj.economy) userObj.economy = { wallet: 0, bank: 0, gems: 0, xp: 0, level: 1 };

                userObj.economy.wallet += coins;
                userObj.economy.gems += gems;
                const leveledUp = addXP(userObj, xp);

                return {
                    coins,
                    gems,
                    xpGained: xp,
                    leveledUp,
                    level: userObj.economy.level
                };
            }
        );

        professionalResponse(sock, chat, finalMsg, [sender], { quoted: m }).catch(() => { });
    }
};
