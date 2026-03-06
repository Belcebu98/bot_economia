const { professionalResponse, getCleanNumber } = require('../../utils/group');
const { getUser } = require('../../utils/db');
const style = require('../../utils/style');

module.exports = {
    name: 'bet',
    aliases: ['apostar', 'dados'],
    description: 'Apuesta monedas con probabilidad de ganar mejorada.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        if (args.length === 0) {
            return professionalResponse(sock, chat, '⚠️ Uso: *!bet [cantidad | all]*', [m.sender || m.key.participant || m.participant], { quoted: m, instant: true });
        }

        const userNum = getCleanNumber(sender);
        const userProfile = getUser(userNum);

        if (!userProfile || !userProfile.economy) return;
        const wallet = userProfile.economy.wallet;

        if (wallet <= 0) {
            return professionalResponse(sock, chat, '❌ Estás arruinado. Trabaja o usa !daily.', [m.sender || m.key.participant || m.participant], { quoted: m, instant: true });
        }

        let amount = args[0].toLowerCase() === 'all' ? wallet : parseInt(args[0]);

        if (isNaN(amount) || amount <= 0) {
            return professionalResponse(sock, chat, '❌ Cantidad inválida.', [m.sender || m.key.participant || m.participant], { quoted: m, instant: true });
        }

        if (amount > wallet) {
            return professionalResponse(sock, chat, `❌ Solo tienes ${wallet} 🪙 para apostar.`, [m.sender || m.key.participant || m.participant], { quoted: m, instant: true });
        }

        const won = Math.random() < 0.60;
        if (won) {
            userProfile.economy.wallet += amount;
        } else {
            userProfile.economy.wallet -= amount;
        }

        const { updateUser } = require('../../utils/db');
        updateUser(userNum, { economy: userProfile.economy });

        if (won) {
            professionalResponse(sock, chat, style.createCard('¡GANASTE!', `🎲 Tiraste los dados y doblaste tu apuesta.\n\n📈 +${amount.toLocaleString()} 🪙\n💳 Nuevo Saldo: ${userProfile.economy.wallet.toLocaleString()}`), [sender], { quoted: m, instant: true }).catch(() => { });
        } else {
            professionalResponse(sock, chat, style.createCard('PERDISTE', `🎲 Te salió un 1 en los dados tirados contra el bot.\n\n📉 -${amount.toLocaleString()} 🪙\n💳 Nuevo Saldo: ${userProfile.economy.wallet.toLocaleString()}`), [sender], { quoted: m, instant: true }).catch(() => { });
        }
    }
};
