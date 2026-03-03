const { getGroupConfig, updateGroupConfig, resolveJid } = require('../../utils/db');
const { isAdmin, isOwner, getTarget, getCleanNumber, getDisplayNumber, getCachedMetadata, invalidateMetadataCache, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');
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

        const victim = getTarget(m);
        if (!victim) return professionalResponse(sock, chat, '⚠️ Menciona o responde a alguien para advertir.', [sender], { quoted: m });

        // --- 🔎 IDENTIDAD EXACTA DEL GRUPO ---
        let realVictim = victim;
        let resolvedPN = resolveJid(victim);

        const p = participants.find(part =>
            part.id === victim || part.lid === victim ||
            part.id === resolvedPN || part.lid === resolvedPN
        );
        if (p?.id) realVictim = p.id; else realVictim = resolvedPN;
        const num = getCleanNumber(realVictim);

        if (num === getCleanNumber(sender)) return professionalResponse(sock, chat, '⚠️ No puedes advertirte a ti mismo.', [sender], { quoted: m });
        if (isOwner(realVictim, config.owners) || isAdmin(participants, realVictim)) return professionalResponse(sock, chat, '❌ No puedes advertir a Admins u Owners.', [sender], { quoted: m });

        const dbConfig = getGroupConfig(chat);
        const warns = dbConfig.warns || {};
        const count = (warns[num] || 0) + 1;
        warns[num] = count;

        if (count >= 3) {
            try {
                await sock.groupParticipantsUpdate(chat, [realVictim], 'remove');
                delete warns[num];
                await updateGroupConfig(chat, 'warns', warns);
                invalidateMetadataCache(chat);
                professionalResponse(sock, chat, style.createCard('Expulsado por Warns', `🔥 ${getDisplayNumber(realVictim, participants)} fue expulsado (3/3 advertencias).`, ''), [victim, realVictim, sender]).catch(() => { });
            } catch (e) {
                await updateGroupConfig(chat, 'warns', warns);
                professionalResponse(sock, chat, `⚠️ ${getDisplayNumber(realVictim, participants)} llegó a 3/3 advertencias pero no pude expulsarlo: ${e.message}`).catch(() => { });
            }
        } else {
            await updateGroupConfig(chat, 'warns', warns);
            const text = style.createCard('Advertencia', `👤 ${getDisplayNumber(realVictim, participants)}\n⚠️ Advertencias: ${count}/3`, '¡Cumple las reglas!');
            professionalResponse(sock, chat, text, [victim, realVictim, sender], { quoted: m }).catch(() => { });
        }
    }
};
