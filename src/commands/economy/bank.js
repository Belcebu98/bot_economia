const { getCachedMetadata, getDisplayNumber, professionalResponse, getCleanNumber, getTarget, resolveJid } = require('../../utils/group');
const { getUser } = require('../../utils/db');
const style = require('../../utils/style');

module.exports = {
    name: 'bank',
    aliases: ['banco', 'bal', 'balance', 'cartera'],
    description: 'Muestra los saldos financieros y Nivel de un usuario.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || resolveJid(m.key.participant || m.participant || chat);
        const victim = resolveJid(getTarget(m, args) || sender);

        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        const victimNum = getCleanNumber(victim);
        const userProfile = getUser(victimNum);

        if (!userProfile) {
            return professionalResponse(sock, chat, '❌ Usuario no registrado en la base de datos.', [sender], { quoted: m });
        }

        const economy = userProfile.economy || { wallet: 0, bank: 0, gems: 0 };
        const displayName = getDisplayNumber(victim, participants);

        let text = `💳 *BILLETERA:* ${economy.wallet.toLocaleString()} 🪙\n`;
        text += `🏦 *BANCO:* ${economy.bank.toLocaleString()} 🪙\n`;
        text += `💎 *GEMAS:* ${economy.gems.toLocaleString()} 💎\n`;

        const contextStr = `[ 💳 Solicitado por: ${getDisplayNumber(sender, participants)} ]`;
        const card = style.createCard(`🏦 Cuenta de ${displayName}`, text, 'Sistema Financiero V1', contextStr);

        professionalResponse(sock, chat, card, [victim, sender], { quoted: m }).catch(() => { });
    }
};
