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
            return professionalResponse(sock, chat, '⚠️ Uso: *!ruleta [rojo|negro|verde|0-36] [cantidad]*', [sender], { quoted: m, instant: true });
        }

        const betType = args[0].toLowerCase();
        const userNum = getCleanNumber(sender);
        const userProfile = getUserEconomy(userNum);

        if (!userProfile || !userProfile.economy) return;
        const wallet = userProfile.economy.wallet;
        const amount = parseAmount(args[1], wallet);

        if (amount === null || amount <= 0 || amount > wallet) {
            return professionalResponse(sock, chat, `❌ Saldo insuficiente o cantidad inválida (${wallet.toLocaleString()} 🪙).`, [sender], { quoted: m, instant: true });
        }

        // --- 🎡 LÓGICA DE RULETA REAL (EUROPEA) ---
        const roll = Math.floor(Math.random() * 37); // 0 - 36

        // Mapeo de Colores Real
        const redNumbers = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
        const resultColor = roll === 0 ? 'verde' : (redNumbers.includes(roll) ? 'rojo' : 'negro');
        const colorEmoji = resultColor === 'verde' ? '🟩' : resultColor === 'rojo' ? '🟥' : '⬛';

        // Determinar si Ganó
        let won = false;
        let multiplier = 0;

        if (!isNaN(betType)) {
            // Apuesta a Número Directo
            const betNum = parseInt(betType);
            if (betNum >= 0 && betNum <= 36) {
                won = (betNum === roll);
                multiplier = 36;
            }
        } else {
            // Apuesta a Color
            const validColors = { 'rojo': 'rojo', 'red': 'rojo', 'negro': 'negro', 'black': 'negro', 'verde': 'verde', 'green': 'verde' };
            const mappedColor = validColors[betType];
            if (mappedColor) {
                won = (mappedColor === resultColor);
                multiplier = (mappedColor === 'verde') ? 36 : 2;
            }
        }

        if (multiplier === 0) {
            return professionalResponse(sock, chat, '⚠️ Apuesta inválida. Usa un color (*rojo, negro, verde*) o un número (*0-36*).', [sender], { quoted: m, instant: true });
        }

        // --- � PROCESAMIENTO DE TRANSACCIÓN ---
        let earnings = 0;
        let finalEconomy;

        if (won) {
            earnings = amount * multiplier;
            finalEconomy = await executeTransactionSafe(userNum, { wallet: earnings - amount });
        } else {
            finalEconomy = await executeTransactionSafe(userNum, { wallet: -amount });
        }

        // --- ✨ RENDERIZADO v7 COMPACT ---
        const cardTitle = won ? '¡BINGO EN LA RULETA!' : 'BANCARROTA';
        const details = `Apuesta: ${amount.toLocaleString()} 🪙\n` +
            `Resultado: ${roll} ${colorEmoji}\n` +
            `${won ? 'Ganaste' : 'Perdiste'}: ${won ? '+' + earnings.toLocaleString() : '-' + amount.toLocaleString()} 🪙\n` +
            `Billetera: ${finalEconomy.wallet.toLocaleString()} 🪙`;

        professionalResponse(sock, chat, style.createCard(cardTitle, details), [sender], { quoted: m, instant: true }).catch(() => { });
    }
};
