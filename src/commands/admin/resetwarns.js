const { isAdmin, isOwner, getTarget, getCleanNumber, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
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

        const victim = getTarget(m);

        const dbConfig = getGroupConfig(chat);
        const warns = dbConfig.warns || {};

        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const sender = m.sender || m.key.participant || m.participant;

        // --- 🔎 RESOLUCIÓN DE IDENTIDAD (LID -> PN) ---
        let realVictim = resolveJid(victim);
        if (realVictim.endsWith('@lid')) {
            const p = participants.find(p => p.lid === realVictim || p.id === realVictim);
            if (p && p.id.endsWith('@s.whatsapp.net')) realVictim = p.id;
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
        await updateGroupConfig(chat, 'warns', warns);

        await professionalResponse(sock, chat, `✅ Se han eliminado todas las advertencias de ${getDisplayNumber(victimJid, participants)}.`, [victimJid], { quoted: m });
    }
};
