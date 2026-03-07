const { professionalResponse, getCleanNumber } = require('../../utils/group');
const style = require('../../utils/style');
const { getUserEconomy, parseAmount, executeTransactionSafe, getContextInfo } = require('../../utils/economy');

module.exports = {
    name: 'coinflip',
    aliases: ['caraocruz', 'cf'],
    description: 'Apuesta monedas al lanzamiento de una moneda (cara o cruz) con suerte mejorada.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        if (args.length < 2) {
            return professionalResponse(sock, chat, '⚠️ Uso: *!coinflip [cara|cruz] [cantidad | all]*', [m.sender || m.key.participant || m.participant], { quoted: m, instant: true });
        }

        const choice = args[0].toLowerCase();
        if (choice !== 'cara' && choice !== 'cruz') {
            return professionalResponse(sock, chat, '⚠️ Elige *cara* o *cruz*.', [m.sender || m.key.participant || m.participant], { quoted: m, instant: true });
        }

        const userNum = getCleanNumber(sender);
        const userProfile = getUserEconomy(userNum);

        if (!userProfile || !userProfile.economy) return;
        const wallet = userProfile.economy.wallet;

        const amount = parseAmount(args[1], wallet);

        if (amount === null || amount > wallet) {
            return professionalResponse(sock, chat, `❌ Cantidad inválida o superior a tu saldo actual (${wallet} 🪙).`, [m.sender || m.key.participant || m.participant], { quoted: m, instant: true });
        }

        const winChance = 0.60;
        const won = Math.random() < winChance;
        const coinResult = won ? choice : (choice === 'cara' ? 'cruz' : 'cara');

        const { displayName } = getContextInfo(sender, chat);
        const contextStr = `[ 🎲 Jugador: ${displayName} ]`;

        let newEconomy;

        if (won) {
            newEconomy = await executeTransactionSafe(userNum, { wallet: amount });
        } else {
            newEconomy = await executeTransactionSafe(userNum, { wallet: -amount });
        }

        if (won) {
            professionalResponse(sock, chat, style.createCard('¡GANASTE!', `🪙 La moneda cayó en **${coinResult.toUpperCase()}**.\n\n📈 +${amount.toLocaleString()} 🪙\n💳 Billetera: ${newEconomy.wallet.toLocaleString()}`, '', contextStr), [sender], { quoted: m, instant: true }).catch(() => { });
        } else {
            professionalResponse(sock, chat, style.createCard('PERDISTE', `🪙 La moneda cayó en **${coinResult.toUpperCase()}**.\n\n📉 -${amount.toLocaleString()} 🪙\n💳 Billetera: ${newEconomy.wallet.toLocaleString()}`, '', contextStr), [sender], { quoted: m, instant: true }).catch(() => { });
        }
    }
};
