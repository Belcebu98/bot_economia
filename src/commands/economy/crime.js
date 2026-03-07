const { getCachedMetadataOnly, getCleanNumber, getDisplayNumber, professionalResponse } = require('../../utils/group');
const { economyCommand } = require('../../middlewares/economyLimiter');
const { getUser } = require('../../utils/db');
const style = require('../../utils/style');
const { executeTransactionSafe } = require('../../utils/economy');

const CRIMES = [
    { text: "Hackeaste los servidores de un casino online y extrajiste {M} 🪙", min: 500, max: 1500, prob: 0.6 },
    { text: "Robaste un cargamento de consolas de última generación y las vendiste por {M} 🪙", min: 400, max: 1200, prob: 0.55 },
    { text: "Le quitaste el bocadillo a un niño rico y tenía {M} 🪙 dentro", min: 50, max: 200, prob: 0.8 },
    { text: "Asaltaste un banco con una pistola de agua y conseguiste {M} 🪙", min: 1000, max: 3000, prob: 0.3 },
    { text: "Vendiste criptomonedas falsas a un gurú de internet por {M} 🪙", min: 700, max: 2000, prob: 0.45 },
    { text: "Te pillaron intentando robar una joyería y tuviste que pagar una multa de {M} 🪙", min: 300, max: 800, prob: -0.4 } // Prob negativa = Fracaso
];

module.exports = {
    name: 'crime',
    aliases: ['crimen', 'robamela', 'robar'],
    description: 'Comete un crimen para ganar (o perder) monedas cada 5 minutos.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        // --- 🔎 RESOLUCIÓN DE IDENTIDAD (LID -> PN) ---
        const { resolveJid } = require('../../utils/db');
        let realSender = resolveJid(sender);
        const metadata = getCachedMetadataOnly(chat);
        const participants = metadata?.participants || [];

        if (realSender.endsWith('@lid')) {
            const p = participants.find(p => p.lid === realSender || p.id === realSender);
            if (p && p.id.endsWith('@s.whatsapp.net')) realSender = p.id;
        }

        const userNum = getCleanNumber(realSender);
        const userProfile = getUser(userNum);

        if (!userProfile) return;

        const finalMsg = await economyCommand(
            sock, m, chat,
            userProfile,
            'lastCrime',
            5, // 5 Minutos de cooldown
            (result) => {
                const { coins, frase, totalCoins, fail } = result;

                let b = fail ? `🚔 ${frase.replace('{M}', coins)}\n\n` : `🦹 ${frase.replace('{M}', coins)}\n\n`;
                b += `💳 Billetera Total: ${totalCoins} 🪙`;

                let participants = [];
                if (chat.endsWith('@g.us')) {
                    participants = getCachedMetadataOnly(chat)?.participants || [];
                }
                const rSender = require('../../utils/db').resolveJid(m.sender || m.key.participant || m.participant || chat);
                const contextStr = `[ 🎭 Criminal: ${getDisplayNumber(rSender, participants)} ]`;

                return style.createCard(fail ? `F R A C A S O` : `C R I M E N`, b, `Vuelve en 5 minutos.`, contextStr);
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
