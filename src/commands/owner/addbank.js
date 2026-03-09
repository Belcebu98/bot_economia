const { getCleanNumber, getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const { resolveJid, getUser } = require('../../utils/db');
const { executeTransactionSafe } = require('../../utils/economy');
const style = require('../../utils/style');

module.exports = {
    name: 'addbank',
    aliases: ['añadirbanco', 'givebank'],
    description: 'Añade dinero al banco de un usuario (Solo OWNER)',
    ownerOnly: true,
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        const victim = getTarget(m);
        if (!victim || victim === chat) {
            return professionalResponse(sock, chat, '⚠️ Responde a un mensaje o menciona a alguien para añadirle dinero al banco.', [sender], { quoted: m });
        }

        // Parsear cantidad
        const amounts = args.filter(a => !a.startsWith('@') && !isNaN(a));
        if (amounts.length === 0) {
            return professionalResponse(sock, chat, '⚠️ Indica la cantidad de monedas que quieres añadir al banco. Ej: `.addbank @usuario 5000`', [sender], { quoted: m });
        }

        const amount = parseInt(amounts[0]);
        if (amount <= 0) {
            return professionalResponse(sock, chat, '⚠️ La cantidad debe ser mayor a 0.', [sender], { quoted: m });
        }

        // --- 🔎 RESOLUCIÓN DE IDENTIDAD ---
        let realVictim = resolveJid(victim);
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        if (realVictim.endsWith('@lid')) {
            const p = participants.find(p => p.lid === realVictim || p.id === realVictim);
            if (p && p.id.endsWith('@s.whatsapp.net')) realVictim = p.id;
        }

        const victimNum = getCleanNumber(realVictim);

        // Modificar Economía
        const updatedEconomy = await executeTransactionSafe(victimNum, { bank: amount });

        const updatedUser = getUser(victimNum);

        // Responder
        const content = `🏦 **Usuario:** ${getDisplayNumber(realVictim, participants)}\n` +
            `✨ **Añadido al Banco:** +${amount.toLocaleString()} 🪙\n` +
            `💳 **Banco Actual:** ${(updatedUser?.economy?.bank || 0).toLocaleString()} 🪙\n\n` +
            `[ 🏛️ Inyectado por: ${getDisplayNumber(sender, participants)} ]`;

        const text = style.createCard('Inyección Bancaria', content, 'Administración de Economía');
        await professionalResponse(sock, chat, text, [realVictim, sender], { quoted: m });
    }
};
