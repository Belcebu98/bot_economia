const { getGroupConfig } = require('../../utils/db');
const { isAdmin, getCachedMetadata, professionalResponse } = require('../../utils/group');

module.exports = {
    name: 'infogp',
    aliases: ['groupinfo', 'statusgp', 'config'],
    description: 'Muestra el estado de la configuración del grupo',
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const sender = m.sender || m.key.participant || m.participant || (m.key.fromMe ? sock.user.id : null);

        const gp = getGroupConfig(chat);

        let text = `✯ *Información del grupo*\n`;
        text += `✯ Nombre: *${gp.name || metadata?.subject || 'Desconocido'}*\n\n`;
       
        text += `✯ Seguridad:\n`;
        text += `✯ Antilink: *${gp.antilink ? '✓ Activado' : '✘ Desactivado'}*\n`;
        text += `✯ Antigp: *${gp.antigp ? '✓ Activado' : '✘ Desactivado'}*\n`;
        text += `✯ AntiViewOnce: *${gp.antiviewonce ? '✓ Activado' : '✘ Desactivado'}*\n`;
        text += `✯ ForceViewOnce: *${gp.forceviewonce ? '✓ Activado' : '✘ Desactivado'}*\n`;
        text += `✯ Solo Admins: *${gp.onlyAdmins ? '✓ Activado' : '✘ Desactivado'}*\n\n`;

        text += `✯ Estado del Bot:\n`;
        text += `✯ Bot Activo: *${gp.botEnabled ? '✓ Activado' : '✘ Desactivado'}*\n`;
        text += `✯ Usuarios Muteados: *${gp.mutedUsers ? gp.mutedUsers.length : 0}*\n`;
        const warnCount = gp.warns ? Object.keys(gp.warns).length : 0;
        text += `✯ Usuarios con Warns: *${warnCount}*\n\n`;

        await professionalResponse(sock, m, text, [m.sender || m.key.participant || m.participant], { quoted: m });
    }
};
