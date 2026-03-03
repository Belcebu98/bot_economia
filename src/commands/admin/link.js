const { isAdmin, getCachedMetadata, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');

module.exports = {
    name: 'link',
    aliases: ['enlace', 'invitacion'],
    description: 'Obtiene el enlace de invitación del grupo',
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const { getGroupConfig, updateGroupConfig } = require('../../utils/db');
        const chat = m.key.remoteJid;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const sender = m.sender || m.key.participant || m.participant || (m.key.fromMe ? sock.user.id : null);

        if (!isAdmin(participants, sender)) {
            return professionalResponse(sock, chat, '❌ Solo los *Administradores* u *Owners* pueden pedir el enlace.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        const groupCfg = getGroupConfig(chat);
        const forceRefresh = args[0] === 'refresh' || args[0] === 'reset';

        // --- 🧠 Lógica de Cache (Sugerencia del amigo PRO) ---
        let code = groupCfg.inviteCode;

        if (!code || forceRefresh) {
            try {
                code = await sock.groupInviteCode(chat);
                // Guardamos en DB para la próxima vez
                await updateGroupConfig(chat, 'inviteCode', code);
                await updateGroupConfig(chat, 'inviteLinkFetchedAt', new Date());
            } catch (e) {
                return professionalResponse(sock, chat, '❌ Error: No pude obtener el enlace. Revisa si soy Admin.', [m.sender || m.key.participant || m.participant], { quoted: m });
            }
        }

        let modeStr = '';
        if (metadata?.joinApprovalMode) {
            modeStr = '\n🛡️ *Modo de Aprobación:* Activado';
        }

        const response = `🔗 *Enlace de Invitación:*\nhttps://chat.whatsapp.com/${code}${modeStr}${forceRefresh ? '\n🔄 _(Enlace actualizado y guardado)_' : ''}`;
        await professionalResponse(sock, chat, response, [m.sender || m.key.participant || m.participant], { quoted: m });
    }
};
