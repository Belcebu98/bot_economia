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
        if (!victim || victim === chat) return professionalResponse(sock, chat, '⚠️ Menciona o responde a alguien para desvetar.', [sender], { quoted: m });

        let realVictim = resolveJid(victim);
        const num = getCleanNumber(realVictim);

        const user = getUser(num);
        if (!user.ban) return professionalResponse(sock, chat, '❌ Este usuario no está vetado.', [sender], { quoted: m });

        user.ban = false;
        const cacheKey = user.lid || user.jid;
        global.db.users[cacheKey] = user;

        const metadata = await getCachedMetadata(sock, chat);
        const text = style.createCard('Veto Levantado', `✅ ${getDisplayNumber(realVictim, metadata?.participants || [])} ya puede usar el bot globalmente.`, '');
        professionalResponse(sock, chat, text, [victim, realVictim, sender], { quoted: m }).catch(() => { });
    }
};
