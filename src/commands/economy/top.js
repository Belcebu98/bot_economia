const { professionalResponse, getCachedMetadata, getDisplayNumber } = require('../../utils/group');
const User = require('../../models/User'); // DB Mongoose directa para consultas de ranking
const style = require('../../utils/style');

module.exports = {
    name: 'baltop',
    aliases: ['leaderboard', 'ricachones', 'ranking'],
    description: 'Muestra a los usuarios más ricos o con más nivel.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;

        // Obtener participantes actuales (para no mostrar IDs de gente que se fue)
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const activeIds = participants.map(p => p.id);

        // Determinar modo de ranking
        const type = args[0]?.toLowerCase() === 'xp' ? 'xp' : 'wallet';
        const sortQuery = type === 'xp' ? { 'economy.level': -1, 'economy.xp': -1 } : { 'economy.wallet': -1, 'economy.bank': -1 };

        // Consultar Datos (Mongoose o Local)
        let topUsers = [];
        if (global.useLocalDB) {
            const { userCache } = require('../../utils/db');
            topUsers = Object.values(userCache);
            if (type === 'xp') {
                topUsers.sort((a, b) => {
                    const levelDiff = (b.economy?.level || 0) - (a.economy?.level || 0);
                    if (levelDiff !== 0) return levelDiff;
                    return (b.economy?.xp || 0) - (a.economy?.xp || 0);
                });
            } else {
                topUsers.sort((a, b) => {
                    const wealthB = (b.economy?.wallet || 0) + (b.economy?.bank || 0);
                    const wealthA = (a.economy?.wallet || 0) + (a.economy?.bank || 0);
                    return wealthB - wealthA;
                });
            }
            topUsers = topUsers.slice(0, 10);
        } else {
            topUsers = await User.find({})
                .sort(sortQuery)
                .limit(10)
                .lean(); // Faster query without Mongoose Document wrappers
        }

        if (!topUsers || topUsers.length === 0) {
            return professionalResponse(sock, chat, '⚠️ No hay datos suficientes para el ranking.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        // Construir tabla visual
        const typeEmoji = type === 'xp' ? '🌟' : '💰';
        let text = `${type === 'xp' ? 'TOP JUGADORES (Nivel)' : 'LOS MÁS RICOS DEL SERVER'}\n\n`;

        topUsers.forEach((user, index) => {
            // Formatear valor a mostrar
            let displayVal = '';
            if (type === 'xp') {
                displayVal = `Nv.${user.economy?.level || 1} (${user.economy?.xp || 0} XP)`;
            } else {
                const totalWealth = (user.economy?.wallet || 0) + (user.economy?.bank || 0);
                displayVal = `${totalWealth.toLocaleString()} 🪙`;
            }

            // Emoji Medalla
            const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `\`${index + 1}\``;

            // Resolver Nombre
            let displayName = user.name || 'Desconocido';
            // Intentar matchearlo con getDisplayNumber si tenemos el PN
            if (user.id) displayName = getDisplayNumber(user.id + '@s.whatsapp.net', participants) || displayName;

            text += `${medal} ${displayName}  ➞  *${displayVal}*\n`;
        });

        const card = style.createCard(`🏆 L E A D E R B O A R D 🏆`, text);
        professionalResponse(sock, chat, card, [m.sender || m.key.participant || m.participant], { quoted: m }).catch(() => { });
    }
};
