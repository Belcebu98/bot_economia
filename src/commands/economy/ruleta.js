const { professionalResponse, getCleanNumber } = require('../../utils/group');
const { economyCommand } = require('../../middlewares/economyLimiter');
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

        const finalMsg = await economyCommand(
            sock, m, chat,
            userProfile,
            'lastRuleta',
            0.5, // 30 segundos
            (result) => {
                const { won, roll, colorEmoji, winnings, newWallet } = result;
                if (won) {
                    return style.createCard('¡BINGO EN LA RULETA!', `🎰 La bola cayó en **${roll} ${colorEmoji}**.\n\n📈 GANASTE: +${winnings.toLocaleString()} 🪙\n💳 Billetera: ${newWallet.toLocaleString()}`);
                } else {
                    return style.createCard('BANCARROTA', `🎰 La bola cayó en **${roll} ${colorEmoji}**.\n\n📉 PERDISTE: -${amount.toLocaleString()} 🪙\n💳 Billetera: ${newWallet.toLocaleString()}`);
                }
            },
            async (userObj) => {
                const roll = Math.floor(Math.random() * 37);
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
                let winnings = 0;

                if (won) {
                    winnings = amount * multiplier;
                    userObj.economy.wallet += (winnings - amount);
                } else {
                    userObj.economy.wallet -= amount;
                }

                const { updateUser } = require('../../utils/db');
                updateUser(userNum, { economy: userObj.economy });

                return { won, roll, colorEmoji, winnings, newWallet: userObj.economy.wallet };
            }
        );

        professionalResponse(sock, chat, finalMsg, [sender], { quoted: m }).catch(() => { });
    }
};
