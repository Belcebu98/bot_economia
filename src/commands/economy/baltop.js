const { professionalResponse, getCachedMetadata, getDisplayNumber, getCleanNumber } = require('../../utils/group');
const { resolveJid, getUser, harvestIdentities } = require('../../utils/db');
const style = require('../../utils/style');

module.exports = {
    name: 'baltop',
    aliases: ['leaderboard', 'ricachones', 'ranking', 'economyboard', 'eboard'],
    description: 'Muestra a los usuarios más ricos del servidor o globalmente.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const isGroup = chat.endsWith('@g.us');
        const sender = m.sender || m.key.participant || m.participant || chat;

        // Harvest identity del usuario que ejecuta el comando
        const metadata = await getCachedMetadata(sock, chat);
        if (metadata?.participants) {
            await harvestIdentities(metadata.participants);
        }

        const mode = (args[0] || '').toLowerCase();
        const isGlobal = mode === 'global' || mode === 'all' || !isGroup;

        let pFilter = null;

        // 1. Obtener filtro de participantes si es por grupo
        if (!isGlobal) {
            if (!metadata) {
                return professionalResponse(sock, m, '♢ No se pudo obtener la lista de miembros del grupo. Prueba de nuevo en unos segundos.', [sender], { quoted: m });
            }
            pFilter = (metadata.participants || []).map(p => p.id || p.jid || p.lid).filter(Boolean);
        }

        // 2. Obtener Top 10 usando el motor de DB (SQL directo)
        const { getTop } = require('../../utils/db');
        const topUsers = getTop(10, pFilter);

        if (!topUsers || topUsers.length === 0) {
            return professionalResponse(sock, m, '♢ No hay datos suficientes para el ranking.', [sender], { quoted: m });
        }

        // 3. Construir el ranking visual
        const titleText = isGlobal ? 'MÁS RICOS (GLOBAL)' : 'MÁS RICOS DEL GRUPO';
        let b = `✯ *${titleText}*\n\n`;

        const mentionsList = [sender];

        // Pre-compute participants for display (only needed for group mode)
        const participantsForDisplay = isGlobal ? [] : (metadata?.participants || []);

        let skippedUsers = 0;

        topUsers.forEach((user, index) => {
            const totalWealth = (user.economy?.wallet || 0) + (user.economy?.bank || 0);
            const displayVal = `${totalWealth.toLocaleString()} €`;
            const pos = `${index + 1}.`;

            // Determinar JID/LID final
            const finalId = user.jid || user.lid;
            if (!finalId) {
                skippedUsers++;
                return;
            }

            // Intentar obtener nombre
            let displayName = user.name;
            if ((!displayName || displayName === 'Usuario') && !isGlobal && metadata?.participants) {
                const p = metadata.participants.find(x => x.id === finalId || x.lid === finalId || x.jid === finalId);
                if (p?.name) displayName = p.name;
            }

            // Mentions
            const cleanNum = finalId.split('@')[0];
            let mentionText;
            if (displayName && displayName !== 'Usuario') {
                mentionText = `\`${displayName}\``;
            } else {
                mentionText = `@${cleanNum}`;
            }

            mentionsList.push(finalId);
            b += `${pos} ${mentionText} ➞ *${displayVal}*\n`;
        });

        if (skippedUsers > 0) {
            b += `\n♢ ${skippedUsers} usuario(s) sin identificador válido omitido(s).\n`;
        }

        const card = style.createCard(`Usuarios más ricos`, b);
        await professionalResponse(sock, m, card, mentionsList, { quoted: m });
    }
};
