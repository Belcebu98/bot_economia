const { getGroupConfig, updateGroupConfig, resolveJid } = require('../../utils/db');
const { isAdmin, isOwner, getTarget, getCleanNumber, getDisplayNumber, getCachedMetadata, invalidateMetadataCache, professionalResponse, findParticipant } = require('../../utils/group');
const style = require('../../utils/style');
const logger = require('../../utils/logger');

module.exports = {
    name: 'warn',
    aliases: ['advertir', 'advertencia'],
    description: 'Da una advertencia a un usuario (3 = expulsión)',
    adminOnly: true,
    botAdminRequired: true,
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
        if (!hasExplicitTarget || !victim) return professionalResponse(sock, m, '⚠️ Menciona o responde a alguien para advertir.', [sender], { quoted: m });

        // --- 🔎 IDENTIDAD EXACTA DEL GRUPO (Sea LID o PN) ---
        let realVictim = victim;
        const found = findParticipant(participants, victim);
        if (found) {
            realVictim = found.id;
        } else {
            realVictim = resolveJid(victim);
        }
        const num = getCleanNumber(realVictim);

        if (num === getCleanNumber(sender)) return professionalResponse(sock, m, '⚠️ No puedes advertirte a ti mismo.', [sender], { quoted: m });
        if (isOwner(realVictim) || isAdmin(participants, realVictim)) return professionalResponse(sock, m, '❌ No puedes advertir a Admins u Owners.', [sender], { quoted: m });

        const dbConfig = getGroupConfig(chat);
        const maxWarns = Math.max(1, parseInt(dbConfig.maxWarns, 10) || 3);
        const warns = dbConfig.warns || {};
        
        // Usar JID completo como clave principal, pero permitir fallback al número limpio
        const count = (warns[realVictim] || warns[num] || 0) + 1;
        warns[realVictim] = count;
        if (num !== realVictim) delete warns[num]; // Migrar al nuevo formato si existe el viejo

        if (count >= maxWarns) {
            try {
                await sock.groupParticipantsUpdate(chat, [realVictim], 'remove');
                delete warns[num];
                await updateGroupConfig(chat, { warns });
                invalidateMetadataCache(chat);
                professionalResponse(sock, m, style.createCard('Expulsado por Warns', `🔥 ${getDisplayNumber(realVictim, participants)} fue expulsado (${maxWarns}/${maxWarns} advertencias).`, ''), [victim, realVictim, sender]).catch(() => { });
            } catch (e) {
                await updateGroupConfig(chat, { warns });
                professionalResponse(sock, m, `⚠️ ${getDisplayNumber(realVictim, participants)} llegó a ${maxWarns}/${maxWarns} advertencias pero no pude expulsarlo: ${e.message}`).catch(() => { });
            }
        } else {
            await updateGroupConfig(chat, { warns });
            const text = style.createCard('Advertencia', `👤 ${getDisplayNumber(realVictim, participants)}\n⚠️ Advertencias: ${count}/${maxWarns}`, '¡Cumple las reglas!');
            professionalResponse(sock, m, text, [victim, realVictim, sender], { quoted: m }).catch(() => { });
        }
    }
};
