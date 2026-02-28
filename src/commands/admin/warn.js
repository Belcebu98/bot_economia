const { getGroupConfig, updateGroupConfig, resolveJid } = require('../../utils/db');
const { isAdmin, getTarget, getCleanNumber, getDisplayNumber, getCachedMetadata, invalidateMetadataCache, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'warn',
    aliases: ['advertir', 'advertencia'],
    description: 'Da una advertencia a un usuario (3 advertencias = expulsión)',
    adminOnly: true,
    botAdminRequired: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        const victim = getTarget(m);
        if (!victim) return professionalResponse(sock, chat, '⚠️ Indica a quién advertir (menciona o responde).', [m.sender || m.key.participant || m.participant], { quoted: m });

        // --- 🔎 RESOLUCIÓN DE IDENTIDAD PARA ACCIÓN ---
        let realVictim = resolveJid(victim);
        if (realVictim.endsWith('@lid')) {
            const p = participants.find(p => p.lid === realVictim || p.id === realVictim);
            if (p && p.id.endsWith('@s.whatsapp.net')) realVictim = p.id;
        }
        const num = getCleanNumber(realVictim);

        if (num === getCleanNumber(sender)) {
            return professionalResponse(sock, chat, '⚠️ No puedes advertirte a ti mismo.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }
        const dbConfig = getGroupConfig(chat);
        const warns = dbConfig.warns || {};

        let count = parseInt(warns[num] || warns[victim] || warns[realVictim] || 0);
        count++;

        // Guardar siempre por num (Clean Number) para evitar duplicados
        delete warns[victim];
        delete warns[realVictim];
        warns[num] = count;

        if (count >= 3) {
            delete warns[num];
            updateGroupConfig(chat, 'warns', warns).catch(() => { });

            const content = `🔥 USUARIO: ${getDisplayNumber(realVictim, participants)}\n⚠️ ESTADO: EXPULSADO\n📊 MOTIVO: Máximo de advertencias (3/3).`;
            const text = style.createCard('Usuario Expulsado', content, '');

            professionalResponse(sock, chat, text, [victim, realVictim, sender]).catch(() => { });

            try {
                sock.groupParticipantsUpdate(chat, [realVictim], 'remove').catch(() => { });
                invalidateMetadataCache(chat); // Limpiar memoria
            } catch (e) {
                professionalResponse(sock, chat, '⚠️ No pude expulsar al usuario porque no soy Administrador.').catch(() => { });
            }
        } else {
            updateGroupConfig(chat, 'warns', warns).catch(() => { });

            const content = `👤 USUARIO: ${getDisplayNumber(realVictim, participants)}\n⚠️ ADVERTENCIAS: ${count}/3\n\n⚖️ Al llegar a 3 serás expulsado automáticamente.`;
            const text = style.createCard('Advertencia', content, '¡Cumple las reglas!');

            professionalResponse(sock, chat, text, [victim, realVictim, sender], { quoted: m }).catch(() => { });
        }
    }
};
