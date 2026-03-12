const { getCachedMetadata, getDisplayNumber, professionalResponse, resolveIdentity, getCleanNumber } = require('../../utils/group');
const { economyCommand } = require('../../middlewares/economyLimiter');
const { getUser } = require('../../utils/db');
const style = require('../../utils/style');
const { executeTransactionSafe } = require('../../utils/economy');

const ESCENARIOS = [
    "Te pusiste una falda corta y saliste a la esquina. Ganaste *{M}€*",
    "Un empresario te pagó *{M}€* por una 'reunión privada'.",
    "Hiciste un directo en Twitch con escote y te donaron *{M}€*",
    "Vendiste tus calcetines usados por internet. Sacaste *{M}€*",
    "Acompañaste a un sugar daddy a cenar y te regaló *{M}€*",
    "Tu OnlyFans tuvo éxito hoy. Ganaste *{M}€*",
    "Bailaste en un club nocturno y las propinas sumaron *{M}€*",
    "Un desconocido te envió *{M}€* por una foto de tus pies.",
    "Grabaste un ASMR comiendo pepinillos y te donaron *{M}€*",
    "Tuviste una cita con un político y te dio *{M}€* en un sobre.",
    "Leíste el Kamasutra en audio para un fan por *{M}€*",
    "Dejaste que un fetiche de axilas se hiciera realidad por *{M}€*",
    "Un jeque árabe te pagó *{M}€* por pasar una tarde en su yate.",
    "Hiciste de 'novia de alquiler' para una boda y ganaste *{M}€*",
    "Vendiste el agua de tu bañera. Un fan te pagó *{M}€*"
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

        const userNum = realSender; // Usar ID completo (JID o LID)
        const userProfile = getUser(userNum);

        if (!userProfile) return;

        const finalMsg = await economyCommand(
            sock, m, chat,
            userProfile,
            'lastSlut',
            3, // 10 Minutos
            (result) => {
                const { coins, frase, totalCoins } = result;
                let b = `✯ ${frase.replace('{M}', `${coins.toLocaleString()}`)}\n`;
                b += `✯ Cartera: *${totalCoins.toLocaleString()}€*`;

                return style.createCard('SLUT', b);
            },
            async (userObj) => {
                const coins = 15000 + Math.floor(Math.random() * 15000); // 15,000 - 30,000
                const fraseObj = ESCENARIOS[Math.floor(Math.random() * ESCENARIOS.length)];

                const newEconomy = await executeTransactionSafe(userNum, { wallet: coins });

                return {
                    coins,
                    frase: fraseObj,
                    totalCoins: newEconomy.wallet
                };
            }
        );

        professionalResponse(sock, m, finalMsg, [realSender], { quoted: m, instant: true }).catch(() => { });
    }
};
