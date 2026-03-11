const { professionalResponse, getCachedMetadata, getDisplayNumber } = require('../../utils/group');
const { resolveJid } = require('../../utils/db');
const style = require('../../utils/style');

module.exports = {
    name: 'baltop',
    aliases: ['leaderboard', 'ricachones', 'ranking', 'economyboard', 'eboard'],
    description: 'Muestra a los usuarios más ricos del servidor o globalmente.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const isGroup = chat.endsWith('@g.us');
        const sender = m.sender || m.key.participant || m.participant || chat;
        const mode = (args[0] || '').toLowerCase();
        const isGlobal = mode === 'global' || mode === 'all' || !isGroup;

        let metadata = null;
        let pFilter = null;

        // 1. Obtener filtro de participantes si es por grupo
        if (!isGlobal) {
            metadata = await getCachedMetadata(sock, chat);
            if (!metadata) {
                return professionalResponse(sock, chat, '⚠️ No se pudo obtener la lista de miembros del grupo. Prueba de nuevo en unos segundos.', [sender], { quoted: m });
            }
            pFilter = (metadata.participants || []).map(p => p.id || p.jid || p.lid).filter(Boolean);
        }

        // 2. Obtener Top 10 usando el motor de DB (SQL directo)
        const { getTop } = require('../../utils/db');
        const topUsers = getTop(10, pFilter);

        if (!topUsers || topUsers.length === 0) {
            return professionalResponse(sock, chat, '⚠️ No hay datos suficientes para el ranking.', [sender], { quoted: m });
        }

        // 3. Construir el ranking visual
        const titleText = isGlobal ? 'MÁS RICOS (GLOBAL)' : 'MÁS RICOS DEL GRUPO';
        let b = `💰 *${titleText}*\n\n`;

        const mentionsList = [sender];

        // Pre-compute participants for display (only needed for group mode)
        const participantsForDisplay = isGlobal ? [] : (metadata?.participants || []);

        let skippedUsers = 0;

        topUsers.forEach((user, index) => {
            const totalWealth = (user.economy?.wallet || 0) + (user.economy?.bank || 0);
            const displayVal = `${totalWealth.toLocaleString()} €`;
            const pos = `${index + 1}.`;

            // Identidad para el ranking - usar getDisplayNumber para manejar LIDs correctamente
            // Validar que jid no esté en formato LID incorrecto (xxx@lid)
            const userId = (user.jid && !user.jid.includes('@lid')) ? user.jid : (user.lid || null);
            if (!userId) {
                // Skip users without valid identifier
                skippedUsers++;
                return;
            }
            const mention = getDisplayNumber(userId, participantsForDisplay);

            // Resolve to full JID for WhatsApp mentions (LIDs don't work in mentions)
            const resolvedJid = resolveJid(userId);
            mentionsList.push(resolvedJid || userId);
            b += `${pos} ${mention} ➞ *${displayVal}*\n`;
        });

        if (skippedUsers > 0) {
            b += `\n⚠️ ${skippedUsers} usuario(s) sin identificador válido omitido(s).\n`;
        }

        if (!isGlobal && isGroup) {
            b += `\n💡 _Usa *.baltop global* para ver el ranking de todos los grupos._`;
        }

        const card = style.createCard(`🏆 R A N K I N G 🏆`, b);
        await professionalResponse(sock, chat, card, mentionsList, { quoted: m });
    }
};
