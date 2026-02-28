const { getGroupConfig, updateGroupConfig, resolveJid } = require('../../utils/db');
const { getCleanNumber, isOwner, getTarget, formatPhoneNumber, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');
const style = require('../../utils/style');

module.exports = {
    name: 'ban',
    description: 'Veta a un usuario del uso del bot (Solo OWNER).',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;
        const senderNumber = getCleanNumber(sender);

        if (!isOwner(sender, config.owners)) {
            return professionalResponse(sock, chat, `❌ ERROR DE PERMISOS\n\nEste comando es solo para el DUEÑO.\nTu número detectado: *${formatPhoneNumber(senderNumber)}*`, [m.sender || m.key.participant || m.participant], {quoted: m});
        }

        let victim = getTarget(m);
        if (!victim || victim === chat) {
            return professionalResponse(sock, chat, '⚠️ Responde a un mensaje o menciona a alguien para banearlo del bot.', [m.sender || m.key.participant || m.participant], {quoted: m});
        }

        // --- 🔎 RESOLUCIÓN DE IDENTIDAD (LID -> PN) ---
        let realVictim = resolveJid(victim);

        // Si sigue siendo LID, intentar resolución por participantes del grupo
        if (realVictim.endsWith('@lid')) {
            const metadata = await getCachedMetadata(sock, chat);
            const p = metadata?.participants.find(p => p.lid === realVictim || p.id === realVictim);
            if (p && p.id.endsWith('@s.whatsapp.net')) realVictim = p.id;
        }

        const victimNumber = getCleanNumber(realVictim);
        const dbConfig = getGroupConfig(chat);
        const bannedUsers = dbConfig.bannedUsers || [];

        // Comprobación robusta
        if (bannedUsers.some(u => u === victim || u === realVictim || u === victimNumber)) {
            return professionalResponse(sock, chat, '⚠️ Este usuario ya está vetado en este grupo.', [m.sender || m.key.participant || m.participant], {quoted: m});
        }

        // Guardar siempre el victimNumber (PN) para mayor consistencia
        const finalBans = [...new Set([...bannedUsers, victimNumber])];
        await updateGroupConfig(chat, 'bannedUsers', finalBans);

        // Obtener participantes para resolución
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        const text = style.createCard('Usuario Vetado', `🚫 ${getDisplayNumber(realVictim, participants)} ha sido vetado del uso del bot por el Owner.\n\nYa no podrá ejecutar comandos en este grupo.`, '🛡️ Seguridad del Bot');

        await professionalResponse(sock, chat, text, [victim, realVictim], { quoted: m });
    }
};
