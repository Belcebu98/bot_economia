const { getCachedMetadata, professionalResponse, getDisplayNumber, getCleanNumber, resolveIdentity } = require('../../utils/group');
const { getUser } = require('../../utils/db');
const style = require('../../utils/style');

module.exports = {
    name: 'economyinfo',
    aliases: ['einfo'],
    description: 'Muestra información financiera resumida de los miembros del grupo.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        if (!chat.endsWith('@g.us')) return;

        const sender = m.sender || m.key.participant || m.participant || chat;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const realSender = resolveIdentity(sender, participants);

        // Obtener datos del grupo
        let totalGroupWallet = 0;
        let totalGroupBank = 0;
        let richestMember = null;
        let highestTotal = -1;

        for (const p of participants) {
            const num = getCleanNumber(p.id || p.jid);
            const user = getUser(num);
            if (user && user.economy) {
                const wallet = user.economy.wallet || 0;
                const bank = user.economy.bank || 0;
                const total = wallet + bank;

                totalGroupWallet += wallet;
                totalGroupBank += bank;

                if (total > highestTotal) {
                    highestTotal = total;
                    richestMember = p.id || p.jid;
                }
            }
        }

        const b = `📈 **ESTADÍSTICAS DEL GRUPO**\n\n` +
            `💰 **Capital en Billeteras:** ${totalGroupWallet.toLocaleString()} 🪙\n` +
            `🏦 **Capital en Bancos:** ${totalGroupBank.toLocaleString()} 🪙\n` +
            `🌍 **Riqueza Total:** ${(totalGroupWallet + totalGroupBank).toLocaleString()} 🪙\n\n` +
            `🏆 **Miembro más rico:** ${getDisplayNumber(richestMember, participants)}\n` +
            `➞ Saldo: ${highestTotal.toLocaleString()} 🪙`;

        const contextStr = `[ 📊 Info solicitada por: ${getDisplayNumber(realSender, participants)} ]`;
        const card = style.createCard('ECONOMÍA DEL GRUPO', b, 'Datos financieros del chat', contextStr);

        professionalResponse(sock, chat, card, [realSender, richestMember], { quoted: m }).catch(() => { });
    }
};
