const { isOwner, professionalResponse } = require('../../utils/group');
const config = require('../../config/index');

module.exports = {
    name: 'restart',
    aliases: ['reiniciar'],
    description: 'Reinicia el proceso del bot (Solo Owner)',
    ownerOnly: true,
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;

        const confirmation = (args[0] || '').toLowerCase();
        if (confirmation !== 'confirm') {
            return professionalResponse(
                sock,
                chat,
                '⚠️ Para reiniciar usa: *!restart confirm*',
                [m.sender || m.key.participant || m.participant],
                { quoted: m }
            );
        }

        await professionalResponse(sock, chat, '🔄 Reiniciando el bot...', [m.sender || m.key.participant || m.participant], { quoted: m });

        // Pequeño delay para que el mensaje se envíe antes de cerrar
        setTimeout(() => {
            process.exit(0); // El gestor de procesos (PM2, Discloud, etc) lo reiniciará
        }, 1000);
    }
};
