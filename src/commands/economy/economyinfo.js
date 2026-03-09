const { getCachedMetadata, professionalResponse, getDisplayNumber, getCleanNumber, resolveIdentity } = require('../../utils/group');
const { getUser } = require('../../utils/db');
const style = require('../../utils/style');

module.exports = {
    name: 'economyinfo',
    aliases: ['einfo'],
    description: 'Muestra información financiera resumida de los miembros del grupo.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const realSender = resolveIdentity(sender, participants);
        const userNum = getCleanNumber(realSender);
        const user = getUser(userNum);

        if (!user) return;

        // --- 📊 OPCIÓN 1: ESTADÍSTICAS DE GRUPO ---
        if (args[0] === 'group' || args[0] === 'grupo') {
            let totalGroupWallet = 0;
            let totalGroupBank = 0;
            let richestMember = null;
            let highestTotal = -1;

            for (const p of participants) {
                const num = getCleanNumber(p.id || p.jid);
                const u = getUser(num);
                if (u && u.economy) {
                    const wallet = u.economy.wallet || 0;
                    const bank = u.economy.bank || 0;
                    const total = wallet + bank;
                    totalGroupWallet += wallet;
                    totalGroupBank += bank;
                    if (total > highestTotal) {
                        highestTotal = total;
                        richestMember = p.id || p.jid;
                    }
                }
            }

            const b = `💰 **Carteras:** ${totalGroupWallet.toLocaleString()} 🪙\n` +
                `🏦 **Bancos:** ${totalGroupBank.toLocaleString()} 🪙\n` +
                `🌍 **Total:** ${(totalGroupWallet + totalGroupBank).toLocaleString()} 🪙\n\n` +
                `🏆 **Top Rico:** ${getDisplayNumber(richestMember, participants)}\n` +
                `➞ ${highestTotal.toLocaleString()} 🪙`;

            return professionalResponse(sock, chat, style.createCard('ECONOMÍA GRUPAL', b), [realSender], { quoted: m });
        }

        // --- � OPCIÓN 2: ESTADO FINANCIERO PERSONAL (Default) ---
        const wallet = user.economy?.wallet || 0;
        const bank = user.economy?.bank || 0;
        const total = wallet + bank;

        const formatCD = (key, mins) => {
            const last = user.cooldowns?.[key] ? new Date(user.cooldowns[key]).getTime() : 0;
            const diff = Date.now() - last;
            const cdMs = mins * 60 * 1000;
            if (diff >= cdMs) return '✅ *Disponible*';

            const remaining = cdMs - diff;
            const h = Math.floor(remaining / 3600000);
            const m = Math.floor((remaining % 3600000) / 60000);
            const s = Math.floor((remaining % 60000) / 1000);
            return `⏳ ${h > 0 ? h + 'h ' : ''}${m > 0 ? m + 'm ' : ''}${s}s`;
        };

        const financialStatus = `💳 **Billetera:** ${wallet.toLocaleString()} 🪙\n` +
            `🏦 **Banco:** ${bank.toLocaleString()} 🪙\n` +
            `💎 **Total:** ${total.toLocaleString()} 🪙`;

        const cooldownsStatus = `💼 **Work:** ${formatCD('lastWork', 5)}\n` +
            `🎭 **Crime:** ${formatCD('lastCrime', 5)}\n` +
            `🍓 **Slut:** ${formatCD('lastSlut', 10)}\n` +
            `📅 **Daily:** ${formatCD('lastDaily', 1440)}\n` +
            `🗓️ **Weekly:** ${formatCD('lastWeekly', 10080)}`;

        const body = `${financialStatus}\n────────────────────\n${cooldownsStatus}`;
        const contextStr = `[ 👤 Usuario: ${getDisplayNumber(realSender, participants)} ]`;

        professionalResponse(sock, chat, style.createCard('ESTADO FINANCIERO', body, 'Usa "!einfo group" para ver el chat.', contextStr), [realSender], { quoted: m }).catch(() => { });
    }
};
