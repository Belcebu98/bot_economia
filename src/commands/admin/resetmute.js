const { updateGroupConfig, getGroupConfig } = require('../../utils/db');
const { professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'resetmute',
    aliases: ['unmuteall', 'limpiarmute'],
    description: 'Limpia la lista de usuarios silenciados del grupo.',
    adminOnly: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;
        const dbConfig = getGroupConfig(chat);

        if (!dbConfig.mutedUsers || dbConfig.mutedUsers.length === 0) {
            return professionalResponse(sock, chat, '⚠️ No hay ningún usuario silenciado en este grupo.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        const total = dbConfig.mutedUsers.length;

        // Resetear la lista
        await updateGroupConfig(chat, { mutedUsers: [] });

        const content = `✅ MUTE RESETEADO\n\n🔊 Se han desilenciado a los ${total} usuarios que estaban en la lista negra.\n\nTodos pueden volver a hablar libremente.`;
        const text = style.createCard('Reseteo de Silencios', content, 'Control de Moderación');

        professionalResponse(sock, chat, text, [m.sender]).catch(() => { });
        await sock.sendMessage(chat, { react: { text: '🔊', key: m.key } });
    }
};
