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
            let userLid = user.lid || null;

            if (user.jid && !user.jid.includes('@lid')) {
                userJid = user.jid;
            }

            // Intentar resolver el JID completo
            let finalJid = null;
            let displayName = null;

            if (userJid) {
                finalJid = resolveJid(userJid) || userJid;
            } else if (userLid) {
                // Buscar en participantes del grupo
                if (!isGlobal && metadata?.participants) {
                    const p = metadata.participants.find(x => x.lid === userLid || x.id === userLid || x.jid === userLid);
                    if (p?.id) finalJid = p.id;
                    if (p?.name) displayName = p.name;
                }
                // Si no se encontró en participantes, buscar en DB
                if (!finalJid) {
                    const dbUser = getUser(userLid);
                    if (dbUser?.jid && !dbUser.jid.includes('@lid')) {
                        finalJid = dbUser.jid;
                    }
                    // También intentar obtener el nombre guardado
                    if (dbUser?.name && dbUser.name !== 'Usuario') {
                        displayName = dbUser.name;
                    }
                }
            }

            // Si tenemos JID, obtener nombre de participante
            if (finalJid && !displayName) {
                // Buscar en participantes
                if (!isGlobal && metadata?.participants) {
                    const p = metadata.participants.find(x => x.id === finalJid || x.jid === finalJid || x.lid === finalJid);
                    if (p?.name) displayName = p.name;
                }
                // Si no tiene nombre de participante, buscar en DB
                if (!displayName) {
                    const num = getCleanNumber(finalJid);
                    const dbUser = getUser(num);
                    if (dbUser?.name && dbUser.name !== 'Usuario') {
                        displayName = dbUser.name;
                    }
                }
            }

            if (finalJid) {
                const cleanNum = getCleanNumber(finalJid);
                // Usar nombre si existe, sino usar @numero
                let mentionText;
                if (displayName) {
                    mentionText = `\`${displayName}\``;
                } else {
                    mentionText = cleanNum.length >= 7 ? `@${cleanNum}` : 'Usuario';
                }

                mentionsList.push(finalJid);
                b += `${pos} ${mentionText} ➞ *${displayVal}*\n`;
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
