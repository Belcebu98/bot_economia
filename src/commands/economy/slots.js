const { professionalResponse, getCleanNumber } = require('../../utils/group');
const { getUser } = require('../../utils/db');
const style = require('../../utils/style');

const EMOJIS = ['🍒', '🔔', '🍉', '🍋', '💎', '7️⃣'];

module.exports = {
    name: 'slots',
    aliases: ['tragaperras', 'tragamonedas'],
    description: 'Juega a las tragaperras clásicas.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        if (args.length === 0) {
            return professionalResponse(sock, chat, '⚠️ Uso: *!slots [cantidad]*', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        const userNum = getCleanNumber(sender);
        const userProfile = getUser(userNum);

        if (!userProfile || !userProfile.economy) return;
        const wallet = userProfile.economy.wallet;

        let amount = args[0].toLowerCase() === 'all' ? wallet : parseInt(args[0]);

        if (isNaN(amount) || amount <= 0 || amount > wallet) {
            return professionalResponse(sock, chat, `❌ Cantidad inválida o superior a tu saldo actual (${wallet} 🪙).`, [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        // Tirada
        const slot1 = EMOJIS[Math.floor(Math.random() * EMOJIS.length)];
        const slot2 = EMOJIS[Math.floor(Math.random() * EMOJIS.length)];
        const slot3 = EMOJIS[Math.floor(Math.random() * EMOJIS.length)];

        let multiplier = 0;
        let resultMsg = '';

        if (slot1 === slot2 && slot2 === slot3) {
            // Jackpot x3
            if (slot1 === '7️⃣') multiplier = 10;
            else if (slot1 === '💎') multiplier = 5;
            else multiplier = 3;
            resultMsg = '🎉 ¡FULL JACKPOT! 🎉';
        } else if (slot1 === slot2 || slot2 === slot3 || slot1 === slot3) {
            // Mini premio x1.5
            multiplier = 1.5;
            resultMsg = '✨ ¡Doble coincidencia! ✨';
        }

        const won = multiplier > 0;
        let finalCard = `🎰 **SLOTS** 🎰\n\n`;
        finalCard += `[ ${slot1} | ${slot2} | ${slot3} ]\n\n`;

        if (won) {
            const winnings = Math.floor(amount * multiplier);
            userProfile.economy.wallet += (winnings - amount);
            global.db.users[userNum] = userProfile;
            finalCard += `${resultMsg}\n📈 GANAS: +${winnings.toLocaleString()} 🪙\n💳 Billetera: ${userProfile.economy.wallet.toLocaleString()}`;
            professionalResponse(sock, chat, style.createCard('TRAGAPERRAS', finalCard), [sender], { quoted: m }).catch(() => { });
        } else {
            userProfile.economy.wallet -= amount;
            global.db.users[userNum] = userProfile;
            finalCard += `❌ ¡Suerte la próxima vez!\n📉 PIERDES: -${amount.toLocaleString()} 🪙\n💳 Billetera: ${userProfile.economy.wallet.toLocaleString()}`;
            professionalResponse(sock, chat, style.createCard('TRAGAPERRAS', finalCard), [sender], { quoted: m }).catch(() => { });
        }
    }
};
