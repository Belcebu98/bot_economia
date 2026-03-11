const { getCachedMetadata, getDisplayNumber, professionalResponse, resolveIdentity, getCleanNumber, getTarget } = require('../../utils/group');
const { economyCommand } = require('../../middlewares/economyLimiter');
const { getUser } = require('../../utils/db');
const style = require('../../utils/style');
const { executeTransactionSafe, executeTransfer } = require('../../utils/economy');

module.exports = {
    name: 'steal',
    aliases: ['robar', 'rob'],
    description: 'Intenta robar monedas a un usuario.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        const target = getTarget(m, args);
        if (!target || target === sender || target === chat) {
            return professionalResponse(sock, chat, '⚠️ Menciona o responde a alguien para robarle.', [sender], { quoted: m });
        }

        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const realSender = resolveIdentity(sender, participants);
        const realTarget = resolveIdentity(target, participants);

        const senderNum = getCleanNumber(realSender);
        const targetNum = getCleanNumber(realTarget);

        const senderProfile = getUser(senderNum);
        const targetProfile = getUser(targetNum);

        if (!targetProfile || !targetProfile.economy || targetProfile.economy.wallet < 50) {
            return professionalResponse(sock, chat, '❌ La víctima es demasiado pobre para robarle.', [sender], { quoted: m });
        }

        const finalMsg = await economyCommand(
            sock, m, chat,
            senderProfile,
            'lastSteal',
            15, // 15 Minutos
            (result) => {
                const { success, amount, targetName, senderName, newWallet } = result;

                let b = '';
                let title = '';
                if (success) {
                    title = '¡ROBO EXITOSO! 🥷';
                    b = `🥷 Has logrado robarle **${amount.toLocaleString()} €** a ${targetName}.\n\n💳 Tu Billetera: ${newWallet.toLocaleString()} €`;
                } else {
                    title = '¡TE ATRAPARON! 👮';
                    b = `👮 Fuiste descubierto intentando robar a ${targetName}.\n📉 Pagaste una multa de **${amount.toLocaleString()} €**.\n\n💳 Tu Billetera: ${newWallet.toLocaleString()} €`;
                }

                return style.createCard(title, b);
            },
            async (userObj) => {
                const success = Math.random() < 0.40; // 40% éxito
                let amount = 0;
                let newWallet = 0;

                if (success) {
                    // Roba entre el 8% y el 25% de la billetera de la víctima
                    const percent = 0.08 + (Math.random() * 0.17);
                    amount = Math.floor(targetProfile.economy.wallet * percent);
                    if (amount < 50) amount = 50;

                    const transferResult = await executeTransfer(targetNum, senderNum, amount);
                    newWallet = transferResult.toEconomy.wallet;
                } else {
                    // Multa: pierde entre 8% y 15% de tu wallet
                    const wallet = senderProfile.economy?.wallet || 0;
                    const penaltyPercent = 0.08 + (Math.random() * 0.07);
                    amount = Math.floor(wallet * penaltyPercent);
                    if (amount < 50) amount = 50;
                    const economyResult = await executeTransactionSafe(senderNum, { wallet: -amount });
                    newWallet = economyResult.wallet;
                }

                return {
                    success,
                    amount,
                    targetName: getDisplayNumber(realTarget, participants),
                    senderName: getDisplayNumber(realSender, participants),
                    newWallet
                };
            }
        );

        professionalResponse(sock, chat, finalMsg, [realSender, realTarget], { quoted: m, instant: true }).catch(() => { });
    }
};
