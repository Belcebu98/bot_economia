const { getTarget, getCleanNumber, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const { getUser } = require('../../utils/db');
const style = require('../../utils/style');

module.exports = {
    name: 'perfil',
    aliases: ['profile', 'stats', 'me'],
    description: 'Muestra tu perfil o el de otro usuario con tus estadísticas',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const victimJid = getTarget(m);
        const victimClean = getCleanNumber(victimJid);

        let participants = [];
        if (chat.endsWith('@g.us')) {
            const meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
        }

        const user = getUser(victimClean);
        const groupStats = user.groupStats ? (user.groupStats.get ? user.groupStats.get(chat) : user.groupStats[chat]) : null;

        let res = `👤 *USUARIO:* ${getDisplayNumber(victimJid, participants)}\n`;
        res += `🎭 *ROL:* ${user.role || 'Usuario'}\n`;
        res += `📝 *BIO:* ${user.bio || 'Sin biografía'}\n\n`;

        res += `📍 *ESTADÍSTICAS EN ESTE GRUPO:*\n`;
        res += `📩 Mensajes: ${groupStats?.messages || 0}\n`;
        res += `⚔️ Comandos: ${groupStats?.commands || 0}\n\n`;

        res += `🌍 *ESTADÍSTICAS GLOBALES:*\n`;
        res += `📩 Mensajes: ${user.messages || 0}\n`;
        res += `⚔️ Comandos: ${user.commands || 0}\n`;
        res += `🕒 Visto: ${user.lastSeen ? new Date(user.lastSeen).toLocaleDateString() : 'Nunca'}`;

        const text = style.createCard('Perfil de Usuario', res, 'Bot - Jaime Premium System');
        await professionalResponse(sock, chat, text, [victimJid], { quoted: m });
    }
};
