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

        if (!isAdmin(participants, sender)) {
            return professionalResponse(sock, chat, '❌ Solo los *Administradores* u *Owners* pueden ver la configuración.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        const gp = getGroupConfig(chat);

        let text = `⚙️ *AJUSTES DEL GRUPO* ⚙️\n`;
        text += `• *Nombre:* ${gp.name || metadata?.subject || 'Desconocido'}\n`;
        if (gp.description) text += `• *Desc:* ${gp.description.slice(0, 50)}${gp.description.length > 50 ? '...' : ''}\n`;
        text += `\n🛡️ *Seguridad:*\n`;
        text += `• Antilink: ${gp.antilink ? '✅ [ACTIVO]' : '❌ [OFF]'}\n`;
        text += `• Antigp: ${gp.antigp ? '✅ [ACTIVO]' : '❌ [OFF]'}\n`;
        text += `• AntiViewOnce: ${gp.antiviewonce ? '✅ [ACTIVO]' : '❌ [OFF]'}\n`;
        text += `• ForceViewOnce: ${gp.forceviewonce ? '✅ [ACTIVO]' : '❌ [OFF]'}\n`;
        text += `• Solo Admins: ${gp.onlyAdmins ? '✅ [ACTIVO]' : '❌ [OFF]'}\n\n`;

        text += `🤖 *Estado del Bot:*\n`;
        text += `• Bot Activo: ${gp.botEnabled ? '✅ SI' : '❌ NO'}\n`;
        text += `• Usuarios Muteados: ${gp.mutedUsers ? gp.mutedUsers.length : 0}\n`;
        const warnCount = gp.warns ? Object.keys(gp.warns).length : 0;
        text += `• Usuarios con Warns: ${warnCount}\n\n`;

        text += `📌 *Nota:* Usa los comandos correspondientes para cambiar estos ajustes.`;

        await professionalResponse(sock, chat, text, [m.sender || m.key.participant || m.participant], { quoted: m });
    }
};
