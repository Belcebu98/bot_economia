const { isAdmin, isOwner, getTarget, getCleanNumber, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');
const { resolveJid, getGroupConfig, updateGroupConfig } = require('../../utils/db');
const style = require('../../utils/style');

module.exports = {
    name: 'unwarn',
    aliases: ['quitarwarn', 'perdonar'],
    description: 'Quita una advertencia a un usuario',
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const sender = m.sender || m.key.participant || m.participant || (m.key.fromMe ? sock.user.id : null);

        if (!isAdmin(participants, sender)) {
            return professionalResponse(sock, chat, '❌ Solo los *Administradores* u *Owners* pueden usar este comando.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        const victim = getTarget(m);
        if (!victim) return professionalResponse(sock, chat, '⚠️ Indica a quién quitar la advertencia (menciona o responde).', [m.sender || m.key.participant || m.participant], { quoted: m });

        // --- 🔎 RESOLUCIÓN DE IDENTIDAD (LID -> PN) ---
        let realVictim = resolveJid(victim);
        if (realVictim.endsWith('@lid')) {
            const p = participants.find(p => p.lid === realVictim || p.id === realVictim);
            if (p && p.id.endsWith('@s.whatsapp.net')) realVictim = p.id;
        }

        if (getCleanNumber(realVictim) === getCleanNumber(sender) && !isOwner(sender, config.owners)) {
            return professionalResponse(sock, chat, '❌ Los Administradores no pueden quitarse las advertencias a sí mismos. Solo un Dueño puede hacerlo.', [sender], { quoted: m });
        }

        const num = getCleanNumber(realVictim);
        const dbConfig = getGroupConfig(chat);
        const warns = dbConfig.warns || {};

        // Buscar por número limpio resuelto o JIDs (compatibilidad)
        let count = parseInt(warns[num] || warns[victim] || warns[realVictim] || 0);

        if (count > 0) {
            const newCount = count - 1;

            // Limpiar posibles entradas redundantes
            delete warns[victim];
            delete warns[realVictim];
            if (newCount <= 0) {
                delete warns[num];
            } else {
                warns[num] = newCount;
            }

            updateGroupConfig(chat, 'warns', warns).catch(() => { });

            const content = `👤 USUARIO: ${getDisplayNumber(realVictim, participants)}\n⚠️ ADVERTENCIAS: ${count}/3\n\n✅ Se ha retirado una advertencia.`;
            const text = style.createCard('Advertencia Removida', content, '¡Sigue portándote bien!');

            professionalResponse(sock, chat, text, [victim, realVictim, sender], { quoted: m }).catch(() => { });
        } else {
            return professionalResponse(sock, chat, '❌ Este usuario no tiene advertencias.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }
    }
};
