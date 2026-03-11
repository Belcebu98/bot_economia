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
            return professionalResponse(sock, m, '♢ Uso: *!coinflip [cara|cruz] [cantidad | all]*', [m.sender || m.key.participant || m.participant], { quoted: m, instant: true });
        }

        const choice = args[0].toLowerCase();
        if (choice !== 'cara' && choice !== 'cruz') {
            return professionalResponse(sock, m, '♢ Elige *cara* o *cruz*.', [m.sender || m.key.participant || m.participant], { quoted: m, instant: true });
        }

        const userNum = sender; // Usar ID completo (JID o LID)
        const userProfile = getUserEconomy(userNum);

        if (!userProfile || !userProfile.economy) return;
        const wallet = userProfile.economy.wallet;

        const amount = parseAmount(args[1], wallet);

        if (amount === null || amount > wallet) {
            return professionalResponse(sock, m, `♢ Cantidad inválida o superior a tu saldo actual (${wallet} €).`, [m.sender || m.key.participant || m.participant], { quoted: m, instant: true });
        }

        const winChance = 0.60;
        const won = Math.random() < winChance;
        const coinResult = won ? choice : (choice === 'cara' ? 'cruz' : 'cara');

        const { displayName } = getContextInfo(sender, chat);

        let newEconomy;

        if (won) {
            newEconomy = await executeTransactionSafe(userNum, { wallet: amount });
        } else {
            newEconomy = await executeTransactionSafe(userNum, { wallet: -amount });
        }

        if (won) {
            let b = `✯ La moneda cayó en *${coinResult.toUpperCase()}*. Has ganado *${amount.toLocaleString()}€*\n`;
            b += `✯ Cartera: *${newEconomy.wallet.toLocaleString()}€*`;
            professionalResponse(sock, m, style.createCard('¡GANASTE!', b), [sender], { quoted: m, instant: true }).catch(() => { });
        } else {
            let b = `✯ La moneda cayó en *${coinResult.toUpperCase()}*. Has perdido *${amount.toLocaleString()}€*\n`;
            b += `✯ Cartera: *${newEconomy.wallet.toLocaleString()}€*`;
            professionalResponse(sock, m, style.createCard('PERDISTE', b), [sender], { quoted: m, instant: true }).catch(() => { });
        }
    }
};
