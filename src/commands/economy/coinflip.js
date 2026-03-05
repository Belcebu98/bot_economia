const { professionalResponse, getCleanNumber } = require('../../utils/group');
const { economyCommand } = require('../../middlewares/economyLimiter');
const { getUser } = require('../../utils/db');
const style = require('../../utils/style');

module.exports = {
    name: 'coinflip',
    aliases: ['caraocruz', 'cf'],
    description: 'Apueta monedas al lanzamiento de una moneda (cara o cruz).',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        if (args.length < 2) {
            return professionalResponse(sock, chat, '⚠️ Uso: *!coinflip [cara|cruz] [cantidad | all]*', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        const choice = args[0].toLowerCase();
        if (choice !== 'cara' && choice !== 'cruz') {
            return professionalResponse(sock, chat, '⚠️ Elige *cara* o *cruz*.', [m.sender || m.key.participant || m.participant], { quoted: m });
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
            'lastCoinflip',
            0.5, // 30 segundos
            (result) => {
                const { won, coinResult, newWallet, contextStr } = result;
                if (won) {
                    return style.createCard('¡GANASTE!', `🪙 La moneda cayó en **${coinResult.toUpperCase()}**.\n\n📈 +${amount.toLocaleString()} 🪙\n💳 Billetera: ${newWallet.toLocaleString()}`, '', contextStr);
                } else {
                    return style.createCard('PERDISTE', `🪙 La moneda cayó en **${coinResult.toUpperCase()}**.\n\n📉 -${amount.toLocaleString()} 🪙\n💳 Billetera: ${newWallet.toLocaleString()}`, '', contextStr);
                }
            },
            async (userObj) => {
                const coinResult = Math.random() >= 0.5 ? 'cara' : 'cruz';
                const won = choice === coinResult;

                const { getDisplayNumber } = require('../../utils/group');
                let participants = [];
                if (chat.endsWith('@g.us')) {
                    const { getCachedMetadataOnly } = require('../../utils/group');
                    participants = getCachedMetadataOnly(chat)?.participants || [];
                }

                const contextStr = `[ 🎲 Jugador: ${getDisplayNumber(sender, participants)} ]`;

                if (won) {
                    userObj.economy.wallet += amount;
                } else {
                    userObj.economy.wallet -= amount;
                }

                const { updateUser } = require('../../utils/db');
                updateUser(userNum, { economy: userObj.economy });

                return { won, coinResult, newWallet: userObj.economy.wallet, contextStr };
            }
        );

        professionalResponse(sock, chat, finalMsg, [sender], { quoted: m }).catch(() => { });
    }
};
