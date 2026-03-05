const { isAdmin, isOwner, botAdmin, getTarget, getCleanNumber, getDisplayNumber, getCachedMetadata, invalidateMetadataCache, professionalResponse, findParticipant } = require('../../utils/group');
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
        const sender = m.sender || m.key.participant || m.participant || chat;
        // Reusar metadata del handler si está disponible
        const metadata = m.groupMetadata || await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        const hasQuotedTarget = Boolean(m?.message?.extendedTextMessage?.contextInfo?.participant || m?.quoted?.sender);
        const hasMentionTarget = Boolean((m?.mentioned && m.mentioned.length > 0) || m?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.length);
        const hasNumericTargetInArgs = args.some(a => /\d{7,20}/.test(a || ''));
        const hasExplicitTarget = hasQuotedTarget || hasMentionTarget || hasNumericTargetInArgs;

        let victim = getTarget(m, args);
        if (!hasExplicitTarget || !victim || victim === chat) return professionalResponse(sock, chat, '⚠️ Menciona o responde a alguien para promoverlo.\nEjemplo: `.promover @usuario`', [m.sender || m.key.participant || m.participant], { quoted: m });

        // Protección: no promoverte a ti mismo
        if (getCleanNumber(victim) === getCleanNumber(sender) && !m.isOwner) {
            return professionalResponse(sock, chat, '⚠️ No puedes promoverte a ti mismo.', [sender], { quoted: m });
        }

        // --- 🔎 RESOLUCIÓN DE IDENTIDAD (LID -> PN) ---
        // --- 🔎 IDENTIDAD EXACTA DEL GRUPO ---
        let realVictim = victim;
        const foundParticipant = findParticipant(participants, victim);

        if (foundParticipant) {
            realVictim = foundParticipant.id;
        } else {
            // Fallback
            let resolvedPN = resolveJid(victim);
            realVictim = resolvedPN;
        }

        // Protección: validar si ya es admin
        if (isAdmin(participants, realVictim)) {
            return professionalResponse(sock, chat, `⚠️ ${getDisplayNumber(realVictim, participants)} ya es Administrador.`, [victim, realVictim], { quoted: m });
        }

        // Protección: no promover Owners (no tiene sentido)
        if (isOwner(realVictim, config.owners)) {
            return professionalResponse(sock, chat, '⚠️ El Owner del bot ya tiene todos los privilegios.', [victim, realVictim], { quoted: m });
        }

        try {
            await sock.groupParticipantsUpdate(chat, [realVictim], 'promote');
            invalidateMetadataCache(chat);
            const text = style.createCard('Membresía Admin', `✅ ${getDisplayNumber(realVictim, participants)} ha sido ascendido a *Administrador*.`, '¡Felicidades!');
            await professionalResponse(sock, chat, text, [victim, realVictim, sender]);
        } catch (e) {
            await professionalResponse(sock, chat, '❌ No pude dar admin. Asegúrate de que **el bot es Administrador** en este grupo.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }
    }
};
