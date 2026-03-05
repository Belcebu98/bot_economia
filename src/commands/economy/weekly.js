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
                const { coins, gems } = result;

                let b = `🎉 ¡Caja Semanal Extraída!\n\n`;
                b += `💰 Monedas: +${coins} 🪙\n`;
                b += `💎 Gemas: +${gems} 💎\n`;

                const rSender = require('../../utils/db').resolveJid(m.sender || m.key.participant || m.participant || chat);
                const contextStr = `[ 🎁 Reclamado por: ${getDisplayNumber(rSender, participants)} ]`;
                return style.createCard(`S E M A N A L`, b, `Nos vemos la semana que viene.`, contextStr);
            },
            async (userObj) => {
                const coins = 1500 + Math.floor(Math.random() * 1000);
                const gems = 1 + Math.floor(Math.random() * 3);

                if (!userObj.economy) userObj.economy = { wallet: 0, bank: 0, gems: 0 };
                userObj.economy.wallet += coins;
                userObj.economy.gems += gems;

                const { updateUser } = require('../../utils/db');
                updateUser(userNum, { economy: userObj.economy });

                return {
                    coins,
                    gems
                };
            }
        );

        professionalResponse(sock, chat, finalMsg, [realSender], { quoted: m }).catch(() => { });
    }
};
