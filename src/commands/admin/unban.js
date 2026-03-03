const { getGroupConfig, updateGroupConfig, resolveJid } = require('../../utils/db');
const { getCleanNumber, isOwner, getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');
const style = require('../../utils/style');

module.exports = {
    name: 'unban',
    description: 'Levanta el veto del bot a un usuario (Solo OWNER).',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        if (!isOwner(sender, config.owners)) return professionalResponse(sock, chat, '❌ Solo el Owner puede usar este comando.', [sender], { quoted: m });

        const victim = getTarget(m);
        if (!victim || victim === chat) return professionalResponse(sock, chat, '⚠️ Menciona o responde a alguien para desvetar.', [sender], { quoted: m });

        let realVictim = resolveJid(victim);
        const num = getCleanNumber(realVictim);

        const dbConfig = getGroupConfig(chat);
        const before = dbConfig.bannedUsers || [];
        const after = before.filter(u => u !== realVictim && u !== num && u !== victim);

        if (before.length === after.length) return professionalResponse(sock, chat, '❌ Este usuario no está vetado.', [sender], { quoted: m });

        await updateGroupConfig(chat, 'bannedUsers', after);

        const metadata = await getCachedMetadata(sock, chat);
        const text = style.createCard('Veto Levantado', `✅ ${getDisplayNumber(realVictim, metadata?.participants || [])} ya puede usar el bot.`, '');
        professionalResponse(sock, chat, text, [victim, realVictim, sender], { quoted: m }).catch(() => { });
    }
};
