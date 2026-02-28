const { isOwner, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');

module.exports = {
    name: 'restart',
    aliases: ['reiniciar'],
    description: 'Reinicia el proceso del bot (Solo Owner)',
    async execute(sock, m, args) {
        const sender = m.sender || m.key.participant || m.participant;
        if (!isOwner(sender, config.owners)) return;

        const chat = m.key.remoteJid;
        await professionalResponse(sock, chat, '🔄 Reiniciando el bot...', [m.sender || m.key.participant || m.participant], {quoted: m});

        // Pequeño delay para que el mensaje se envíe antes de cerrar
        setTimeout(() => {
            process.exit(0); // El gestor de procesos (PM2, Discloud, etc) lo reiniciará
        }, 1000);
    }
};
