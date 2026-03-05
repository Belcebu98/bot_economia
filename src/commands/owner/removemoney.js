const { getCleanNumber, isOwner, getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const { resolveJid, getUser } = require('../../utils/db');
const config = require('../../config/index');
const style = require('../../utils/style');

module.exports = {
    name: 'removemoney',
    aliases: ['quitardinero', 'takemoney', 'quitarplata'],
    description: 'Quita dinero del monedero de un usuario (Solo OWNER)',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        if (!isOwner(sender, config.owners)) {
            return professionalResponse(sock, chat, '❌ Solo el dueño (Owner) del bot puede usar este comando.', [sender], { quoted: m });
        }

        const victim = getTarget(m);
        if (!victim || victim === chat) {
            return professionalResponse(sock, chat, '⚠️ Responde a un mensaje o menciona a alguien para quitarle dinero.', [sender], { quoted: m });
        }

        // Parsear cantidad
        const amounts = args.filter(a => !a.startsWith('@') && !isNaN(a));
        if (amounts.length === 0) {
            return professionalResponse(sock, chat, '⚠️ Indica la cantidad de monedas que quieres quitar. Ej: `.removemoney @usuario 5000`', [sender], { quoted: m });
        }

        const amount = parseInt(amounts[0]);
        if (amount <= 0) {
            return professionalResponse(sock, chat, '⚠️ La cantidad debe ser mayor a 0.', [sender], { quoted: m });
        }

        // --- 🔎 RESOLUCIÓN DE IDENTIDAD ---
        let realVictim = resolveJid(victim);
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        // Asegurar PN si es posible
        if (realVictim.endsWith('@lid')) {
            const p = participants.find(p => (p.id === realVictim || p.lid === realVictim) && p.id?.endsWith('@s.whatsapp.net'));
            if (p) realVictim = p.id;
        }

        const victimNum = getCleanNumber(realVictim);

        // Modificar Economía
        const userObj = getUser(victimNum);
        if (!userObj) return;

        if (!userObj.economy) userObj.economy = { wallet: 0, bank: 0, gems: 0 };

        // Evitar saldos negativos
        const currentWallet = userObj.economy.wallet;
        const finalAmount = Math.min(amount, currentWallet);

        userObj.economy.wallet -= finalAmount;

        // Persistencia explícita
        const { updateUser } = require('../../utils/db');
        updateUser(victimNum, { economy: userObj.economy });

        // Responder
        const content = `💰 **Usuario:** ${getDisplayNumber(realVictim, participants)}\n` +
            `📉 **Retirado:** -${finalAmount.toLocaleString()} 🪙\n` +
            `💳 **Billetera Actual:** ${userObj.economy.wallet.toLocaleString()} 🪙\n\n` +
            `[ 💼 Acción por: ${getDisplayNumber(sender, participants)} ]`;

        const text = style.createCard('Retirada de Capital', content, 'Administración de Economía');
        await professionalResponse(sock, chat, text, [realVictim, sender], { quoted: m });
    }
};
