const { getGroupConfig, updateGroupConfig, resolveJid } = require('../../utils/db');
const { getCleanNumber, isOwner, getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');
const style = require('../../utils/style');

module.exports = {
    name: 'ban',
    description: 'Veta a un usuario del uso del bot en este grupo (Solo OWNER).',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        if (!isOwner(sender, config.owners)) return professionalResponse(sock, chat, '❌ Solo el Owner puede usar este comando.', [sender], { quoted: m });

        const victim = getTarget(m);
        if (!victim || victim === chat) return professionalResponse(sock, chat, '⚠️ Menciona o responde a alguien para vetar.', [sender], { quoted: m });

        let realVictim = resolveJid(victim);
        if (realVictim.endsWith('@lid')) {
            const metadata = await getCachedMetadata(sock, chat);
            const p = metadata?.participants?.find(p => p.lid === victim || p.lid === realVictim);
            if (p?.id) realVictim = p.id;
        }
        const num = getCleanNumber(realVictim);

        if (isOwner(realVictim, config.owners)) return professionalResponse(sock, chat, '❌ No puedes vetar a un Owner del bot.', [sender], { quoted: m });

        const user = getUser(num);
        if (user.ban) return professionalResponse(sock, chat, '⚠️ Este usuario ya está vetado globalmente.', [sender], { quoted: m });

        user.ban = true;
        global.db.users[num] = user;

        const metadata = await getCachedMetadata(sock, chat);
        const text = style.createCard('Usuario Vetado (Global)', `🚫 ${getDisplayNumber(realVictim, metadata?.participants || [])} ha sido vetado del bot de forma global.`, '');
        professionalResponse(sock, chat, text, [victim, realVictim, sender], { quoted: m }).catch(() => { });
    }
};
