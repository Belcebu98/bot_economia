const { getGroupConfig, updateGroupConfig, resolveJid } = require('../../utils/db');
const { isAdmin, isOwner, isSupremeOwner, getTarget, getCleanNumber, getDisplayNumber, getCachedMetadata, professionalResponse, findParticipant, botAdmin, resolveIdentity } = require('../../utils/group');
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

        const victim = getTarget(m, args);
        const hasExplicitTarget = Boolean(args[0] || m.mentioned?.length || m.quoted?.sender);

        if (!victim || !hasExplicitTarget || victim === chat) return professionalResponse(sock, chat, '⚠️ Menciona o responde a alguien para silenciar.', [m.sender || m.key.participant], { quoted: m });

        const realVictim = resolveIdentity(victim, participants);
        const sender = m.sender || m.key.participant;

        // El owner supremo NUNCA puede ser muteado
        const { isSupremeOwner, isOwner } = require('../../utils/group');
        if (isSupremeOwner(realVictim)) {
            return professionalResponse(sock, chat, '❌ No se puede silenciar al Owner Supremo.', [sender], { quoted: m });
        }

        // Solo el owner puede silenciar a otros owners
        if (isOwner(realVictim) && !m.isOwner) {
            return professionalResponse(sock, chat, '❌ Solo el Owner puede silenciar a otros Owners.', [sender], { quoted: m });
        }

        // Un admin no puede silenciar a otro admin (solo owner puede)
        const victimIsAdmin = isAdmin(participants, realVictim);
        if (victimIsAdmin && !m.isOwner) {
            return professionalResponse(sock, chat, '❌ Solo el Owner puede silenciar a Administradores.', [sender], { quoted: m });
        }

        const dbConfig = getGroupConfig(chat);
        const mutedUsers = dbConfig.mutedUsers || [];

        // --- 🔎 IDENTIFICACIÓN MULTI-ID PARA MÚXIMA EFICACIA ---
        const targetClean = getCleanNumber(realVictim);

        // Buscamos todas las identidades posibles del usuario en el grupo para silenciarlas todas
        const targetIdentities = new Set([realVictim, victim]);
        const pMatch = participants.find(p => {
            const pid = p.id || p.jid || p.lid;
            return pid === realVictim || p.lid === realVictim || getCleanNumber(pid) === targetClean;
        });

        if (pMatch) {
            if (pMatch.id || pMatch.jid) targetIdentities.add(pMatch.id || pMatch.jid);
            if (pMatch.lid) targetIdentities.add(pMatch.lid);
        }

        // Verificar si alguno ya está silenciado
        let alreadyInList = false;
        targetIdentities.forEach(id => {
            if (mutedUsers.includes(id)) alreadyInList = true;
        });

        if (alreadyInList && mutedUsers.length > 0) {
            // Si ya está pero el usuario dice que no va, lo re-añadimos por si acaso
            logger.warn(`[Mute] Usuario ${targetClean} ya estaba en lista, re-asegurando identidades.`);
        }

        // Añadir todas las identidades que no estén
        targetIdentities.forEach(id => {
            if (!mutedUsers.includes(id)) mutedUsers.push(id);
        });

        await updateGroupConfig(chat, { mutedUsers });

        const displayJid = getDisplayNumber(realVictim, participants);
        const text = style.createCard('Usuario Silenciado', `🔇 ${displayJid} ha sido silenciado.\n\n✅ Se han bloqueado todas sus identidades (Número + ID Interno) para asegurar eficacia total.`, '');
        professionalResponse(sock, chat, text, [victim, realVictim, m.sender]).catch(() => { });
    }
};
