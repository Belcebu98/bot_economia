const { isAdmin, getCleanNumber, formatPhoneNumber, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const { getGroupConfig } = require('../../utils/db');
const style = require('../../utils/style');

module.exports = {
    name: 'listmute',
    aliases: ['silenciados', 'mutelist'],
    description: 'Lista los usuarios silenciados en este grupo (Solo Admins)',
    adminOnly: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;
        const chat = m.key.remoteJid;

        const sender = m.sender || m.key.participant || m.participant;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];

        if (!isAdmin(participants, sender)) return;

        const dbConfig = getGroupConfig(chat) || {};
        let mutedUsers = dbConfig.mutedUsers || [];

        if (!Array.isArray(mutedUsers)) mutedUsers = [];

        // Filtrar y limpiar
        let usersToDisplay = [...new Set(mutedUsers)].filter(Boolean);

        let content = '';
        let title = 'Silenciados en este Grupo';
        let mentions = [];

        if (usersToDisplay.length === 0) {
            content = 'No hay usuarios silenciados en este grupo.';
        } else {
            content = usersToDisplay
                .map(jid => getDisplayNumber(jid, participants))
                .sort()
                .join('\n');

            mentions = usersToDisplay.slice(0, 50);
        }

        // Limitar menciones para evitar excesos visuales
        if (mentions.length > 50) mentions = mentions.slice(0, 50);

        const text = style.createCard(title, content, 'Gestión de Silencios');
        await professionalResponse(sock, m, text, mentions, { quoted: m });
    }
};
