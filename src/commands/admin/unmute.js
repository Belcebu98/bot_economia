const { getGroupConfig, updateGroupConfig, resolveJid } = require('../../utils/db');
const { isAdmin, getCleanNumber, getTarget, isOwner, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');
const style = require('../../utils/style');

module.exports = {
    name: 'unmute',
    aliases: ['desilenciar'],
    description: 'Quita el silencio a un usuario',
    adminOnly: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        let victim = getTarget(m);
        if (!victim || victim === chat) {
            return professionalResponse(sock, chat, '⚠️ Responde a un mensaje o menciona a alguien para desilenciarlo.', [m.sender || m.key.participant || m.participant], {quoted: m});
        }

        // --- 🔎 RESOLUCIÓN DE IDENTIDAD (LID -> PN) ---
        let realVictim = resolveJid(victim);
        if (realVictim.endsWith('@lid')) {
            const p = participants.find(p => p.lid === realVictim || p.id === realVictim);
            if (p && p.id.endsWith('@s.whatsapp.net')) realVictim = p.id;
        }
        const victimNumber = getCleanNumber(realVictim);

        const dbConfig = getGroupConfig(chat);
        const mutedUsers = dbConfig.mutedUsers || [];

        // Filtrado robusto (por JID original, resuelto o número)
        const finalMuted = mutedUsers.filter(u => u !== victim && u !== realVictim && u !== victimNumber);

        if (finalMuted.length === mutedUsers.length) {
            return professionalResponse(sock, chat, '❌ Este usuario no está silenciado.', [m.sender || m.key.participant || m.participant], {quoted: m});
        }

        updateGroupConfig(chat, 'mutedUsers', finalMuted).catch(() => { });
        const text = style.createCard('Silencio Removido', `🔊 ${getDisplayNumber(realVictim, participants)} ahora puede volver a enviar mensajes libremente.`, 'Control de Voz');
        professionalResponse(sock, chat, text, [victim, realVictim]).catch(() => { });
    }
};
