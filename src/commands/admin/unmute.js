const { getGroupConfig, updateGroupConfig, resolveJid } = require('../../utils/db');
const { getTarget, getCleanNumber, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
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
        if (!victim || victim === chat) return professionalResponse(sock, chat, '⚠️ Menciona o responde a alguien para desilenciar.', [m.sender || m.key.participant], { quoted: m });

        let realVictim = resolveJid(victim);
        if (realVictim.endsWith('@lid')) {
            const p = participants.find(p => p.lid === victim || p.lid === realVictim);
            if (p?.id) realVictim = p.id;
        }
        const num = getCleanNumber(realVictim);

        const dbConfig = getGroupConfig(chat);
        const before = dbConfig.mutedUsers || [];

        const targetClean = getCleanNumber(realVictim);

        const after = before.filter(u => {
            const uClean = getCleanNumber(u);
            const uJid = resolveJid(u);
            const uCleanResolved = getCleanNumber(uJid);

            // No filtrar (mantener) si no coincide con nada de la víctima
            return u !== victim &&
                u !== realVictim &&
                uClean !== targetClean &&
                uCleanResolved !== targetClean &&
                uJid !== realVictim;
        });

        if (before.length === after.length) return professionalResponse(sock, chat, '❌ Este usuario no está silenciado.', [m.sender || m.key.participant], { quoted: m });

        await updateGroupConfig(chat, 'mutedUsers', after);
        const text = style.createCard('Silencio Removido', `🔊 ${getDisplayNumber(realVictim, participants)} ya puede hablar libremente.`, '');
        professionalResponse(sock, chat, text, [victim, realVictim]).catch(() => { });
    }
};
