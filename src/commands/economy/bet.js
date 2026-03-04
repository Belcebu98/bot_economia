const { professionalResponse, getCleanNumber } = require('../../utils/group');
const { getUser } = require('../../utils/db');
const style = require('../../utils/style');

module.exports = {
    name: 'bet',
    aliases: ['apostar', 'dados'],
    description: 'Apueta monedas. 50% de probabilidad de ganar.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        if (args.length === 0) {
            return professionalResponse(sock, chat, '⚠️ Uso: *!bet [cantidad | all]*', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        const userNum = getCleanNumber(sender);
        const userProfile = getUser(userNum);

        if (!userProfile || !userProfile.economy) return;
        const wallet = userProfile.economy.wallet;

        if (wallet <= 0) {
            return professionalResponse(sock, chat, '❌ Estás arruinado. Trabaja o usa !daily.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        let amount = args[0].toLowerCase() === 'all' ? wallet : parseInt(args[0]);

        if (isNaN(amount) || amount <= 0) {
            return professionalResponse(sock, chat, '❌ Cantidad inválida.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        if (amount > wallet) {
            return professionalResponse(sock, chat, `❌ Solo tienes ${wallet} 🪙 para apostar.`, [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        // LÓGICA DE APUESTA (50% de probabilidad)
        const won = Math.random() >= 0.5;

        if (won) {
            userProfile.economy.wallet += amount; // Gana el doble de lo apostado (devuelve apuesta + premio)
            global.db.users[userNum] = userProfile;
            professionalResponse(sock, chat, style.createCard('¡GANASTE!', `🎲 Tiraste los dados y doblaste tu apuesta.\n\n📈 +${amount.toLocaleString()} 🪙\n💳 Nuevo Saldo: ${userProfile.economy.wallet.toLocaleString()}`), [sender], { quoted: m }).catch(() => { });
        } else {
            userProfile.economy.wallet -= amount; // Pierde la apuesta
            global.db.users[userNum] = userProfile;
            professionalResponse(sock, chat, style.createCard('PERDISTE', `🎲 Te salió un 1 en los dados tirados contra el bot.\n\n📉 -${amount.toLocaleString()} 🪙\n💳 Nuevo Saldo: ${userProfile.economy.wallet.toLocaleString()}`), [sender], { quoted: m }).catch(() => { });
        }
    }
};
