const { isAdmin, getCleanNumber, isOwner, getTarget, botAdmin, formatPhoneNumber, getDisplayNumber, getCachedMetadata, invalidateMetadataCache, professionalResponse } = require('../../utils/group');
const { resolveJid } = require('../../utils/db');
const config = require('../../config/index');
const style = require('../../utils/style');
const logger = require('../../utils/logger');

module.exports = {
    name: 'add',
    aliases: ['añadir', 'invitar'],
    description: 'Añade a un usuario al grupo (Detección inteligente)',
    adminOnly: true,
    botAdminRequired: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        // 1. Obtener Metadata para validaciones previas
        let participants = [];
        try {
            const metadata = await getCachedMetadata(sock, chat);
            participants = metadata?.participants || [];
        } catch (e) {
            logger.error(`[ADD ERROR] Metadata fail: ${e.message}`);
        }

        // 3. Obtener el número/JID objetivo
        let victimJid = null;
        let inputWasNumber = false;

        if (args.length > 0) {
            let clean = args.join('').replace(/[^0-9]/g, '');
            if (clean.startsWith('00')) clean = clean.slice(2);
            if (clean.length >= 8) {
                victimJid = clean + '@s.whatsapp.net';
                inputWasNumber = true;
            }
        }

        if (!victimJid) {
            const target = getTarget(m);
            // Evitar añadirse a uno mismo o al chat de grupo
            if (target && target !== chat && getCleanNumber(target) !== getCleanNumber(sender)) {
                victimJid = target;
            }
        }

        if (!victimJid) {
            return professionalResponse(sock, chat, '⚠️ *USO CORRECTO:*\n1. Por número: `.add 346000000`\n2. Respondiendo a un mensaje: `.add`', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        // 5. Verificación previa en la lista de participantes
        const victimNumber = getCleanNumber(victimJid);
        const isAlreadyIn = participants.find(p => getCleanNumber(p.id) === victimNumber || (p.lid && getCleanNumber(p.lid) === victimNumber));

        if (isAlreadyIn) {
            return professionalResponse(sock, chat, `⚠️ ${getDisplayNumber(victimJid, participants)} ya se encuentra en este grupo.`, [isAlreadyIn.id], { quoted: m });
        }

        // 6. Ejecución del ADD con Reintento si falla onWhatsApp
        try {

            if (inputWasNumber && sock.onWhatsApp) {
                try {
                    const [result] = await sock.onWhatsApp(victimJid);
                    if (result && result.exists) {
                        victimJid = result.jid;
                    }
                } catch (e) { /* Fallback */ }
            }

            // Normalización final antes de operar
            victimJid = resolveJid(victimJid);

            const response = await sock.groupParticipantsUpdate(chat, [victimJid], 'add');

            // Baileys puede devolver un objeto o un array. Intentamos normalizar.
            let result = { status: '500' };
            if (Array.isArray(response) && response[0]) {
                result = response[0];
            } else if (response && typeof response === 'object') {
                result = response[victimJid] || result;
            }

            const status = result.status?.toString();

            if (status === '200') {
                const text = style.createCard('Usuario Añadido', `✅ ${getDisplayNumber(victimJid, participants)} ha sido agregado con éxito.`, '¡Bienvenido/a!');
                invalidateMetadataCache(chat); // Refrescar memoria
                await professionalResponse(sock, chat, text, [victimJid]);
            } else if (status === '403') {
                await professionalResponse(sock, chat, `⚠️ No pude añadir a ${getDisplayNumber(victimJid, participants)} debido a su *Privacidad*.\n📩 Se le ha enviado una invitación o tendrás que enviarle el enlace del grupo.`, [victimJid]);
            } else if (status === '408') {
                await professionalResponse(sock, chat, `📩 Se ha enviado una solicitud de invitación a ${getDisplayNumber(victimJid, participants)} (Privacidad activa).`, [victimJid]);
            } else if (status === '409') {
                await professionalResponse(sock, chat, `⚠️ El usuario ${getDisplayNumber(victimJid, participants)} ya está en el grupo.`, [victimJid]);
            } else if (status === '401') {
                await professionalResponse(sock, chat, `❌ No puedo añadir a ${getDisplayNumber(victimJid, participants)}. El número no existe en WhatsApp o es inválido.`, [victimJid]);
            } else {
                await professionalResponse(sock, chat, `❌ Error (Status ${status || 'desconocido'}). Asegúrate de que soy Admin y el número es correcto.`);
            }
        } catch (e) {
            logger.error(`[ADD FAIL]: ${e.message}`);
            await professionalResponse(sock, chat, '❌ No se pudo añadir al usuario. Asegúrate de que **soy Administrador** y que el número es válido o tiene permiso de privacidad.');
        }
    }
};
