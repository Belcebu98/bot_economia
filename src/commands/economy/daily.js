const { getCachedMetadata, getCachedMetadataOnly, getCleanNumber, getDisplayNumber, professionalResponse } = require('../../utils/group');
const { economyCommand, addXP } = require('../../middlewares/economyLimiter');
const { getUser, resolveJid } = require('../../utils/db');
const style = require('../../utils/style');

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

                let b = `🎉 ¡Recompensa Diaria Recogida!\n\n`;
                b += `💰 Monedas: +${coins} 🪙\n`;
                b += `💳 Billetera Total: ${totalCoins} 🪙`;

                let participants = [];
                if (chat.endsWith('@g.us')) {
                    participants = getCachedMetadataOnly(chat)?.participants || [];
                }

                // Asegurar que realSender esté disponible en este ámbito
                const rSender = require('../../utils/db').resolveJid(m.sender || m.key.participant || m.participant || chat);
                const contextStr = `[ 🎁 Reclamado por: ${getDisplayNumber(rSender, participants)} ]`;

                return style.createCard(`D I A R I O`, b, `Vuelve mañana para más.`, contextStr);
            },
            async (userObj) => {
                // Cálculo de Recompensas
                const coins = 250 + Math.floor(Math.random() * 250); // 250 - 500

                // Agregar a DB
                if (!userObj.economy) userObj.economy = { wallet: 0, bank: 0, gems: 0 };
                userObj.economy.wallet += coins;

                // Actualizar via API segura para persistencia inmediata
                const { updateUser } = require('../../utils/db');
                updateUser(userNum, { economy: userObj.economy });

                return {
                    coins,
                    totalCoins: userObj.economy.wallet
                };
            }
        );

        professionalResponse(sock, chat, finalMsg, [realSender], { quoted: m }).catch(() => { });
    }
};
