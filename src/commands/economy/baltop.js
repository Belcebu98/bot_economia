const { professionalResponse, getCachedMetadata, getDisplayNumber, getCleanNumber } = require('../../utils/group');
const { getUser, resolveJid } = require('../../utils/db');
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
                const id = p.id || p.jid || p.lid;
                if (id) {
                    const resolved = resolveJid(id);
                    pClean.add(getCleanNumber(resolved));
                }
            });
        }

        // 2. Construir universo de usuarios
        let topUsers = [];
        if (isGroup && !isGlobal) {
            // Incluir a TODOS los miembros del grupo (aunque tengan 0 monedas)
            topUsers = Array.from(pClean)
                .filter(Boolean)
                .map(num => getUser(num))
                .filter(u => u && typeof u.id === 'string' && u.id.length > 0);

            // Fallback si no hay metadata disponible
            if (topUsers.length === 0) {
                const usersMap = (global.db && global.db.users && typeof global.db.users === 'object') ? global.db.users : {};
                topUsers = Object.values(usersMap).filter(u => u && typeof u.id === 'string' && u.id.length > 0);
            }
        } else {
            const usersMap = (global.db && global.db.users && typeof global.db.users === 'object') ? global.db.users : {};
            topUsers = Object.values(usersMap).filter(u => u && typeof u.id === 'string' && u.id.length > 0);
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
            const pos = `${index + 1}.`;

            // Forzar resolución de PN para mención
            const jid = user.id.includes('@')
                ? user.id
                : (user.id.length > 15 ? `${user.id}@lid` : `${user.id}@s.whatsapp.net`);
            const realJid = resolveJid(jid); // Intentar obtener el PN real
            const display = getDisplayNumber(realJid, metadata?.participants || []);

            let displayName = (display && display !== '@Desconocido') ? display : (user.name || 'Usuario');

            if (realJid.endsWith('@s.whatsapp.net')) {
                if (!isGlobal) mentionsList.push(realJid);
            }

            b += `${pos} ${displayName} ➞ *${displayVal}*\n`;
        });

        if (!isGlobal && isGroup) {
            b += `\n💡 _Usa *.baltop global* para ver el ranking de todos los grupos._`;
        }

        const card = style.createCard(`🏆 R A N K I N G 🏆`, b);
        professionalResponse(sock, chat, card, mentionsList, { quoted: m }).catch(() => { });
    }
};
