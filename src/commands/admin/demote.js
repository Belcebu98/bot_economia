const { isAdmin, isOwner, botAdmin, getTarget, getCleanNumber, getDisplayNumber, getCachedMetadata, invalidateMetadataCache, professionalResponse } = require('../../utils/group');
const { resolveJid } = require('../../utils/db');
const config = require('../../config/index');
const style = require('../../utils/style');

module.exports = {
    name: 'degradar',
    aliases: ['demote', 'quitaradmin'],
    description: 'Quita el administrador a un usuario',
    adminOnly: true,
    botAdminRequired: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        let victim = getTarget(m);
        if (!victim || victim === chat) return professionalResponse(sock, chat, '⚠️ Menciona o responde a alguien para degradarlo.', [m.sender || m.key.participant || m.participant], {quoted: m});

        // --- 🔎 RESOLUCIÓN DE IDENTIDAD (LID -> PN) ---
        let realVictim = resolveJid(victim);
        if (realVictim.endsWith('@lid')) {
            const p = participants.find(p => p.lid === realVictim || p.id === realVictim);
            if (p && p.id.endsWith('@s.whatsapp.net')) realVictim = p.id;
        }

        try {
            await sock.groupParticipantsUpdate(chat, [realVictim], 'demote');
            invalidateMetadataCache(chat); // Actualizar permisos en memoria
            const text = style.createCard('Cargo Removido', `✅ ${getDisplayNumber(realVictim, participants)} ya no es Administrador.`, 'Actualización de Rango');
            await professionalResponse(sock, chat, text, [victim, realVictim]);
        } catch (e) {
            await professionalResponse(sock, chat, '❌ Error: No pude quitar el admin. Revisa mis permisos.', [m.sender || m.key.participant || m.participant], {quoted: m});
        }
    }
};
