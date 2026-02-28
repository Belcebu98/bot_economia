const { getCachedMetadata, getDisplayNumber, professionalResponse, getCleanNumber, getTarget } = require('../../utils/group');
const { initStats } = require('../../utils/db');
const style = require('../../utils/style');

module.exports = {
    name: 'bank',
    aliases: ['banco', 'bal', 'balance', 'cartera'],
    description: 'Muestra los saldos financieros y Nivel XP de un usuario.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;
        let victim = getTarget(m) || sender;

        const victimNum = getCleanNumber(victim);
        const cache = await initStats();
        const userProfile = cache[victimNum];

        if (!userProfile) {
            return professionalResponse(sock, chat, '❌ Usuario no registrado en la base de datos.', [m.sender || m.key.participant || m.participant], {quoted: m});
        }

        const economy = userProfile.economy || { wallet: 0, bank: 0, gems: 0, xp: 0, level: 1 };

        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const displayName = getDisplayNumber(victim, participants);

        const reqXP = economy.level * 150;

        let text = `💳 *BILLETERA:* ${economy.wallet.toLocaleString()} 🪙\n`;
        text += `🏦 *BANCO:* ${economy.bank.toLocaleString()} 🪙\n`;
        text += `💎 *GEMAS:* ${economy.gems.toLocaleString()} 💎\n`;
        text += `──────────────────\n`;
        text += `🌟 *NIVEL:* ${economy.level}\n`;
        text += `📈 *XP:* ${economy.xp} / ${reqXP}\n`;

        const contextStr = `[ 💳 Solicitado por: ${getDisplayNumber(sender, participants)} ]`;
        const card = style.createCard(`🏦 Cuenta de ${displayName}`, text, 'Sistema Financiero V1', contextStr);

        professionalResponse(sock, chat, card, [victim, sender], { quoted: m }).catch(() => { });
    }
};
