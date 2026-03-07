const { isOwner, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');
const logger = require('../../utils/logger');

module.exports = {
    name: 'leave',
    aliases: ['salir', 'chau'],
    description: 'Hace que el bot abandone el grupo (Solo OWNER)',
    ownerOnly: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;

        await professionalResponse(sock, chat, '👋 Adiós a todos, me retiro del grupo por orden de mi dueño.');

        try {
            await sock.groupLeave(chat);
        } catch (e) {
            logger.error(`[LEAVE ERROR]: ${e.message || e}`);
        }
    }
};
