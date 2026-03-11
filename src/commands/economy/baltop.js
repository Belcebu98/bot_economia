const { professionalResponse, getCachedMetadata, getDisplayNumber, getCleanNumber } = require('../../utils/group');
const { resolveJid, getUser } = require('../../utils/db');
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
                return professionalResponse(sock, chat, '♢ No se pudo obtener la lista de miembros del grupo. Prueba de nuevo en unos segundos.', [sender], { quoted: m });
            }
            pFilter = (metadata.participants || []).map(p => p.id || p.jid || p.lid).filter(Boolean);
        }

        // 2. Obtener Top 10 usando el motor de DB (SQL directo)
        const { getTop } = require('../../utils/db');
        const topUsers = getTop(10, pFilter);

        if (!topUsers || topUsers.length === 0) {
            return professionalResponse(sock, chat, '♢ No hay datos suficientes para el ranking.', [sender], { quoted: m });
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

            // Obtener el JID correcto del usuario
            let userJid = null;
            let userLid = null;

            if (user.jid && !user.jid.includes('@lid')) {
                userJid = user.jid;
            } else if (user.lid) {
                userLid = user.lid;
            }

            // Si tenemos JID, usarlo directamente
            if (userJid) {
                // Resolver a JID completo si es necesario
                const resolved = resolveJid(userJid);
                const finalJid = resolved || userJid;

                // Obtener nombre para mostrar
                const displayName = getDisplayNumber(finalJid, participantsForDisplay);
                const cleanNum = getCleanNumber(finalJid);
                const mentionText = cleanNum.length >= 7 ? `@${cleanNum}` : displayName;

                mentionsList.push(finalJid);
                b += `${pos} ${mentionText} ➞ *${displayVal}*\n`;
            }
            // Si solo tenemos LID, intentar resolver
            else if (userLid) {
                // Buscar en participantes del grupo
                let resolvedJid = null;
                if (!isGlobal && metadata?.participants) {
                    const p = metadata.participants.find(x => x.lid === userLid || x.id === userLid);
                    if (p?.id) resolvedJid = p.id;
                }

                // Si no se encontró en participantes, buscar en DB
                if (!resolvedJid) {
                    const dbUser = getUser(userLid);
                    if (dbUser?.jid && !dbUser.jid.includes('@lid')) {
                        resolvedJid = dbUser.jid;
                    }
                }

                if (resolvedJid) {
                    const cleanNum = getCleanNumber(resolvedJid);
                    const mentionText = cleanNum.length >= 7 ? `@${cleanNum}` : userLid.split('@')[0];
                    mentionsList.push(resolvedJid);
                    b += `${pos} ${mentionText} ➞ *${displayVal}*\n`;
                } else {
                    skippedUsers++;
                }
            } else {
                skippedUsers++;
            }
        });

        if (skippedUsers > 0) {
            b += `\n♢ ${skippedUsers} usuario(s) sin identificador válido omitido(s).\n`;
        }

        const card = style.createCard(`Usuarios más ricos`, b);
        await professionalResponse(sock, chat, card, mentionsList, { quoted: m });
    }
};
