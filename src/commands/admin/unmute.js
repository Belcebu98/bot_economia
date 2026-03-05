const { getGroupConfig, updateGroupConfig, resolveJid } = require('../../utils/db');
const { getTarget, getCleanNumber, getDisplayNumber, getCachedMetadata, professionalResponse, findParticipant } = require('../../utils/group');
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

        const hasQuotedTarget = Boolean(m?.message?.extendedTextMessage?.contextInfo?.participant || m?.quoted?.sender);
        const hasMentionTarget = Boolean((m?.mentioned && m.mentioned.length > 0) || m?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.length);
        const hasNumericTargetInArgs = args.some(a => /\d{7,20}/.test(a || ''));
        const hasExplicitTarget = hasQuotedTarget || hasMentionTarget || hasNumericTargetInArgs;

        const victim = getTarget(m, args);
        if (!hasExplicitTarget || !victim || victim === chat) return professionalResponse(sock, chat, '⚠️ Menciona o responde a alguien para desilenciar.', [m.sender || m.key.participant], { quoted: m });

        let realVictim = victim;
        const found = findParticipant(participants, victim);
        if (found) {
            realVictim = found.id;
        } else {
            realVictim = resolveJid(victim);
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

        await updateGroupConfig(chat, { mutedUsers: after });
        const text = style.createCard('Silencio Removido', `🔊 ${getDisplayNumber(realVictim, participants)} ya puede hablar libremente.`, '');
        professionalResponse(sock, chat, text, [victim, realVictim]).catch(() => { });
    }
};
