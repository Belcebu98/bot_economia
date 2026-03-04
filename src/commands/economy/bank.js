const { getCachedMetadata, getDisplayNumber, professionalResponse, getCleanNumber, getTarget } = require('../../utils/group');
const { getUser } = require('../../utils/db');
const style = require('../../utils/style');

module.exports = {
    name: 'bank',
    aliases: ['banco', 'bal', 'balance', 'cartera'],
    description: 'Muestra los saldos financieros y Nivel de un usuario.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;
        let victim = getTarget(m) || sender;

        // --- 🔎 RESOLUCIÓN DE IDENTIDAD (LID -> PN) ---
        let realVictim = resolveJid(victim);
        let realSender = resolveJid(sender);
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        // Resolver victim si es LID
        if (realVictim.endsWith('@lid')) {
            const p = participants.find(p => p.lid === realVictim || p.id === realVictim);
            if (p && p.id.endsWith('@s.whatsapp.net')) realVictim = p.id;
        }

        // Resolver sender si es LID (para el contextStr)
        if (realSender.endsWith('@lid')) {
            const p = participants.find(p => p.lid === realSender || p.id === realSender);
            if (p && p.id.endsWith('@s.whatsapp.net')) realSender = p.id;
        }

        const victimNum = getCleanNumber(realVictim);
        const userProfile = getUser(victimNum);

        if (!userProfile) {
            return professionalResponse(sock, chat, '❌ Usuario no registrado en la base de datos.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        const economy = userProfile.economy || { wallet: 0, bank: 0, gems: 0 };

        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const displayName = getDisplayNumber(realVictim, participants);

        let text = `💳 *BILLETERA:* ${economy.wallet.toLocaleString()} 🪙\n`;
        text += `🏦 *BANCO:* ${economy.bank.toLocaleString()} 🪙\n`;
        text += `💎 *GEMAS:* ${economy.gems.toLocaleString()} 💎\n`;

        const contextStr = `[ 💳 Solicitado por: ${getDisplayNumber(realSender, participants)} ]`;
        const card = style.createCard(`🏦 Cuenta de ${displayName}`, text, 'Sistema Financiero V1', contextStr);

        professionalResponse(sock, chat, card, [realVictim, realSender], { quoted: m }).catch(() => { });
    }
};
