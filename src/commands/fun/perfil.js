const { getTarget, getCleanNumber, formatPhoneNumber, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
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
        const displayName = getDisplayNumber(victimJid, participants);
        const formattedNum = formatPhoneNumber(victimJid);

        let res = `👤 *USUARIO:* ${displayName}\n`;
        if (displayName !== formattedNum && displayName !== `@${victimClean}`) {
            res += `📱 *NÚMERO:* ${formattedNum}\n`;
        }
        res += `\n`;

        res += `🌍 *ESTADÍSTICAS GLOBALES:*\n`;
        res += `📩 Mensajes: ${user.countMsg || 0}\n`;
        res += `🕒 Visto: ${user.lastMsg ? new Date(user.lastMsg).toLocaleDateString() : 'Nunca'}\n`;
        res += `🌟 Nivel: ${user.economy?.level || 1}`;

        const text = style.createCard('Perfil de Usuario', res);
        await professionalResponse(sock, chat, text, [victimJid], { quoted: m });
    }
};
