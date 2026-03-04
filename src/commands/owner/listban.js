const { isOwner, getCleanNumber, formatPhoneNumber, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const { getGroupConfig } = require('../../utils/db');
const style = require('../../utils/style');
const config = require('../../config/index');

module.exports = {
    name: 'listban',
    aliases: ['baneados', 'banlist'],
    description: 'Lista los usuarios baneados (Solo Owner)',
    async execute(sock, m, args) {
        const sender = m.sender || m.key.participant || m.participant;
        if (!isOwner(sender, config.owners)) return;

        const chat = m.key.remoteJid;
        const isGlobal = args[0] === 'all' || args[0] === 'global';

        const title = 'Lista de Usuarios Baneados (Global)';
        let mentions = [];
        let content = '';

        const allUsers = Object.values(global.db?.users || {});
        const bannedUsers = allUsers.filter(u => u.ban);

        if (bannedUsers.length === 0) {
            content = 'No hay usuarios baneados globalmente.';
        } else {
            content = bannedUsers.map(u => `• ${getDisplayNumber(u.id + '@s.whatsapp.net')}`).join('\n');
            mentions = bannedUsers.map(u => u.id + '@s.whatsapp.net');
        }

        // Limitar menciones para evitar errores de WhatsApp si son demasiados
        if (mentions.length > 50) mentions = mentions.slice(0, 50);

        const text = style.createCard(title, content, 'Estos usuarios no pueden usar ningún comando del bot.');
        await professionalResponse(sock, chat, text, mentions, { quoted: m });
    }
};
