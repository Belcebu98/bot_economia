const { getCachedMetadata, getDisplayNumber, professionalResponse } = require('../../utils/group');
const { economyCommand } = require('../../middlewares/economyLimiter');
const { getUser } = require('../../utils/db');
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
        const userProfile = getUser(userNum);

        if (!userProfile) return professionalResponse(sock, chat, '⚠️ Registrando tu cuenta, por favor envía otro mensaje primero.', [m.sender || m.key.participant || m.participant], { quoted: m });

        const finalMsg = await economyCommand(
            sock, m, chat,
            userProfile,
            'lastWeekly',
            10080, // 168 Horas = 10080 Minutos
            (result) => {
                const { coins, gems } = result;

                let b = `🎉 ¡Caja Semanal Extraída!\n\n`;
                b += `💰 Monedas: +${coins} 🪙\n`;
                b += `💎 Gemas: +${gems} 💎\n`;

                const { getDisplayNumber } = require('../../utils/group');
                let participants = [];
                if (chat.endsWith('@g.us')) {
                    const { getCachedMetadataOnly } = require('../../utils/group');
                    participants = getCachedMetadataOnly(chat)?.participants || [];
                }

                return style.createCard(`S E M A N A L`, b, `Nos vemos la semana que viene.`);
            },
            async (userObj) => {
                const coins = 1500 + Math.floor(Math.random() * 1000);
                const gems = 1 + Math.floor(Math.random() * 3);

                if (!userObj.economy) userObj.economy = { wallet: 0, bank: 0, gems: 0 };

                userObj.economy.wallet += coins;
                userObj.economy.gems += gems;
                global.db.users[userNum] = userObj;

                return {
                    coins,
                    gems
                };
            }
        );

        professionalResponse(sock, chat, finalMsg, [sender], { quoted: m }).catch(() => { });
    }
};
