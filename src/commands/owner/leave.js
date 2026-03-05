const { isOwner, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');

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
            console.error('[LEAVE ERROR]:', e);
        }
    }
};
