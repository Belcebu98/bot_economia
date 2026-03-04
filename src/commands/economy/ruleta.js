const { professionalResponse, getCleanNumber } = require('../../utils/group');
const { getUser } = require('../../utils/db');
const style = require('../../utils/style');

module.exports = {
    name: 'ruleta',
    aliases: ['roulette', 'rl'],
    description: 'Apueta a un color en la ruleta (rojo, negro, verde).',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        if (args.length < 2) {
            return professionalResponse(sock, chat, '⚠️ Uso: *!ruleta [rojo|negro|verde] [cantidad | all]*', [m.sender || m.key.participant || m.participant], { quoted: m });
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
            return professionalResponse(sock, chat, '⚠️ Colores válidos: *rojo (red)*, *negro (black)* o *verde (green)*.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        const userNum = getCleanNumber(sender);
        const userProfile = getUser(userNum);

        if (!userProfile || !userProfile.economy) return;
        const wallet = userProfile.economy.wallet;

        let amount = args[1].toLowerCase() === 'all' ? wallet : parseInt(args[1]);

        if (isNaN(amount) || amount <= 0 || amount > wallet) {
            return professionalResponse(sock, chat, `❌ Cantidad inválida o superior a tu saldo actual (${wallet} 🪙).`, [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        // Matemáticas Ruleta: 18 Rojos (48.6%), 18 Negros (48.6%), 1 Verde (2.8%)
        const roll = Math.floor(Math.random() * 37); // 0 a 36
        let resultColor = '';
        let multiplier = 0;

        if (roll === 0) {
            resultColor = 'verde';
            multiplier = 14;
        } else if (roll % 2 === 0) {
            resultColor = 'rojo';
            multiplier = 2;
        } else {
            resultColor = 'negro';
            multiplier = 2;
        }

        const won = color === resultColor;
        const colorEmoji = resultColor === 'verde' ? '🟩' : resultColor === 'rojo' ? '🟥' : '⬛';

        if (won) {
            const winnings = amount * multiplier;
            // Quitamos la apuesta inicial y damos las ganancias completas
            userProfile.economy.wallet += (winnings - amount);
            global.db.users[userNum] = userProfile;
            professionalResponse(sock, chat, style.createCard('¡BINGO EN LA RULETA!', `🎰 La bola cayó en **${roll} ${colorEmoji}**.\n\n📈 GANASTE: +${winnings.toLocaleString()} 🪙\n💳 Billetera: ${userProfile.economy.wallet.toLocaleString()}`), [sender], { quoted: m }).catch(() => { });
        } else {
            userProfile.economy.wallet -= amount;
            global.db.users[userNum] = userProfile;
            professionalResponse(sock, chat, style.createCard('BANCARROTA', `🎰 La bola cayó en **${roll} ${colorEmoji}**.\n\n📉 PERDISTE: -${amount.toLocaleString()} 🪙\n💳 Billetera: ${userProfile.economy.wallet.toLocaleString()}`), [sender], { quoted: m }).catch(() => { });
        }
    }
};
