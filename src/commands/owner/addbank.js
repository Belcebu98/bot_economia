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
            return professionalResponse(sock, m, '⚠️ Responde a un mensaje o menciona a alguien para añadirle dinero al banco.', [sender], { quoted: m });
        }

        // Parsear cantidad
        const amounts = args.filter(a => !a.startsWith('@') && !isNaN(a));
        if (amounts.length === 0) {
            return professionalResponse(sock, m, '⚠️ Indica la cantidad de monedas que quieres añadir al banco. Ej: `.addbank @usuario 5000`', [sender], { quoted: m });
        }

        const amount = parseInt(amounts[0]);
        if (amount <= 0) {
            return professionalResponse(sock, m, '⚠️ La cantidad debe ser mayor a 0.', [sender], { quoted: m });
        }

        // --- 🔎 RESOLUCIÓN DE IDENTIDAD ---
        let targetJid = resolveJid(victim);
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        if (targetJid.endsWith('@lid')) {
            const p = participants.find(p => p.lid === targetJid || p.id === targetJid);
            if (p && p.id.endsWith('@s.whatsapp.net')) targetJid = p.id;
        }

        const victimNum = targetJid; // Usar ID completo (JID o LID)

        // Modificar Economía
        const updatedEconomy = await executeTransactionSafe(victimNum, { bank: amount });

        const updatedUser = getUser(victimNum);

        // Responder
        const content = `🏦 **Usuario:** ${getDisplayNumber(realVictim, participants)}\n` +
            `✨ **Añadido al Banco:** +${amount.toLocaleString()} 🪙\n` +
            `💳 **Banco Actual:** ${(updatedUser?.economy?.bank || 0).toLocaleString()} 🪙\n\n` +
            `[ 🏛️ Inyectado por: ${getDisplayNumber(sender, participants)} ]`;

        const text = style.createCard('Inyección Bancaria', content, 'Administración de Economía');
        await professionalResponse(sock, m, text, [realVictim, sender], { quoted: m });
    }
};
