const { professionalResponse, getCleanNumber } = require('../../utils/group');
const style = require('../../utils/style');
const { getUserEconomy, parseAmount, executeTransactionSafe } = require('../../utils/economy');

module.exports = {
    name: 'ruleta',
    aliases: ['roulette', 'rl', 'rt'],
    description: 'Apuesta a un color en la ruleta con probabilidad de acierto mejorada.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        if (args.length < 2) {
            return professionalResponse(sock, chat, '♢ Uso: *!ruleta [rojo|negro|verde|1,2,3] [cantidad]*', [sender], { quoted: m, instant: true });
        }

        const rawBet = args[0].toLowerCase();
        const userNum = getCleanNumber(sender);
        const userProfile = getUserEconomy(userNum);

        if (!userProfile || !userProfile.economy) return;
        const wallet = userProfile.economy.wallet;
        const amountPerBet = parseAmount(args[1], wallet);

        if (amountPerBet === null || amountPerBet <= 0) {
            return professionalResponse(sock, chat, `♢ Cantidad inválida por apuesta.`, [sender], { quoted: m, instant: true });
        }

        // --- 🎡 PARSER DE APUESTAS (NÚMEROS O COLORES) ---
        let bets = [];
        let isColorBet = false;
        const validColors = { 'rojo': 'rojo', 'red': 'rojo', 'negro': 'negro', 'black': 'negro', 'verde': 'verde', 'green': 'verde' };

        if (validColors[rawBet]) {
            bets.push(validColors[rawBet]);
            isColorBet = true;
        } else {
            // Intentar parsear como lista de números (1,2,3)
            const parts = rawBet.split(',').map(p => p.trim());
            for (const p of parts) {
                const n = parseInt(p);
                if (!isNaN(n) && n >= 0 && n <= 36) {
                    if (!bets.includes(n)) bets.push(n);
                } else {
                    return professionalResponse(sock, chat, `♢ "${p}" no es un número válido (0-36) o color.`, [sender], { quoted: m, instant: true });
                }
            }
        }

        if (bets.length === 0) {
            return professionalResponse(sock, chat, '♢ Apuesta inválida. Usa colores o números (0-36).', [sender], { quoted: m, instant: true });
        }

        const totalCost = amountPerBet * bets.length;
        if (totalCost > wallet) {
            return professionalResponse(sock, chat, `♢ Saldo insuficiente. El coste total es de *${totalCost.toLocaleString()}€* (Tienes *${wallet.toLocaleString()}€*).`, [sender], { quoted: m, instant: true });
        }

        // --- 🎡 LÓGICA DE GIRO (EUROPEA) ---
        const roll = Math.floor(Math.random() * 37); // 0 - 36
        const redNumbers = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
        const resultColor = roll === 0 ? 'verde' : (redNumbers.includes(roll) ? 'rojo' : 'negro');
        const colorEmoji = resultColor === 'verde' ? '🟢' : resultColor === 'rojo' ? '🟥' : '⬛';

        // Determinar Ganancia
        let won = false;
        let earnings = 0;

        for (const bet of bets) {
            if (isColorBet) {
                if (bet === resultColor) {
                    won = true;
                    earnings += amountPerBet * (bet === 'verde' ? 36 : 2);
                }
            } else {
                if (bet === roll) {
                    won = true;
                    earnings += amountPerBet * 36;
                }
            }
        }

        // --- 💰 PROCESAMIENTO ---
        const finalEconomy = await executeTransactionSafe(userNum, { wallet: earnings - totalCost });

        // --- ✨ RENDER v7 ---
        const cardTitle = won ? '¡BINGO EN LA RULETA!' : 'BANCARROTA';
        const details = `✯ Apuestas: *${bets.join(', ')}*\n` +
            `✯ Coste Total: *${totalCost.toLocaleString()}€*\n` +
            `✯ Resultado: *${roll} ${colorEmoji}*\n` +
            `✯ ${won ? 'Ganaste' : 'Perdiste'}: *${won ? '+' + earnings.toLocaleString() : '-' + totalCost.toLocaleString()}€*\n` +
            `✯ Billetera: *${finalEconomy.wallet.toLocaleString()}€*`;

        professionalResponse(sock, chat, style.createCard(cardTitle, details), [sender], { quoted: m, instant: true }).catch(() => { });
    }
};
