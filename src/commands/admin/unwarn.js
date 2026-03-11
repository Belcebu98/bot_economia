const { getGroupConfig, updateGroupConfig, resolveJid } = require('../../utils/db');
const { isOwner, getTarget, getCleanNumber, getDisplayNumber, getCachedMetadata, professionalResponse, findParticipant } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'unwarn',
    aliases: ['quitarwarn', 'perdonar'],
    description: 'Quita una advertencia a un usuario',
    adminOnly: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;
        const metadata = m.groupMetadata || await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        const hasQuotedTarget = Boolean(m?.message?.extendedTextMessage?.contextInfo?.participant || m?.quoted?.sender);
        const hasMentionTarget = Boolean((m?.mentioned && m.mentioned.length > 0) || m?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.length);
        const hasNumericTargetInArgs = args.some(a => /\d{7,20}/.test(a || ''));
        const hasExplicitTarget = hasQuotedTarget || hasMentionTarget || hasNumericTargetInArgs;

        const victim = getTarget(m, args);
        if (!hasExplicitTarget || !victim) return professionalResponse(sock, m, '⚠️ Menciona o responde a alguien para quitarle la advertencia.', [sender], { quoted: m });

        let realVictim = victim;
        const found = findParticipant(participants, victim);
        if (found) {
            realVictim = found.id;
        } else {
            realVictim = resolveJid(victim);
        }
        const num = getCleanNumber(realVictim);

        if (num === getCleanNumber(sender) && !isOwner(sender)) {
            return professionalResponse(sock, m, '❌ No puedes quitarte advertencias a ti mismo.', [sender], { quoted: m });
        }

        const groupConfig = getGroupConfig(chat);
        const maxWarns = Math.max(1, parseInt(groupConfig.maxWarns, 10) || 3);
        const warns = groupConfig.warns || {};
        const count = warns[realVictim] || warns[num] || 0;

        if (count <= 0) return professionalResponse(sock, m, '❌ Este usuario no tiene advertencias.', [sender], { quoted: m });

        const newCount = count - 1;
        if (newCount <= 0) {
            delete warns[num];
            delete warns[realVictim];
        } else {
            warns[realVictim] = newCount;
            if (num !== realVictim) delete warns[num];
        }

        await updateGroupConfig(chat, { warns });

        const text = style.createCard('Advertencia Removida',
            `👤 ${getDisplayNumber(realVictim, participants)}\n⚠️ Advertencias: ${newCount}/${maxWarns}${newCount === 0 ? '\n🎉 ¡Sin advertencias!' : ''}`, '');
        professionalResponse(sock, m, text, [victim, realVictim, sender], { quoted: m }).catch(() => { });
    }
};
