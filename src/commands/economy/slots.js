const { professionalResponse, getCleanNumber } = require('../../utils/group');
const style = require('../../utils/style');
const { getUserEconomy, parseAmount, executeTransactionSafe } = require('../../utils/economy');

const EMOJIS = ['🍒', '🔔', '🍉', '🍋', '💰', '7️⃣'];

module.exports = {
    name: 'slots',
    aliases: ['tragaperras', 'tragamonedas'],
    description: 'Juega a las tragaperras clásicas con suerte mejorada.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        if (args.length === 0) {
            return professionalResponse(sock, m, '♢ Uso: *!slots [cantidad]*', [m.sender || m.key.participant || m.participant], { quoted: m, instant: true });
        }

        const userNum = sender; // Usar ID completo (JID o LID)
        const userProfile = getUserEconomy(userNum);

        if (!userProfile || !userProfile.economy) return;
        const wallet = userProfile.economy.wallet;

        const amount = parseAmount(args[0], wallet);

        if (amount === null || amount > wallet) {
            return professionalResponse(sock, m, `♢ Cantidad inválida o superior a tu saldo actual (*${wallet}€*).`, [m.sender || m.key.participant || m.participant], { quoted: m, instant: true });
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
            else if (s1 === '💰') multiplier = 5;
            else multiplier = 3;
            resultMsg = '✯ ¡FULL JACKPOT! ✯';
        } else if (s1 === s2 || s2 === s3 || s1 === s3) {
            multiplier = 1.5;
            resultMsg = '✯ ¡Doble coincidencia! ✯';
        }

        const won = multiplier > 0;
        let finalCard = `✯ *SLOTS* ✯\n\n`;
        finalCard += `✯ [ ${s1} | ${s2} | ${s3} ]\n\n`;
        let newEconomy;

        if (won) {
            const winnings = Math.floor(amount * multiplier);
            newEconomy = await executeTransactionSafe(userNum, { wallet: (winnings - amount) });
            finalCard += `${resultMsg}\n✯ Has ganado: *+${winnings.toLocaleString()}€*\n✯ Cartera: *${newEconomy.wallet.toLocaleString()}€*`;
        } else {
            newEconomy = await executeTransactionSafe(userNum, { wallet: -amount });
            finalCard += `✯ ¡Suerte la próxima vez!\n✯ Has perdido: *-${amount.toLocaleString()}€*\n✯ Cartera: *${newEconomy.wallet.toLocaleString()}€*`;
        }

        professionalResponse(sock, m, style.createCard('TRAGAPERRAS', finalCard), [sender], { quoted: m, instant: true }).catch(() => { });
    }
};
