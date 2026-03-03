const { getCleanNumber, getTarget, getDisplayNumber, getCachedMetadata, invalidateMetadataCache, professionalResponse } = require('../../utils/group');
const { resolveJid } = require('../../utils/db');
const style = require('../../utils/style');
const logger = require('../../utils/logger');

module.exports = {
    name: 'add',
    aliases: ['añadir', 'invitar'],
    description: 'Añade a un usuario al grupo por número o respondiendo a un mensaje',
    adminOnly: true,
    botAdminRequired: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;
        const metadata = m.groupMetadata || await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        // Obtener el JID objetivo
        let victimJid = null;

        // Modo 1: número escrito como argumento → .add 346001234567
        if (args.length > 0) {
            let clean = args.join('').replace(/[^0-9]/g, '');
            if (clean.startsWith('00')) clean = clean.slice(2);
            if (clean.length >= 7) victimJid = clean + '@s.whatsapp.net';
        }

        // Modo 2: responder a un mensaje o mención
        if (!victimJid) {
            const target = getTarget(m);
            if (target && target !== chat && getCleanNumber(target) !== getCleanNumber(sender)) {
                victimJid = target;
            }
        }

        if (!victimJid) {
            return professionalResponse(sock, chat, '⚠️ *Uso:*\n• `.add 346001234567` — por número\n• Responde a un mensaje → `.add`', [sender], { quoted: m });
        }

        // Validar si existe en WhatsApp (solo si es número, no LID/JID)
        if (!victimJid.endsWith('@lid')) {
            try {
                const [check] = await sock.onWhatsApp(victimJid);
                if (check?.exists && check.jid) {
                    // Usar exactamente el JID que devuelve WhatsApp (sin resolveJid que puede meter un LID)
                    victimJid = check.jid;
                } else if (!check?.exists) {
                    return professionalResponse(sock, chat, `❌ El número *${getCleanNumber(victimJid)}* no existe en WhatsApp.`, [sender], { quoted: m });
                }
            } catch (e) { /* si onWhatsApp falla, continuar con el JID original */ }
        }

        // Normalizar: quitar el :XX de dispositivo si lo tiene (ej. 34600@s.whatsapp.net:5 → 34600@s.whatsapp.net)
        if (victimJid.includes(':') && victimJid.includes('@s.whatsapp.net')) {
            victimJid = victimJid.split(':')[0] + '@s.whatsapp.net';
        }

        // Resolver LID a PN si es posible, ya que WhatsApp 
        // rechaza rotundamente añadir usando LIDs (Bad Request).
        if (victimJid.endsWith('@lid')) {
            victimJid = resolveJid(victimJid);
        }

        // Si después de todo sigue siendo un LID, es imposible añadir porque WhatsApp no tiene su número real ni nosotros tampoco.
        if (victimJid.endsWith('@lid')) {
            return professionalResponse(sock, chat, `❌ No puedo añadir a este usuario automáticamente por la privacidad de Comunidades (su número está oculto).\n👉 Usa el formato manual: \`.add <número>\``, [sender], { quoted: m });
        }

        logger.debug(`[ADD] Añadiendo JID: ${victimJid}`);

        // Invalidar caché antes de operar para no tener falsos "ya está en el grupo"
        invalidateMetadataCache(chat);

        try {
            const response = await sock.groupParticipantsUpdate(chat, [victimJid], 'add');

            // Normalizar respuesta (puede ser array u objeto)
            let result = { status: '500' };
            if (Array.isArray(response) && response[0]) result = response[0];
            else if (response && typeof response === 'object') result = response[victimJid] || result;

            const status = result.status?.toString();
            const display = getDisplayNumber(victimJid, participants);

            if (status === '200') {
                invalidateMetadataCache(chat);
                getCachedMetadata(sock, chat, true).catch(() => { }); // refrescar en background
                const text = style.createCard('Usuario Añadido', `✅ ${display} ha sido agregado con éxito.`, '¡Bienvenido/a!');
                await professionalResponse(sock, chat, text, [victimJid]);
            } else if (status === '403') {
                await professionalResponse(sock, chat, `⚠️ ${display} tiene la privacidad activada.\n📩 Se le ha enviado una invitación privada.`, [victimJid]);
            } else if (status === '408') {
                await professionalResponse(sock, chat, `📩 Solicitud de invitación enviada a ${display} (privacidad activa).`, [victimJid]);
            } else if (status === '409') {
                await professionalResponse(sock, chat, `⚠️ ${display} ya está en el grupo.`, [victimJid]);
            } else if (status === '401') {
                await professionalResponse(sock, chat, `❌ No puedo añadir a ${display}: número inválido o no existe.`, [victimJid]);
            } else {
                await professionalResponse(sock, chat, `❌ No pude añadir (Status ${status || '?'}). JID usado: ${victimJid}`, [sender], { quoted: m });
            }

        } catch (e) {
            logger.error(`[ADD FAIL] JID=${victimJid}: ${e.message}`);
            await professionalResponse(sock, chat, `❌ Error al añadir: ${e.message}`, [sender], { quoted: m });
        }
    }
};
