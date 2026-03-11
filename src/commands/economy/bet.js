const { professionalResponse, getCleanNumber } = require('../../utils/group');
const style = require('../../utils/style');
const { getUserEconomy, parseAmount, executeTransactionSafe } = require('../../utils/economy');

module.exports = {
    name: 'bet',
    aliases: ['apostar', 'dados'],
    description: 'Apuesta monedas con probabilidad de ganar mejorada.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        if (args.length === 0) {
            return professionalResponse(sock, m, '♢ Uso: *!bet [cantidad | all]*', [m.sender || m.key.participant || m.participant], { quoted: m, instant: true });
        }

        const userNum = sender; // Usar ID completo (JID o LID)
        const userProfile = getUserEconomy(userNum);

        if (!userProfile || !userProfile.economy) return;
        const wallet = userProfile.economy.wallet;

        if (wallet <= 0) {
            return professionalResponse(sock, m, '♢ Estás arruinado. Trabaja o usa !daily.', [m.sender || m.key.participant || m.participant], { quoted: m, instant: true });
        }

        const amount = parseAmount(args[0], wallet);

        if (amount === null) {
            return professionalResponse(sock, m, '♢ Cantidad inválida.', [m.sender || m.key.participant || m.participant], { quoted: m, instant: true });
        }

        if (amount > wallet) {
            return professionalResponse(sock, m, `♢ Solo tienes ${wallet} € para apostar.`, [m.sender || m.key.participant || m.participant], { quoted: m, instant: true });
        }

        const won = Math.random() < 0.60;
        let newEconomy;
        if (won) {
            newEconomy = await executeTransactionSafe(userNum, { wallet: amount });
        } else {
            newEconomy = await executeTransactionSafe(userNum, { wallet: -amount });
        }

        if (won) {
            let b = `✯ Tiraste los dados y doblaste tu apuesta. Ganaste *${amount.toLocaleString()}€*\n`;
            b += `✯ Cartera: *${newEconomy.wallet.toLocaleString()}€*`;
            professionalResponse(sock, m, style.createCard('¡GANASTE!', b), [sender], { quoted: m, instant: true }).catch(() => { });
        } else {
            let b = `✯ Te salió un 1 en los dados tirados contra el bot. Perdiste *${amount.toLocaleString()}€*\n`;
            b += `✯ Cartera: *${newEconomy.wallet.toLocaleString()}€*`;
            professionalResponse(sock, m, style.createCard('PERDISTE', b), [sender], { quoted: m, instant: true }).catch(() => { });
        }
    }
};
