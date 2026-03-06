const { getGroupConfig, updateGroupConfig, resolveJid } = require('../../utils/db');
const { isAdmin, isOwner, isSupremeOwner, getTarget, getCleanNumber, getDisplayNumber, getCachedMetadata, professionalResponse, findParticipant, botAdmin } = require('../../utils/group');
const config = require('../../config/index');
const style = require('../../utils/style');

module.exports = {
    name: 'mute',
    aliases: ['silenciar'],
    description: 'Silencia a un usuario (el bot borrará sus mensajes)',
    adminOnly: true,
    botAdminRequired: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;
        const chat = m.key.remoteJid;
        const metadata = m.groupMetadata || await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        const hasQuotedTarget = Boolean(m?.message?.extendedTextMessage?.contextInfo?.participant || m?.quoted?.sender);
        const hasMentionTarget = Boolean((m?.mentioned && m.mentioned.length > 0) || m?.message?.extendedTextMessage?.contextInfo?.mentionedJid?.length);
        const hasNumericTargetInArgs = args.some(a => /\d{7,20}/.test(a || ''));
        const hasExplicitTarget = hasQuotedTarget || hasMentionTarget || hasNumericTargetInArgs;

        const victim = getTarget(m, args);
        if (!hasExplicitTarget || !victim || victim === chat) return professionalResponse(sock, chat, '⚠️ Menciona o responde a alguien para silenciar.', [m.sender || m.key.participant], { quoted: m });

        let realVictim = victim;
        const found = findParticipant(participants, victim);
        if (found) {
            realVictim = found.id;
        } else {
            realVictim = resolveJid(victim);
        }
        const num = getCleanNumber(realVictim);
        const sender = m.sender || m.key.participant;

        // El owner supremo NUNCA puede ser muteado
        if (isSupremeOwner(realVictim)) {
            return professionalResponse(sock, chat, '❌ No se puede silenciar al Owner Supremo.', [sender], { quoted: m });
        }

        // Solo el owner puede silenciar a otros owners
        if (isOwner(realVictim, config.owners) && !m.isOwner) {
            return professionalResponse(sock, chat, '❌ Solo el Owner puede silenciar a Owners.', [sender], { quoted: m });
        }

        // Un admin no puede silenciar a otro admin (solo owner puede)
        const victimIsAdmin = isAdmin(participants, realVictim);
        if (victimIsAdmin && !m.isOwner) {
            return professionalResponse(sock, chat, '❌ Solo el Owner puede silenciar a Administradores.', [sender], { quoted: m });
        }

        const dbConfig = getGroupConfig(chat);
        const mutedUsers = dbConfig.mutedUsers || [];

        const targetClean = getCleanNumber(realVictim);
        const isAlreadyMuted = mutedUsers.some(u => {
            const uClean = getCleanNumber(u);
            const uJid = resolveJid(u);
            const uCleanResolved = getCleanNumber(uJid);
            return u === victim || u === realVictim || uClean === targetClean || uCleanResolved === targetClean || uJid === realVictim;
        });

        if (isAlreadyMuted) return professionalResponse(sock, chat, '⚠️ Este usuario ya está silenciado.', [m.sender || m.key.participant], { quoted: m });

        mutedUsers.push(realVictim);
        await updateGroupConfig(chat, { mutedUsers });

        const text = style.createCard('Usuario Silenciado', `🔇 ${getDisplayNumber(realVictim, participants)} ha sido silenciado. Sus mensajes serán eliminados.`, '');
        professionalResponse(sock, chat, text, [victim, realVictim, m.sender]).catch(() => { });
    }
};
