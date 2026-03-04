const { getCleanNumber, isOwner, getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const { resolveJid, getUser } = require('../../utils/db');
const config = require('../../config/index');
const style = require('../../utils/style');

module.exports = {
    name: 'addmoney',
    aliases: ['añadirdinero', 'givemoney', 'darplata'],
    description: 'Añade dinero al monedero de un usuario (Solo OWNER)',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        if (!isOwner(sender, config.owners)) {
            return professionalResponse(sock, chat, '❌ Solo el dueño (Owner) del bot puede usar este comando.', [sender], { quoted: m });
        }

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

        // Modificar Economía
        const userObj = getUser(victimNum);
        if (!userObj) return;

        if (!userObj.economy) userObj.economy = { wallet: 0, bank: 0, gems: 0 };

        userObj.economy.wallet += amount;

        // Persistencia explícita
        global.db.users[victimNum] = userObj;

        // Responder
        const content = `💰 **Usuario:** ${getDisplayNumber(realVictim, participants)}\n` +
            `✨ **Añadido:** +${amount.toLocaleString()} 🪙\n` +
            `💳 **Billetera Actual:** ${userObj.economy.wallet.toLocaleString()} 🪙\n\n` +
            `[ 💼 Inyectado por: ${getDisplayNumber(sender, participants)} ]`;

        const text = style.createCard('Inyección de Capital', content, 'Administración de Economía');
        await professionalResponse(sock, chat, text, [realVictim, sender], { quoted: m });
    }
};
