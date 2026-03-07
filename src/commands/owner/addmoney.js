const { getCleanNumber, isOwner, getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const { resolveJid, getUser, updateUser } = require('../../utils/db');
const { executeTransactionSafe } = require('../../utils/economy');
const style = require('../../utils/style');

module.exports = {
    name: 'addmoney',
    aliases: ['añadirdinero', 'givemoney', 'darplata'],
    description: 'Añade dinero al monedero de un usuario (Solo OWNER)',
    ownerOnly: true,
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        const victim = getTarget(m);
        if (!victim || victim === chat) {
            return professionalResponse(sock, chat, '⚠️ Responde a un mensaje o menciona a alguien para añadirle dinero.', [sender], { quoted: m });
        }

        // Parsear cantidad
        const amounts = args.filter(a => !a.startsWith('@') && !isNaN(a));
        if (amounts.length === 0) {
            return professionalResponse(sock, chat, '⚠️ Indica la cantidad de monedas que quieres añadir. Ej: `.addmoney @usuario 5000`', [sender], { quoted: m });
        }

        const amount = parseInt(amounts[0]);
        if (amount <= 0) {
            return professionalResponse(sock, chat, '⚠️ La cantidad debe ser mayor a 0.', [sender], { quoted: m });
        }

        // --- 🔎 RESOLUCIÓN DE IDENTIDAD (LID -> PN) ---
        let realVictim = resolveJid(victim);
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        if (realVictim.endsWith('@lid')) {
            const p = participants.find(p => p.lid === realVictim || p.id === realVictim);
            if (p && p.id.endsWith('@s.whatsapp.net')) realVictim = p.id;
        }

        const victimNum = getCleanNumber(realVictim);

        // Modificar Economía (con lock atómico para evitar race conditions)
        const userObj = getUser(victimNum);
        if (!userObj) return;

        await executeTransactionSafe(victimNum, async (user) => {
            if (!user.economy) user.economy = { wallet: 0, bank: 0, gems: 0 };
            user.economy.wallet += amount;
            updateUser(victimNum, { economy: user.economy });
            return user;
        });

        const updatedUser = getUser(victimNum);

        // Responder
        const content = `💰 **Usuario:** ${getDisplayNumber(realVictim, participants)}\n` +
            `✨ **Añadido:** +${amount.toLocaleString()} 🪙\n` +
            `💳 **Billetera Actual:** ${(updatedUser?.economy?.wallet || 0).toLocaleString()} 🪙\n\n` +
            `[ 💼 Inyectado por: ${getDisplayNumber(sender, participants)} ]`;

        const text = style.createCard('Inyección de Capital', content, 'Administración de Economía');
        await professionalResponse(sock, chat, text, [realVictim, sender], { quoted: m });
    }
};
