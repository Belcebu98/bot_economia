const { professionalResponse, getCachedMetadata, getDisplayNumber } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'baltop',
    aliases: ['leaderboard', 'ricachones', 'ranking'],
    description: 'Muestra a los usuarios más ricos del servidor.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;

        // Obtener participantes actuales
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        // Consultar Datos desde SQLite (Memoria Global)
        let topUsers = Object.values(global.db.users);
        topUsers.sort((a, b) => {
            const wealthB = (b.economy?.wallet || 0) + (b.economy?.bank || 0);
            const wealthA = (a.economy?.wallet || 0) + (a.economy?.bank || 0);
            return wealthB - wealthA;
        });
        topUsers = topUsers.slice(0, 10);

        if (!topUsers || topUsers.length === 0) {
            return professionalResponse(sock, chat, '⚠️ No hay datos suficientes para el ranking.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        // Construir tabla visual
        let text = `💰 *LOS MÁS RICOS DEL SERVER*\n\n`;

        const mentionsList = [m.sender || m.key.participant || m.participant];

        topUsers.forEach((user, index) => {
            // Formatear valor a mostrar
            const totalWealth = (user.economy?.wallet || 0) + (user.economy?.bank || 0);
            const displayVal = `${totalWealth.toLocaleString()} 🪙`;

            // Emoji Medalla
            const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `\`${index + 1}\``;

            // Resolver Nombre
            let displayName = user.name || 'Usuario';
            // Intentar matchearlo con getDisplayNumber si tenemos el PN
            if (user.id) {
                const pn = user.id.includes('@') ? user.id : `${user.id}@s.whatsapp.net`;
                displayName = getDisplayNumber(pn, participants) || displayName;
                mentionsList.push(pn);
            }

            text += `${medal} ${displayName}  ➞  *${displayVal}*\n`;
        });

        const card = style.createCard(`🏆 L E A D E R B O A R D 🏆`, text);
        professionalResponse(sock, chat, card, mentionsList, { quoted: m }).catch(() => { });
    }
};
