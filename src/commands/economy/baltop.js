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
            const { resolveJid } = require('../../utils/db');
            metadata = await getCachedMetadata(sock, chat);
            (metadata?.participants || []).forEach(p => {
                const id = p.id || p.jid || p.lid;
                if (id) {
                    const resolved = resolveJid(id);
                    pClean.add(getCleanNumber(resolved));
                }
            });
        }

        // 2. Consultar y Filtrar Usuarios
        const usersMap = (global.db && global.db.users && typeof global.db.users === 'object') ? global.db.users : {};
        let topUsers = Object.values(usersMap).filter(Boolean);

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
        const { resolveJid } = require('../../utils/db');

        topUsers.forEach((user, index) => {
            const totalWealth = (user.economy?.wallet || 0) + (user.economy?.bank || 0);
            const displayVal = `${totalWealth.toLocaleString()} 🪙`;
            const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `\`${index + 1}\``;

            // Forzar resolución de PN para mención
            const jid = user.id.length > 15 ? `${user.id}@lid` : `${user.id}@s.whatsapp.net`;
            const realJid = resolveJid(jid); // Intentar obtener el PN real
            const display = getDisplayNumber(realJid, metadata?.participants || []);

            let displayName = (display && display !== '@Desconocido') ? display : (user.name || 'Usuario');

            if (realJid.endsWith('@s.whatsapp.net')) {
                if (!isGlobal) mentionsList.push(realJid);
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
