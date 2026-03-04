const { resolveJid } = require('../../utils/db');
const { isAdmin, getCleanNumber, isOwner, getTarget, getDisplayNumber, getCachedMetadata, invalidateMetadataCache, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');
const style = require('../../utils/style');
const logger = require('../../utils/logger');

module.exports = {
    name: 'kick',
    aliases: ['expulsar', 'sacar'],
    description: 'Expulsa a un usuario del grupo',
    adminOnly: true,
    botAdminRequired: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        // Obtener víctima (mención o respuesta)
        let victim = getTarget(m);

        // Evitar usos en blanco: getTarget devuelve al sender si no hay menciones
        // Esto evita el error confuso de "No puedes expulsar a un admin" cuando solo pones ".kick"
        if (!victim || victim === chat || victim === sender) {
            return professionalResponse(sock, chat, '⚠️ *Uso incorrecto:*\n👉 Responde a un mensaje o menciona a alguien para expulsar.', [sender], { quoted: m });
        }

        // El gran secreto de WhatsApp: Para echar a alguien, TIENES que darle a WhatsApp
        // el JID exacto por el que WhatsApp conoce a esa persona en este grupo.
        // Si es una Comunidad, será su @lid, hacerle un remove por su número real lanzará 404.

        let realVictim = victim;
        let resolvedPN = resolveJid(victim);

        // Buscar el usuario en la lista de participantes a toda costa
        const p = participants.find(part =>
            part.id === victim ||
            part.lid === victim ||
            part.id === resolvedPN ||
            part.lid === resolvedPN
        );

        if (p?.id) {
            // ✅ USAMOS EL ID EXACTO DEL GRUPO (Sea LID o PN)
            realVictim = p.id;
        } else {
            // Fallback (por si el caché estaba muy desactualizado)
            realVictim = resolvedPN;
        }

        // Protecciones básicas
        if (isOwner(realVictim, config.owners)) {
            return professionalResponse(sock, chat, '❌ No puedes expulsar a un Owner del bot.', [sender], { quoted: m });
        }
        if (isAdmin(participants, realVictim) && !isOwner(sender, config.owners)) {
            return professionalResponse(sock, chat, '🚫 No puedes expulsar a un Administrador.', [sender], { quoted: m });
        }

        // Ejecutar
        try {
            // Asegurarnos de tener un JID bien formado (resolver LID -> PN si es necesario)
            try {
                const { resolveJid: _resolve } = require('../../utils/db');
                if (realVictim && typeof realVictim === 'string') {
                    realVictim = _resolve(realVictim) || realVictim;
                }
            } catch (errResolve) {
                // no fatal, continuamos con el valor original
            }

            const response = await sock.groupParticipantsUpdate(chat, [realVictim], 'remove');

            // Normalizar respuesta (puede ser array u objeto)
            let result = { status: '500' };
            if (Array.isArray(response) && response[0]) result = response[0];
            else if (response && typeof response === 'object') result = response[realVictim] || result;

            const status = result.status?.toString();
            const display = getDisplayNumber(realVictim, participants);

            if (status === '200') {
                invalidateMetadataCache(chat);
                getCachedMetadata(sock, chat, true).catch(() => { }); // refrescar en background
                const text = style.createCard('Usuario Expulsado', `✅ ${display} ha sido expulsado del grupo.`, '');
                await professionalResponse(sock, chat, text, [victim, realVictim, sender]);
            } else if (status === '404') {
                // Not in group
                await professionalResponse(sock, chat, `⚠️ ${display} no está en el grupo actualmente.`, [sender], { quoted: m });
            } else if (status === '403') {
                // Forbidden (Probably bot is not admin or trying to kick creator)
                await professionalResponse(sock, chat, `❌ No tengo permisos para expulsar a ${display}. ¿Soy administrador y él tiene un rango normal?`, [sender], { quoted: m });
            } else {
                await professionalResponse(sock, chat, `❌ No pude expulsarlo (Status ${status || 'desconocido'}).`, [sender], { quoted: m });
            }
        } catch (e) {
            // Mejor logging para depuración en caso de Internal Server Error
            logger.error(`[KICK FAIL] JID=${realVictim} Chat=${chat} Error=${e && e.message ? e.message : String(e)}`);
            try { logger.error('Full error:', e); } catch (ee) { /* ignore */ }
            const errMsg = (e && e.message) ? e.message : 'internal-server-error';
            await professionalResponse(sock, chat, `❌ Error al expulsar: ${errMsg}`, [sender], { quoted: m });
        }
    }
};
