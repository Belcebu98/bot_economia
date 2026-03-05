const { isAdmin, isOwner, getTarget, getCleanNumber, getDisplayNumber, getCachedMetadata, professionalResponse, findParticipant } = require('../../utils/group');
const { getGroupConfig, updateGroupConfig, resolveJid } = require('../../utils/db');
const config = require('../../config/index');

module.exports = {
    name: 'resetwarns',
    aliases: ['limpiarwarns', 'rewarns'],
    description: 'Elimina todas las advertencias de un usuario',
    adminOnly: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;

        const hasQuotedTarget = Boolean(m?.message?.extendedTextMessage?.contextInfo?.participant || m?.quoted?.sender);
        const hasMentionTarget = Boolean((m?.mentioned && m.mentioned.length > 0) || m?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.length);
        const hasNumericTargetInArgs = args.some(a => /\d{7,20}/.test(a || ''));
        const hasExplicitTarget = hasQuotedTarget || hasMentionTarget || hasNumericTargetInArgs;

        const victim = getTarget(m, args);
        if (!hasExplicitTarget || !victim) {
            return professionalResponse(sock, chat, '⚠️ Indica a quién limpiar las advertencias.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        const dbConfig = getGroupConfig(chat);
        const warns = dbConfig.warns || {};

        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const sender = m.sender || m.key.participant || m.participant;

        // --- 🔎 IDENTIDAD EXACTA DEL GRUPO (Sea LID o PN) ---
        let realVictim = victim;
        const found = findParticipant(participants, victim);
        if (found) {
            realVictim = found.id;
        } else {
            realVictim = resolveJid(victim);
        }
        const num = getCleanNumber(realVictim);

        if (!num) return professionalResponse(sock, chat, '⚠️ Indica a quién limpiar las advertencias.', [m.sender || m.key.participant || m.participant], { quoted: m });

        if (num === getCleanNumber(sender) && !isOwner(sender, config.owners)) {
            return professionalResponse(sock, chat, '❌ Los Administradores no pueden limpiar sus propias advertencias. Solo un Dueño puede hacerlo.', [sender], { quoted: m });
        }

        // Limpiar por número limpio y por JID completo (compatibilidad multi-ID)
        const victimJid = num + '@s.whatsapp.net';
        const hasWarns = warns[num] || warns[victimJid] || warns[realVictim];

        if (!hasWarns) {
            return professionalResponse(sock, chat, '❌ Este usuario no tiene advertencias para limpiar.', [sender], { quoted: m });
        }

        delete warns[num];
        delete warns[victimJid];
        delete warns[realVictim];
        await updateGroupConfig(chat, { warns });

        await professionalResponse(sock, chat, `✅ Se han eliminado todas las advertencias de ${getDisplayNumber(victimJid, participants)}.`, [victimJid], { quoted: m });
    }
};
