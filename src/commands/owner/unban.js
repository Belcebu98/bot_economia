const { getGroupConfig, updateGroupConfig, resolveJid, getUser } = require('../../utils/db');
const { getCleanNumber, isOwner, getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');
const style = require('../../utils/style');

module.exports = {
    name: 'unban',
    description: 'Levanta el veto del bot a un usuario (Solo OWNER).',
    ownerOnly: true,
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        const victim = getTarget(m);
        if (!victim || victim === chat) return professionalResponse(sock, m, '⚠️ Menciona o responde a alguien para desvetar.', [sender], { quoted: m });

        let realVictim = resolveJid(victim);
        const num = realVictim; // Usar ID completo (JID o LID)

        const user = getUser(num);
        if (!user.ban) return professionalResponse(sock, m, '❌ Este usuario no está vetado.', [sender], { quoted: m });

        const { updateUser } = require('../../utils/db');
        updateUser(num, { ban: false });

        const metadata = await getCachedMetadata(sock, chat);
        const text = style.createCard('Veto Levantado', `✯ ${getDisplayNumber(realVictim, metadata?.participants || [])} ya puede usar el bot globalmente.`, '');
        professionalResponse(sock, m, text, [victim, realVictim, sender], { quoted: m }).catch(() => { });
    }
};
