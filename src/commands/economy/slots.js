const { professionalResponse, getCleanNumber } = require('../../utils/group');
const { getUser } = require('../../utils/db');
const style = require('../../utils/style');

const EMOJIS = ['🍒', '🔔', '🍉', '🍋', '💎', '7️⃣'];

module.exports = {
    name: 'slots',
    aliases: ['tragaperras', 'tragamonedas'],
    description: 'Juega a las tragaperras clásicas con suerte mejorada.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        if (args.length === 0) {
            return professionalResponse(sock, chat, '⚠️ Uso: *!slots [cantidad]*', [m.sender || m.key.participant || m.participant], { quoted: m, instant: true });
        }

        const userNum = getCleanNumber(sender);
        const userProfile = getUser(userNum);

        if (!userProfile || !userProfile.economy) return;
        const wallet = userProfile.economy.wallet;

        let amount = args[0].toLowerCase() === 'all' ? wallet : parseInt(args[0]);

        if (isNaN(amount) || amount <= 0 || amount > wallet) {
            return professionalResponse(sock, chat, `❌ Cantidad inválida o superior a tu saldo actual (${wallet} 🪙).`, [m.sender || m.key.participant || m.participant], { quoted: m, instant: true });
        }

        const slot1 = EMOJIS[Math.floor(Math.random() * EMOJIS.length)];
        const slot2 = EMOJIS[Math.floor(Math.random() * EMOJIS.length)];
        const slot3 = EMOJIS[Math.floor(Math.random() * EMOJIS.length)];

        let s1 = slot1;
        let s2 = slot2;
        let s3 = slot3;
        if (s1 !== s2 && s2 !== s3 && s1 !== s3 && Math.random() < 0.25) {
            s3 = Math.random() < 0.5 ? s1 : s2;
        }

        let multiplier = 0;
        let resultMsg = '';

        if (s1 === s2 && s2 === s3) {
            if (s1 === '7️⃣') multiplier = 10;
            else if (s1 === '💎') multiplier = 5;
            else multiplier = 3;
            resultMsg = '🎉 ¡FULL JACKPOT! 🎉';
        } else if (s1 === s2 || s2 === s3 || s1 === s3) {
            multiplier = 1.5;
            resultMsg = '✨ ¡Doble coincidencia! ✨';
        }

        const won = multiplier > 0;
        let finalCard = `🎰 **SLOTS** 🎰\n\n`;
        finalCard += `[ ${s1} | ${s2} | ${s3} ]\n\n`;

        if (won) {
            const winnings = Math.floor(amount * multiplier);
            userProfile.economy.wallet += (winnings - amount);
            finalCard += `${resultMsg}\n📈 GANAS: +${winnings.toLocaleString()} 🪙\n💳 Billetera: ${userProfile.economy.wallet.toLocaleString()}`;
        } else {
            userProfile.economy.wallet -= amount;
            finalCard += `❌ ¡Suerte la próxima vez!\n📉 PIERDES: -${amount.toLocaleString()} 🪙\n💳 Billetera: ${userProfile.economy.wallet.toLocaleString()}`;
        }

        const { updateUser } = require('../../utils/db');
        updateUser(userNum, { economy: userProfile.economy });

        professionalResponse(sock, chat, style.createCard('TRAGAPERRAS', finalCard), [sender], { quoted: m, instant: true }).catch(() => { });
    }
};
