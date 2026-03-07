const { getGroupConfig, updateGroupConfig, resolveJid } = require('../../utils/db');
const { getTarget, getCleanNumber, getDisplayNumber, getCachedMetadata, professionalResponse, findParticipant, resolveIdentity } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'unmute',
    aliases: ['desilenciar'],
    description: 'Quita el silencio a un usuario',
    adminOnly: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;
        const chat = m.key.remoteJid;
        const metadata = m.groupMetadata || await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        const victim = getTarget(m, args);
        const hasExplicitTarget = Boolean(args[0] || m.mentioned?.length || m.quoted?.sender);

        if (!victim || !hasExplicitTarget || victim === chat) return professionalResponse(sock, chat, '⚠️ Menciona o responde a alguien para desilenciar.', [m.sender || m.key.participant], { quoted: m });

        const realVictim = resolveIdentity(victim, participants);
        const num = getCleanNumber(realVictim);

        const dbConfig = getGroupConfig(chat);
        const before = dbConfig.mutedUsers || [];

        const targetClean = getCleanNumber(realVictim);

        // Identificar todas las identidades que pertenecen a este usuario
        const targetIdentities = new Set([realVictim, victim]);
        const pMatch = participants.find(p => {
            const pid = p.id || p.jid || p.lid;
            return pid === realVictim || p.lid === realVictim || getCleanNumber(pid) === targetClean;
        });

        if (pMatch) {
            if (pMatch.id || pMatch.jid) targetIdentities.add(pMatch.id || pMatch.jid);
            if (pMatch.lid) targetIdentities.add(pMatch.lid);
        }

        const after = before.filter(u => {
            const uClean = getCleanNumber(u);
            const uJid = resolveJid(u);
            const uCleanResolved = getCleanNumber(uJid);

            // Eliminar si es cualquiera de las identidades detectadas o coincide el número limpio
            const isMatch = targetIdentities.has(u) ||
                uClean === targetClean ||
                uCleanResolved === targetClean ||
                targetIdentities.has(uJid);

            return !isMatch; // Keep if NOT a match
        });

        if (before.length === after.length) return professionalResponse(sock, chat, '❌ Este usuario no está silenciado.', [m.sender || m.key.participant], { quoted: m });

        await updateGroupConfig(chat, { mutedUsers: after });
        const text = style.createCard('Silencio Removido', `🔊 ${getDisplayNumber(realVictim, participants)} ya puede hablar libremente.`, '');
        professionalResponse(sock, chat, text, [victim, realVictim]).catch(() => { });
    }
};
