const { isAdmin, isOwner, botAdmin, getTarget, getCleanNumber, getDisplayNumber, getCachedMetadata, invalidateMetadataCache, professionalResponse } = require('../../utils/group');
const { resolveJid } = require('../../utils/db');
const config = require('../../config/index');
const style = require('../../utils/style');

module.exports = {
    name: 'promover',
    aliases: ['promote', 'daradmin'],
    description: 'Da administrador a un usuario',
    adminOnly: true,
    botAdminRequired: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        let victim = getTarget(m);
        if (!victim || victim === chat) return professionalResponse(sock, chat, '⚠️ Menciona o responde a alguien para promoverlo.', [m.sender || m.key.participant || m.participant], {quoted: m});

        // --- 🔎 RESOLUCIÓN DE IDENTIDAD (LID -> PN) ---
        let realVictim = resolveJid(victim);
        if (realVictim.endsWith('@lid')) {
            const p = participants.find(p => p.lid === realVictim || p.id === realVictim);
            if (p && p.id.endsWith('@s.whatsapp.net')) realVictim = p.id;
        }

        try {
            await sock.groupParticipantsUpdate(chat, [realVictim], 'promote');
            invalidateMetadataCache(chat); // Actualizar permisos en memoria
            const text = style.createCard('Membresía Admin', `✅ ${getDisplayNumber(realVictim, participants)} ha sido ascendido a *Administrador*.`, '¡Felicidades!');
            await professionalResponse(sock, chat, text, [victim, realVictim]);
        } catch (e) {
            await professionalResponse(sock, chat, '❌ Error: No pude dar admin. Revisa si tengo permisos.', [m.sender || m.key.participant || m.participant], {quoted: m});
        }
    }
};
