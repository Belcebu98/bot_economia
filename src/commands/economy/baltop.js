const { professionalResponse, getCachedMetadata, getDisplayNumber, getCleanNumber } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'baltop',
    aliases: ['leaderboard', 'ricachones', 'ranking'],
    description: 'Muestra a los usuarios más ricos del servidor o globalmente.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const isGroup = chat.endsWith('@g.us');
        const mode = (args[0] || '').toLowerCase();
        const isGlobal = mode === 'global' || mode === 'all';

        // 1. Obtener participantes si es en grupo
        let metadata = null;
        let pClean = new Set();
        if (isGroup) {
            metadata = await getCachedMetadata(sock, chat);
            (metadata?.participants || []).forEach(p => {
                const id = p.id || p.jid;
                if (id) pClean.add(getCleanNumber(id));
            });
        }

        // 2. Consultar y Filtrar Usuarios
        let topUsers = Object.values(global.db.users);

        if (isGroup && !isGlobal) {
            // Filtrar solo los que están en este grupo
            topUsers = topUsers.filter(u => pClean.has(u.id));
        }

        // 3. Ordenar por riqueza total
        topUsers.sort((a, b) => {
            const wealthB = (b.economy?.wallet || 0) + (b.economy?.bank || 0);
            const wealthA = (a.economy?.wallet || 0) + (a.economy?.bank || 0);
            return wealthB - wealthA;
        });

        topUsers = topUsers.slice(0, 10);

        if (!topUsers || topUsers.length === 0) {
            return professionalResponse(sock, chat, '⚠️ No hay datos suficientes para el ranking.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        // 4. Construir el ranking visual
        const titleText = isGlobal ? 'MÁS RICOS (GLOBAL)' : 'MÁS RICOS DEL GRUPO';
        let b = `💰 *${titleText}*\n\n`;

        const mentionsList = [m.sender || m.key.participant || m.participant];
        topUsers.forEach((user, index) => {
            const totalWealth = (user.economy?.wallet || 0) + (user.economy?.bank || 0);
            const displayVal = `${totalWealth.toLocaleString()} 🪙`;
            const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `\`${index + 1}\``;

            let displayName = user.name || 'Usuario';
            if (user.id) {
                const pn = `${user.id}@s.whatsapp.net`;
                const display = getDisplayNumber(pn, metadata?.participants || []);
                if (display && display !== '@Desconocido') {
                    displayName = display;
                    if (!isGlobal) mentionsList.push(pn); // Menciones solo si es local para no saturar
                }
            }

            b += `${medal} ${displayName} ➞ *${displayVal}*\n`;
        });

        if (!isGlobal && isGroup) {
            b += `\n💡 _Usa *.baltop global* para ver el ranking de todos los grupos._`;
        }

        const card = style.createCard(`🏆 R A N K I N G 🏆`, b);
        professionalResponse(sock, chat, card, mentionsList, { quoted: m }).catch(() => { });
    }
};
