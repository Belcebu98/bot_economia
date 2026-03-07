const { professionalResponse, getCleanNumber, getTarget, getDisplayNumber, getCachedMetadata } = require('../../utils/group');
const { getUser, resolveJid } = require('../../utils/db');
const style = require('../../utils/style');
const { executeTransfer, parseAmount } = require('../../utils/economy');

module.exports = {
    name: 'pay',
    aliases: ['pagar', 'transferir', 'dar', 'givecoins', 'paygive', 'coinsgive'],
    description: 'Transfiere monedas de tu billetera a otro usuario.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;
        const senderNum = getCleanNumber(sender);

        const hasQuotedTarget = Boolean(m?.message?.extendedTextMessage?.contextInfo?.participant || m?.quoted?.sender);
        const hasMentionTarget = Boolean((m?.mentioned && m.mentioned.length > 0) || m?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.length);
        const hasNumericTargetInArgs = args.some(a => /\d{7,20}/.test(a || ''));
        const hasExplicitTarget = hasQuotedTarget || hasMentionTarget || hasNumericTargetInArgs;

        // 1. Identificar Objetivo y Monto de forma flexible
        // getTarget(m, args) ya maneja menciones, respuestas y números manuales
        const victim = getTarget(m, args);

        if (!hasExplicitTarget || !victim || victim === chat) {
            return await professionalResponse(sock, chat, '⚠️ Menciona o responde a un usuario para pagarle.', [sender], { quoted: m });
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
        if (victimNum === senderNum) {
            return await professionalResponse(sock, chat, '⚠️ No puedes enviarte dinero a ti mismo.', [sender], { quoted: m });
        }

        // Buscar el monto en los argumentos evitando confundir menciones/jids con cantidades
        const amountArg = args.find(arg => {
            const token = (arg || '').trim().toLowerCase();
            if (!token) return false;
            if (token === 'all') return true;
            if (token.includes('@')) return false;
            if (/^\+?\d{7,20}$/.test(token)) return false; // probable número de teléfono/target
            return /^\d+$/.test(token);
        });

        if (!amountArg) {
            return await professionalResponse(sock, chat, '⚠️ Especifica una cantidad.\nEj: *.pay 100 @usuario*', [sender], { quoted: m });
        }

        // 2. Validar Saldo del Emisor
        const senderProfile = getUser(senderNum);
        if (!senderProfile.economy) {
            senderProfile.economy = { wallet: 0, bank: 0, gems: 0 };
        }

        const wallet = senderProfile.economy.wallet;
        const amount = parseAmount(amountArg, wallet);

        if (amount === null) {
            return await professionalResponse(sock, chat, '❌ Cantidad inválida. Debe ser un número positivo.', [sender], { quoted: m });
        }

        if (amount > wallet) {
            return await professionalResponse(sock, chat, `❌ No tienes suficientes monedas. Tu saldo actual es: ${wallet.toLocaleString()} 🪙`, [sender], { quoted: m });
        }

        // 3. Procesar Transacción
        const targetProfile = getUser(victimNum);
        if (!targetProfile) {
            return await professionalResponse(sock, chat, '❌ El usuario no existe en la base de datos.', [sender], { quoted: m });
        }

        let transferResult;
        try {
            transferResult = await executeTransfer(senderNum, victimNum, amount);
        } catch (e) {
            if (e.message === 'INSUFFICIENT_FUNDS') {
                return await professionalResponse(sock, chat, `❌ No tienes suficientes monedas. Tu saldo actual es: ${wallet.toLocaleString()} 🪙`, [sender], { quoted: m });
            }
            return await professionalResponse(sock, chat, '❌ No se pudo procesar la transferencia. Inténtalo de nuevo.', [sender], { quoted: m });
        }

        // 4. Informe de Éxito
        const metadata2 = await getCachedMetadata(sock, chat);
        const participants2 = metadata2?.participants || [];
        const senderName = getDisplayNumber(sender, participants2);
        const targetName = getDisplayNumber(realVictim, participants2);

        const content = `✅ **¡Transferencia Exitosa!**\n\n` +
            `👤 **Emisor:** ${senderName}\n` +
            `👤 **Receptor:** ${targetName}\n` +
            `💰 **Monto:** ${amount.toLocaleString()} 🪙\n\n` +
            `💳 Mi Billetera: ${transferResult.fromEconomy.wallet.toLocaleString()} 🪙`;

        const contextStr = `[ 💸 Pago realizado por: ${senderName} ]`;
        const card = style.createCard('SISTEMA DE PAGOS', content, 'Transferencia Instantánea', contextStr);

        await professionalResponse(sock, chat, card, [sender, realVictim], { quoted: m });
        await sock.sendMessage(chat, { react: { text: '💸', key: m.key } });
    }
};
