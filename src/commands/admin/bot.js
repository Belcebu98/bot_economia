const { updateGroupConfig } = require('../../utils/db');
const { professionalResponse } = require('../../utils/group');

module.exports = {
    name: 'bot',
    aliases: ['botstate'],
    adminOnly: true,
    description: 'Enciende o apaga al bot en este grupo.',
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) {
            return professionalResponse(sock, m.key.remoteJid, '❌ Este comando solo funciona en grupos.', [m.sender || m.key.participant], { quoted: m });
        }

        if (!args[0]) {
            return professionalResponse(sock, m.key.remoteJid, '⚠️ *Uso Incorrecto:*\nDebes especificar si quieres encender o apagar al bot.\nEjemplo: *!bot off* o *!bot on*', [m.sender || m.key.participant], { quoted: m });
        }

        const action = args[0].toLowerCase();

        if (action === 'off') {
            await updateGroupConfig(m.key.remoteJid, { botEnabled: false });
            await professionalResponse(sock, m.key.remoteJid, '🔕 *Modo Suspensión Activado*\n\nEl bot ha sido **silenciado** en este grupo. Ignoraré todos los mensajes y comandos hasta que un admin ejecute *!bot on*.', [m.sender || m.key.participant], { quoted: m });
        } else if (action === 'on') {
            await updateGroupConfig(m.key.remoteJid, { botEnabled: true });
            await professionalResponse(sock, m.key.remoteJid, '🔔 *Bot Reactivado*\n\nVuelvo a estar operativo en este grupo.', [m.sender || m.key.participant], { quoted: m });
        } else {
            return professionalResponse(sock, m.key.remoteJid, '⚠️ *Uso Incorrecto:*\nArgumento no válido. Usa *on* u *off*.', [m.sender || m.key.participant], { quoted: m });
        }
    }
};
