const { professionalResponse, getCleanNumber } = require('../../utils/group');
const { getUser } = require('../../utils/db');
const style = require('../../utils/style');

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
        const userProfile = getUser(userNum);

        if (!userProfile || !userProfile.economy) return;
        const wallet = userProfile.economy.wallet;

        let amount = args[1].toLowerCase() === 'all' ? wallet : parseInt(args[1]);

        if (isNaN(amount) || amount <= 0 || amount > wallet) {
            return professionalResponse(sock, chat, `❌ Cantidad inválida o superior a tu saldo actual (${wallet} 🪙).`, [m.sender || m.key.participant || m.participant], { quoted: m, instant: true });
        }

        const winChance = 0.60;
        const won = Math.random() < winChance;
        const coinResult = won ? choice : (choice === 'cara' ? 'cruz' : 'cara');

        const { getDisplayNumber } = require('../../utils/group');
        let participants = [];
        if (chat.endsWith('@g.us')) {
            const { getCachedMetadataOnly } = require('../../utils/group');
            participants = getCachedMetadataOnly(chat)?.participants || [];
        }

        const contextStr = `[ 🎲 Jugador: ${getDisplayNumber(sender, participants)} ]`;

        if (won) {
            userProfile.economy.wallet += amount;
        } else {
            userProfile.economy.wallet -= amount;
        }

        const { updateUser } = require('../../utils/db');
        updateUser(userNum, { economy: userProfile.economy });

        if (won) {
            professionalResponse(sock, chat, style.createCard('¡GANASTE!', `🪙 La moneda cayó en **${coinResult.toUpperCase()}**.\n\n📈 +${amount.toLocaleString()} 🪙\n💳 Billetera: ${userProfile.economy.wallet.toLocaleString()}`, '', contextStr), [sender], { quoted: m, instant: true }).catch(() => { });
        } else {
            professionalResponse(sock, chat, style.createCard('PERDISTE', `🪙 La moneda cayó en **${coinResult.toUpperCase()}**.\n\n📉 -${amount.toLocaleString()} 🪙\n💳 Billetera: ${userProfile.economy.wallet.toLocaleString()}`, '', contextStr), [sender], { quoted: m, instant: true }).catch(() => { });
        }
    }
};
