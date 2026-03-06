const { professionalResponse, getCleanNumber } = require('../../utils/group');
const { getUser } = require('../../utils/db');
const style = require('../../utils/style');

module.exports = {
    name: 'ruleta',
    aliases: ['roulette', 'rl'],
    description: 'Apuesta a un color en la ruleta con probabilidad de acierto mejorada.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        if (args.length < 2) {
            return professionalResponse(sock, chat, '⚠️ Uso: *!ruleta [rojo|negro|verde] [cantidad | all]*', [m.sender || m.key.participant || m.participant], { quoted: m, instant: true });
        }

        let color = args[0].toLowerCase();

        // Soporte bilingüe
        const colorMap = {
            'red': 'rojo',
            'black': 'negro',
            'green': 'verde'
        };
        if (colorMap[color]) color = colorMap[color];

        if (!['rojo', 'negro', 'verde'].includes(color)) {
            return professionalResponse(sock, chat, '⚠️ Colores válidos: *rojo (red)*, *negro (black)* o *verde (green)*.', [m.sender || m.key.participant || m.participant], { quoted: m, instant: true });
        }

        const userNum = getCleanNumber(sender);
        const userProfile = getUser(userNum);

        if (!userProfile || !userProfile.economy) return;
        const wallet = userProfile.economy.wallet;

        let amount = args[1].toLowerCase() === 'all' ? wallet : parseInt(args[1]);

        if (isNaN(amount) || amount <= 0 || amount > wallet) {
            return professionalResponse(sock, chat, `❌ Cantidad inválida o superior a tu saldo actual (${wallet} 🪙).`, [m.sender || m.key.participant || m.participant], { quoted: m, instant: true });
        }

        const resultColor = (() => {
            const r = Math.random();
            if (color === 'verde') {
                // Verde es más difícil, pero con mejor probabilidad que ruleta real
                if (r < 0.24) return 'verde';
                return Math.random() < 0.5 ? 'rojo' : 'negro';
            }

            // Rojo/Negro: más probabilidad de acierto para experiencia positiva
            if (r < 0.58) return color;
            return color === 'rojo' ? 'negro' : 'rojo';
        })();

        const roll = resultColor === 'verde'
            ? 0
            : (resultColor === 'rojo'
                ? [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36][Math.floor(Math.random() * 18)]
                : [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 27, 29, 31, 33, 35][Math.floor(Math.random() * 18)]);

        // Multiplicadores equilibrados para mantener la economía sana
        const multiplier = resultColor === 'verde' ? 4 : 1.7;

        const won = color === resultColor;
        const colorEmoji = resultColor === 'verde' ? '🟩' : resultColor === 'rojo' ? '🟥' : '⬛';
        let winnings = 0;

        if (won) {
            winnings = Math.floor(amount * multiplier);
            userProfile.economy.wallet += (winnings - amount);
        } else {
            userProfile.economy.wallet -= amount;
        }

        const { updateUser } = require('../../utils/db');
        updateUser(userNum, { economy: userProfile.economy });

        if (won) {
            professionalResponse(sock, chat, style.createCard('¡BINGO EN LA RULETA!', `🎰 La bola cayó en **${roll} ${colorEmoji}**.\n\n📈 GANASTE: +${winnings.toLocaleString()} 🪙\n💳 Billetera: ${userProfile.economy.wallet.toLocaleString()}`), [sender], { quoted: m, instant: true }).catch(() => { });
        } else {
            professionalResponse(sock, chat, style.createCard('BANCARROTA', `🎰 La bola cayó en **${roll} ${colorEmoji}**.\n\n📉 PERDISTE: -${amount.toLocaleString()} 🪙\n💳 Billetera: ${userProfile.economy.wallet.toLocaleString()}`), [sender], { quoted: m, instant: true }).catch(() => { });
        }
    }
};
