const { getCachedMetadata, getCleanNumber, getDisplayNumber, professionalResponse, resolveIdentity } = require('../../utils/group');
const { economyCommand } = require('../../middlewares/economyLimiter');
const { getUser } = require('../../utils/db');
const style = require('../../utils/style');
const { executeTransactionSafe } = require('../../utils/economy');

const CRIMES = [
    { text: "Hackeaste los servidores de un casino online y extrajiste *{M}€*", min: 30000, max: 70000, prob: 0.7 },
    { text: "Robaste un cargamento de consolas de última generación y las vendiste por *{M}€*", min: 25000, max: 55000, prob: 0.65 },
    { text: "Le quitaste el bocadillo a un niño rico y tenía *{M}€* dentro", min: 10000, max: 25000, prob: 0.85 },
    { text: "Asaltaste un banco con una pistola de agua y conseguiste *{M}€*", min: 100000, max: 250000, prob: 0.45 },
    { text: "Vendiste criptomonedas falsas a un gurú de internet por *{M}€*", min: 40000, max: 90000, prob: 0.55 },
    { text: "Secuestraste el patito de goma de un millonario. El rescate fue de *{M}€*", min: 50000, max: 120000, prob: 0.5 },
    { text: "Robaste la receta secreta de la Burger King y la vendiste a un kebab por *{M}€*", min: 35000, max: 80000, prob: 0.6 },
    { text: "Estafaste a una vidente prometiéndole un curso para ver el futuro. Ganaste *{M}€*", min: 15000, max: 45000, prob: 0.8 },
    { text: "Vaciaste la fuente de los deseos de un centro comercial. Recolectaste *{M}€*", min: 5000, max: 15000, prob: 0.9 },
    { text: "Te pillaron intentando robar una joyería y tuviste que pagar una multa de *{M}€*", min: 0, max: 0, prob: -0.3 }
];

module.exports = {
    name: 'crime',
    aliases: ['crimen'],
    description: 'Comete un crimen para ganar (o perder) monedas cada 5 minutos.',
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
            'lastCrime',
            3, // 3 Minutos de cooldown
            (result) => {
                const { fail, frase, coins, totalCoins } = result;
                let b = `✯ ${frase.replace('{M}', `${coins.toLocaleString()}`)}\n`;
                b += `✯ Cartera: *${totalCoins.toLocaleString()}€*`;

                return style.createCard(fail ? 'FRACASO' : 'CRIMEN EXITOSO', b);
            },
            async (userObj) => {
                const randomCrime = CRIMES[Math.floor(Math.random() * CRIMES.length)];
                const success = Math.random() < Math.abs(randomCrime.prob);
                const isFine = randomCrime.prob < 0;

                let coins = Math.floor(Math.random() * (randomCrime.max - randomCrime.min + 1)) + randomCrime.min;
                let fail = false;
                let frase = randomCrime.text;

                if (isFine || !success) {
                    // Fracaso o Multa
                    fail = true;
                    if (!isFine) {
                        frase = " Intentaste un atraco pero resbalaste con una cáscara de plátano. Perdiste {M} € en la huida.";
                        coins = Math.floor(coins / 2);
                    }

                    // Suerte extra: posibilidad de recuperar y convertir fracaso en éxito parcial
                    if (Math.random() < 0.35) {
                        fail = false;
                        coins = Math.floor(coins * 0.7);
                        frase = " Escapaste por los pelos y aun así conseguiste botín de {M} €";
                        const newEconomy = await executeTransactionSafe(userNum, { wallet: coins });
                        userObj.economy = newEconomy;
                    } else {
                        // Penalty: 10-20% del wallet
                        const wallet = userObj.economy.wallet || 0;
                        const penaltyPercent = 0.10 + (Math.random() * 0.10);
                        const penalty = Math.floor(wallet * penaltyPercent);
                        const finalPenalty = Math.max(penalty, 100); // Mínimo 100
                        const newEconomy = finalPenalty > 0
                            ? await executeTransactionSafe(userNum, { wallet: -finalPenalty })
                            : userObj.economy;
                        userObj.economy = newEconomy;
                        coins = finalPenalty;
                    }
                } else {
                    // Éxito
                    const newEconomy = await executeTransactionSafe(userNum, { wallet: coins });
                    userObj.economy = newEconomy;
                }

                return {
                    coins,
                    frase,
                    totalCoins: userObj.economy.wallet,
                    fail
                };
            }
        );

        professionalResponse(sock, m, finalMsg, [realSender], { quoted: m, instant: true }).catch(() => { });
    }
};
