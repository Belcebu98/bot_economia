const { getGroupConfig, updateGroupConfig, resolveJid } = require('../../utils/db');
const { getCleanNumber, isOwner, getTarget, formatPhoneNumber, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');
const style = require('../../utils/style');

module.exports = {
    name: 'unban',
    description: 'Levanta el veto del bot a un usuario (Solo OWNER).',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        if (!isOwner(sender, config.owners)) {
            return professionalResponse(sock, chat, '❌ Solo el dueño (Owner) del bot puede usar este comando.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        const victim = getTarget(m);
        if (!victim || victim === chat) {
            return professionalResponse(sock, chat, '⚠️ Responde a un mensaje o menciona a alguien para desbanearlo.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        // --- 🔎 RESOLUCIÓN DE IDENTIDAD (LID -> PN) ---
        let realVictim = resolveJid(victim);
        if (realVictim.endsWith('@lid')) {
            const metadata = await getCachedMetadata(sock, chat);
            const p = metadata?.participants.find(p => p.lid === realVictim || p.id === realVictim);
            if (p && p.id.endsWith('@s.whatsapp.net')) realVictim = p.id;
        }
        const victimNumber = getCleanNumber(realVictim);

        const dbConfig = getGroupConfig(chat);
        const bannedUsers = dbConfig.bannedUsers || [];

        // Filtrado robusto
        const finalBans = bannedUsers.filter(u => u !== victim && u !== realVictim && u !== victimNumber);

        if (finalBans.length === bannedUsers.length) {
            return professionalResponse(sock, chat, '❌ Este usuario no está vetado en este grupo.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        await updateGroupConfig(chat, 'bannedUsers', finalBans);

        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        const text = style.createCard('Veto Levantado', `✅ Veto levantado para ${getDisplayNumber(realVictim, participants)}.\nYa puede volver a usar los comandos del bot en este grupo.`, '🛡️ Seguridad del Bot');

        await professionalResponse(sock, chat, text, [victim, realVictim], { quoted: m });
    }
};
