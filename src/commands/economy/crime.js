const { getCachedMetadata, getCleanNumber, getDisplayNumber, professionalResponse, resolveIdentity } = require('../../utils/group');
const { economyCommand } = require('../../middlewares/economyLimiter');
const { getUser } = require('../../utils/db');
const style = require('../../utils/style');
const { executeTransactionSafe } = require('../../utils/economy');

const CRIMES = [
    { text: "Hackeaste los servidores de un casino online y extrajiste {M} 🪙", min: 15000, max: 35000, prob: 0.6 },
    { text: "Robaste un cargamento de consolas de última generación y las vendiste por {M} 🪙", min: 12000, max: 28000, prob: 0.55 },
    { text: "Le quitaste el bocadillo a un niño rico y tenía {M} 🪙 dentro", min: 5000, max: 10000, prob: 0.8 },
    { text: "Asaltaste un banco con una pistola de agua y conseguiste {M} 🪙", min: 50000, max: 120000, prob: 0.3 },
    { text: "Vendiste criptomonedas falsas a un gurú de internet por {M} 🪙", min: 20000, max: 45000, prob: 0.45 },
    { text: "Te pillaron intentando robar una joyería y tuviste que pagar una multa de {M} 🪙", min: 10000, max: 25000, prob: -0.4 } // Prob negativa = Fracaso
];

module.exports = {
    name: 'crime',
    aliases: ['crimen', 'robamela', 'robar'],
    description: 'Comete un crimen para ganar (o perder) monedas cada 5 minutos.',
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
            'lastCrime',
            5, // 5 Minutos de cooldown
            (result) => {
                const { fail, frase, coins, totalCoins } = result;
                let b = fail ? `🚔 ${frase.replace('{M}', coins)}\n\n` : `🦹 ${frase.replace('{M}', coins)}\n\n`;
                b += `💳 Billetera Total: ${totalCoins} 🪙`;

                return style.createCard(fail ? `F R A C A S O` : `C R I M E N`, b);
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
                        frase = "Intentaste un atraco pero resbalaste con una cáscara de plátano. Perdiste {M} 🪙 en la huida.";
                        coins = Math.floor(coins / 2);
                    }

                    // Suerte extra: posibilidad de recuperar y convertir fracaso en éxito parcial
                    if (Math.random() < 0.35) {
                        fail = false;
                        coins = Math.floor(coins * 0.7);
                        frase = "Escapaste por los pelos y aun así conseguiste botín de {M} 🪙";
                        const newEconomy = await executeTransactionSafe(userNum, { wallet: coins });
                        userObj.economy = newEconomy;
                    } else {
                        const penalty = Math.min(coins, userObj.economy.wallet || 0);
                        const newEconomy = penalty > 0
                            ? await executeTransactionSafe(userNum, { wallet: -penalty })
                            : userObj.economy;
                        userObj.economy = newEconomy;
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

        professionalResponse(sock, chat, finalMsg, [realSender], { quoted: m, instant: true }).catch(() => { });
    }
};
