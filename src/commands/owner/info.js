const { getCleanNumber, getTarget, isOwner, isAdmin, formatPhoneNumber, getCachedMetadata, professionalResponse, getDisplayNumber } = require('../../utils/group');
const { getUserFresh, getGroupConfig, resolveJid } = require('../../utils/db');
const style = require('../../utils/style');
const config = require('../../config/index');

module.exports = {
    name: 'info',
    aliases: ['whois', 'userinfo', 'infouser'],
    description: 'Muestra información en tiempo real de un usuario (Solo Owner)',
    ownerOnly: true,
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;

        // 2. Identificar al objetivo
        let targetJid = getTarget(m);
        const realJid = resolveJid(targetJid);
        const targetNumber = realJid; // Usar ID completo (JID o LID)

        if (!targetNumber) {
            return professionalResponse(sock, m, '⚠️ No pude identificar al usuario.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        // 3. Obtener Datos Globales y Locales (FRESH desde SQLite)
        const userGlobal = getUserFresh(targetNumber);
        const dbConfig = getGroupConfig(chat);
        const warns = dbConfig.warns || {};

        // LÓGICA DE WARNS
        let totalWarns = parseInt(warns[targetJid] || warns[targetNumber] || 0);

        const isGroupBanned = dbConfig.bannedUsers?.includes(targetNumber);
        const isGroupMuted = dbConfig.mutedUsers?.includes(targetNumber);

        // 4. Obtener Información de Grupo (Si aplica)
        let adminStatus = 'No';
        let groupParticipants = [];

        if (chat.endsWith('@g.us')) {
            try {
                const metadata = await getCachedMetadata(sock, chat);
                groupParticipants = metadata?.participants || [];
                const participant = groupParticipants.find(p => p.id === targetNumber || p.lid === targetNumber);
                if (participant) {
                    if (participant.admin || participant.isSuperAdmin) adminStatus = 'SÍ ✅';
                }
            } catch (e) {
                adminStatus = 'Error de lectura';
            }
        }

        // 5. Formatear Fecha y Datos
        const lastMsgStr = userGlobal.lastMsg ? new Date(userGlobal.lastMsg).toLocaleString('es-ES', { timeZone: 'Europe/Madrid' }) : 'Sin registros';

        const globalTags = [];
        if (userGlobal.ban) globalTags.push('🚫 *Baneado*');
        const showGlobal = globalTags.length > 0 ? `\n🌍 *ESTADO:* ${globalTags.join(', ')}` : '';

        // 6. Construir el Card Premium
        const content = `✯ *USUARIO:* ${getDisplayNumber(realJid, groupParticipants)}
                        ✯ *NÚMERO:* ${formatPhoneNumber(targetNumber)}
                        ✯ *ADMIN (GP):* ${adminStatus}${showGlobal}

                        ✯ *ACTIVIDAD:*
                        ✯ Mensajes: ${userGlobal.countMsg || 0}
                        ✯ Último: ${lastMsgStr}

                        ✯ *SEGURIDAD (ESTADO):*
                        ✯ Advertencias: ${totalWarns}/3 ${totalWarns > 0 ? '❗' : '✅'}
                        ✯ Mute Local: ${isGroupMuted ? 'SILENCIADO 🔇' : 'Limpio ✅'}`;

        const text = style.createCard('Expediente de Usuario', content);

        await professionalResponse(sock, m, text, [targetJid, realJid], { quoted: m });
    }
};
