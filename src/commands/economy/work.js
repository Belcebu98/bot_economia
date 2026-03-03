const { getCachedMetadataOnly, getCleanNumber, getDisplayNumber, professionalResponse } = require('../../utils/group');
const { economyCommand, addXP } = require('../../middlewares/economyLimiter');
const { initStats, updateUserStats } = require('../../utils/db');
const style = require('../../utils/style');

const TRABAJOS = [
    "Programaste un sistema bancario en Cobol y lograste {M} 🪙",
    "Paseaste a los perros del Owner y te dio {M} 🪙",
    "Explotaste una vulnerabilidad en un contrato inteligente y robaste {M} 🪙",
    "Vendiste fotos de gatos por internet y sacaste {M} 🪙",
    "Minaste Bitcoin con la tostadora inteligente y ganaste {M} 🪙",
    "Hackeaste el WiFi del vecino para dar clases particulares. Ganaste {M} 🪙",
    "Desarrollaste un mod para GTA V y donaron {M} 🪙",
    "Trabajaste en el McDonald's del metaverso por {M} 🪙",
    "Encontraste un pendrive con {M} 🪙 en formato Crypto."
];

module.exports = {
    name: 'work',
    aliases: ['trabajar', 'currar'],
    description: 'Trabaja cada 4 horas para ganar monedas.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        const { getCleanNumber } = require('../../utils/group');
        const userNum = getCleanNumber(sender);

        const { initStats, updateUserStats } = require('../../utils/db');
        const cache = await initStats();

        // --- 🚀 AUTO-REGISTRO SEGURO ---
        if (!cache[userNum]) {
            await updateUserStats(userNum, false, m.pushName || 'Usuario', null, chat);
        }
        const userProfile = cache[userNum];

        const finalMsg = await economyCommand(
            sock, m, chat,
            userProfile,
            'lastWork',
            4, // 4 Horas de cooldown
            (result) => {
                const { coins, frase, totalCoins } = result;
                let b = `👷 ${frase.replace('{M}', coins)}\n\n`;
                b += `💳 Billetera Total: ${totalCoins} 🪙`;

                const { getDisplayNumber } = require('../../utils/group');
                let participants = [];
                if (chat.endsWith('@g.us')) {
                    const { getCachedMetadataOnly } = require('../../utils/group');
                    participants = getCachedMetadataOnly(chat)?.participants || [];
                }
                const contextStr = `[ 💼 Empleado: ${getDisplayNumber(sender, participants)} ]`;

                return style.createCard(`T R A B A J O`, b, `Vuelve en 4 horas.`, contextStr);
            },
            async (userObj) => {
                const coins = 100 + Math.floor(Math.random() * 200); // 100 - 300
                const xp = 15;

                const fraseObj = TRABAJOS[Math.floor(Math.random() * TRABAJOS.length)];

                if (!userObj.economy) userObj.economy = { wallet: 0, bank: 0, gems: 0, xp: 0, level: 1 };

                userObj.economy.wallet += coins;
                addXP(userObj, xp); // El trabajo da poca XP y no suele avisar nivel

                return {
                    coins,
                    frase: fraseObj,
                    totalCoins: userObj.economy.wallet
                };
            }
        );

        professionalResponse(sock, chat, finalMsg, [sender], { quoted: m }).catch(() => { });
    }
};
