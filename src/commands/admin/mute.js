const { getGroupConfig, updateGroupConfig, resolveJid } = require('../../utils/db');
const { isAdmin, getCleanNumber, isOwner, getTarget, botAdmin, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');
const style = require('../../utils/style');

module.exports = {
    name: 'mute',
    aliases: ['silenciar'],
    description: 'Silencia a un usuario (el bot borrará todos sus mensajes)',
    adminOnly: true,
    botAdminRequired: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        let victim = getTarget(m);
        if (!victim || victim === chat) {
            return professionalResponse(sock, chat, '⚠️ Responde a un mensaje o menciona a alguien para silenciarlo.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        // --- 🔎 RESOLUCIÓN DE IDENTIDAD (LID -> PN) ---
        let realVictim = resolveJid(victim);
        if (realVictim.endsWith('@lid')) {
            const p = participants.find(p => p.lid === realVictim || p.id === realVictim);
            if (p && p.id.endsWith('@s.whatsapp.net')) realVictim = p.id;
        }
        const victimNumber = getCleanNumber(realVictim);

        if (isOwner(realVictim, config.owners) || isAdmin(participants, realVictim)) {
            return professionalResponse(sock, chat, '❌ No puedes silenciar a Administradores u Owners.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        const dbConfig = getGroupConfig(chat);
        const mutedUsers = dbConfig.mutedUsers || [];

        // Comprobación robusta
        if (mutedUsers.some(u => u === victim || u === realVictim || u === victimNumber)) {
            return professionalResponse(sock, chat, '⚠️ Este usuario ya está silenciado.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        // Guardar siempre el victimNumber (PN) resuelto para mayor consistencia
        const finalMuted = [...new Set([...mutedUsers, victimNumber])];
        updateGroupConfig(chat, 'mutedUsers', finalMuted).catch(() => { });

        const text = style.createCard('Usuario Silenciado', `🔇 ${getDisplayNumber(realVictim, participants)} ha sido silenciado correctamente. Sus mensajes serán eliminados.`, 'Control de Silencio');
        professionalResponse(sock, chat, text, [victim, realVictim, m.sender]).catch(() => { });
    }
};
