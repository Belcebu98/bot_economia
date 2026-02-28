const { getGroupConfig, updateGroupConfig, resolveJid } = require('../../utils/db');
const { isAdmin, getCleanNumber, isOwner, getTarget, botAdmin, formatPhoneNumber, getDisplayNumber, getCachedMetadata, invalidateMetadataCache, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');
const style = require('../../utils/style');

module.exports = {
    name: 'kick',
    aliases: ['expulsar', 'sacar'],
    description: 'Expulsa a un usuario del grupo',
    adminOnly: true,
    botAdminRequired: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        let victim = getTarget(m);

        // --- 🔎 RESOLUCIÓN DE IDENTIDAD PARA ACCIÓN ---
        const victimNum = getCleanNumber(victim);
        const p = participants.find(part => getCleanNumber(part.id) === victimNum || (part.lid && getCleanNumber(part.lid) === victimNum));

        // Usamos el ID que el grupo conoce (importante para LIDs)
        let realVictim = p ? (p.id || p.jid) : victim;

        const senderNumber = getCleanNumber(sender);
        const victimNumber = getCleanNumber(realVictim);
        const botNumber = global.botNumber || sock.user.id;

        // Validaciones de seguridad
        if (!realVictim || realVictim === chat || victimNumber === getCleanNumber(botNumber)) {
            return professionalResponse(sock, chat, '⚠️ Responde a un mensaje o menciona a alguien para expulsar.', [m.sender || m.key.participant || m.participant], {quoted: m});
        }

        if (victimNumber === senderNumber) {
            return professionalResponse(sock, chat, '⚠️ No puedes expulsarte a ti mismo. Menciona a alguien más.', [m.sender || m.key.participant || m.participant], {quoted: m});
        }

        if (isOwner(realVictim, config.owners)) {
            return professionalResponse(sock, chat, '❌ No puedes expulsar a un Owner del bot.', [m.sender || m.key.participant || m.participant], {quoted: m});
        }

        // EJECUCIÓN
        try {
            await sock.groupParticipantsUpdate(chat, [realVictim], 'remove');
            invalidateMetadataCache(chat); // Limpiar memoria para que !add funcione bien

            const text = style.createCard('Usuario Expulsado', `✅ ${getDisplayNumber(realVictim, participants)} ha sido eliminado del grupo.`, 'Justicia del Bot');

            await professionalResponse(sock, chat, text, [victim, realVictim, sender]);
        } catch (e) {
            await professionalResponse(sock, chat, '❌ Error: No pude expulsar al usuario. Asegúrate de que **soy Administrador**.', [m.sender || m.key.participant || m.participant], {quoted: m});
        }
    }
};
