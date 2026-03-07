const { getCachedMetadata, getDisplayNumber, professionalResponse, resolveIdentity, getCleanNumber } = require('../../utils/group');
const { economyCommand } = require('../../middlewares/economyLimiter');
const { getUser } = require('../../utils/db');
const style = require('../../utils/style');
const { executeTransactionSafe } = require('../../utils/economy');

const ESCENARIOS = [
    "Te pusiste una falda corta y saliste a la esquina. Ganaste {M} 🪙",
    "Un empresario te pagó {M} 🪙 por una 'reunión privada'.",
    "Hiciste un directo en Twitch con escote y te donaron {M} 🪙",
    "Vendiste tus calcetines usados por internet. Sacaste {M} 🪙",
    "Acompañaste a un sugar daddy a cenar y te regaló {M} 🪙",
    "Tu OnlyFans tuvo éxito hoy. Ganaste {M} 🪙",
    "Bailaste en un club nocturno y las propinas sumaron {M} 🪙",
    "Un desconocido te envió {M} 🪙 por una foto de tus pies."
];

module.exports = {
    name: 'slut',
    description: 'Trabaja de forma... alternativa para ganar monedas.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const realSender = resolveIdentity(sender, participants);

        const userNum = getCleanNumber(realSender);
        const userProfile = getUser(userNum);

        if (!userProfile) return;

        const finalMsg = await economyCommand(
            sock, m, chat,
            userProfile,
            'lastSlut',
            10, // 10 Minutos
            (result) => {
                const { coins, frase, totalCoins } = result;
                const b = `🍓 ${frase.replace('{M}', coins)}\n\n💳 Billetera Total: ${totalCoins.toLocaleString()} 🪙`;
                const contextStr = `[ 🍓 Trabajador/a: ${getDisplayNumber(realSender, participants)} ]`;

                return style.createCard(`S L U T`, b, `Vuelve en 10 minutos.`, contextStr);
            },
            async (userObj) => {
                const coins = 200 + Math.floor(Math.random() * 300); // 200 - 500
                const fraseObj = ESCENARIOS[Math.floor(Math.random() * ESCENARIOS.length)];

                const newEconomy = await executeTransactionSafe(userNum, { wallet: coins });

                return {
                    coins,
                    frase: fraseObj,
                    totalCoins: newEconomy.wallet
                };
            }
        );

        professionalResponse(sock, chat, finalMsg, [realSender], { quoted: m, instant: true }).catch(() => { });
    }
};
