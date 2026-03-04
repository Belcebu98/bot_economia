const { professionalResponse, getCleanNumber, getTarget, getDisplayNumber, getCachedMetadata } = require('../../utils/group');
const { getUser } = require('../../utils/db');
const style = require('../../utils/style');

module.exports = {
    name: 'pay',
    aliases: ['pagar', 'transferir', 'dar'],
    description: 'Transfiere monedas de tu billetera a otro usuario.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        // 1. Validar Destinatario
        const victim = getTarget(m);
        if (!victim || victim === chat || victim === sender) {
            return professionalResponse(sock, chat, '⚠️ Menciona o responde a un usuario para pagarle.', [sender], { quoted: m });
        }

        // 2. Validar Cantidad
        if (args.length === 0) {
            return professionalResponse(sock, chat, '⚠️ Uso: *.pay [cantidad | all] @usuario*', [sender], { quoted: m });
        }

        const senderNum = getCleanNumber(sender);
        const senderProfile = getUser(senderNum);
        if (!senderProfile || !senderProfile.economy) return;

        const wallet = senderProfile.economy.wallet;
        if (wallet <= 0) {
            return professionalResponse(sock, chat, '❌ No tienes monedas en tu billetera para pagar.', [sender], { quoted: m });
        }

        let amount = args[0].toLowerCase() === 'all' ? wallet : parseInt(args[0]);

        if (isNaN(amount) || amount <= 0) {
            return professionalResponse(sock, chat, '❌ Cantidad inválida. Debe ser un número positivo.', [sender], { quoted: m });
        }

        if (amount > wallet) {
            return professionalResponse(sock, chat, `❌ No tienes suficientes monedas. Tu saldo actual es: ${wallet.toLocaleString()} 🪙`, [sender], { quoted: m });
        }

        // 3. Procesar Transacción
        const targetNum = getCleanNumber(victim);
        const targetProfile = getUser(targetNum);

        // El usuario puede no existir en DB aún, getUser retorna un perfil por defecto
        if (!targetProfile.economy) targetProfile.economy = { wallet: 0, bank: 0, gems: 0 };

        senderProfile.economy.wallet -= amount;
        targetProfile.economy.wallet += amount;

        // Persistencia (global.db ya está actualizado vía las referencias de getUser)
        global.db.users[senderNum] = senderProfile;
        global.db.users[targetNum] = targetProfile;

        // 4. Feedback Visual
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const senderName = getDisplayNumber(sender, participants);
        const targetName = getDisplayNumber(victim, participants);

        const content = `✅ **¡Transferencia Exitosa!**\n\n` +
            `👤 **Emisor:** ${senderName}\n` +
            `👤 **Receptor:** ${targetName}\n` +
            `💰 **Monto:** ${amount.toLocaleString()} 🪙\n\n` +
            `💳 Tu nueva billetera: ${senderProfile.economy.wallet.toLocaleString()} 🪙`;

        const contextStr = `[ 💸 Pago realizado por: ${senderName} ]`;
        const card = style.createCard('SISTEMA DE PAGOS', content, 'Transferencia Instantánea', contextStr);

        professionalResponse(sock, chat, card, [sender, victim], { quoted: m }).catch(() => { });
    }
};
