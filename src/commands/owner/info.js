const { getCleanNumber, getTarget, isOwner, isAdmin, formatPhoneNumber, getCachedMetadata, professionalResponse, getDisplayNumber } = require('../../utils/group');
const { getUser, getGroupConfig, resolveJid } = require('../../utils/db');
const style = require('../../utils/style');
const config = require('../../config/index');

module.exports = {
    name: 'info',
    aliases: ['whois', 'userinfo', 'infouser'],
    description: 'Muestra información en tiempo real de un usuario (Solo Owner)',
    async execute(sock, m, args) {
        // 1. Verificación de permisos (Solo tú)
        const sender = m.sender || m.key.participant || m.participant;
        if (!isOwner(sender, config.owners)) return;

        const chat = m.key.remoteJid;

        // 2. Identificar al objetivo
        let targetJid = getTarget(m);
        const realJid = resolveJid(targetJid);
        const targetNumber = getCleanNumber(realJid);

        if (!targetNumber) {
            return professionalResponse(sock, chat, '⚠️ No pude identificar al usuario.', [m.sender || m.key.participant || m.participant], {quoted: m});
        }

        // 3. Obtener Datos Globales y Locales
        const userGlobal = getUser(targetNumber);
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
                const participant = groupParticipants.find(p => getCleanNumber(p.id) === targetNumber);
                if (participant) {
                    if (participant.admin || participant.isSuperAdmin) adminStatus = 'SÍ ✅';
                }
            } catch (e) {
                adminStatus = 'Error de lectura';
            }
        }

        // 5. Formatear Fecha y Datos
        const lastSeenStr = userGlobal.lastSeen ? new Date(userGlobal.lastSeen).toLocaleString('es-ES', { timeZone: 'Europe/Madrid' }) : 'Sin registros';

        const globalTags = [];
        if (userGlobal.isAdmin) globalTags.push('🛠️ *Staff*');
        if (userGlobal.isPremium) globalTags.push('💎 *VIP*');
        if (userGlobal.isGlobalBanned) globalTags.push('🚫 *Baneo Global*');
        if (userGlobal.isGlobalMuted) globalTags.push('🔇 *Mute Global*');

        const showGlobal = globalTags.length > 0 ? `\n🌍 *ESTADO GLOBAL:* ${globalTags.join(', ')}` : '';

        // 6. Construir el Card Premium
        const content = `👤 *USUARIO:* ${getDisplayNumber(realJid, groupParticipants)}
📱 *NÚMERO:* ${formatPhoneNumber(targetNumber)}
👑 *ADMIN (GP):* ${adminStatus}${showGlobal}

📊 *ACTIVIDAD:*
📩 Mensajes: ${userGlobal.messages || 0}
🕹️ Comandos: ${userGlobal.commands || 0}
🕒 Último: ${lastSeenStr}

🛡️ *SEGURIDAD (GRUPAL):*
⚠️ Advertencias: ${totalWarns}/3 ${totalWarns > 0 ? '❗' : '✅'}
🚫 Ban Local: ${isGroupBanned ? 'VETADO ❌' : 'Limpio ✅'}
🔇 Mute Local: ${isGroupMuted ? 'SILENCIADO 🔇' : 'Limpio ✅'}`;

        const text = style.createCard('Expediente de Usuario', content, 'Base de Datos MongoDB Atlas');

        await professionalResponse(sock, chat, text, [targetJid, realJid], { quoted: m });
    }
};
