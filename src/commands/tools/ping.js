const style = require('../../utils/style');
const { professionalResponse } = require('../../utils/group');

module.exports = {
    name: 'ping',
    description: 'Comprueba el tiempo de latencia del bot.',
    aliases: ['p', 'pong'],

    async execute(sock, m, args) {
        const start = Date.now();
        const msgTime = m.messageTimestamp * 1000;
        const latency = ((start - msgTime) / 1000).toFixed(3);

        const uptimeSeconds = Math.floor(process.uptime());
        const d = Math.floor(uptimeSeconds / (3600 * 24));
        const h = Math.floor((uptimeSeconds % (3600 * 24)) / 3600);
        const m_time = Math.floor((uptimeSeconds % 3600) / 60);
        const s = Math.floor(uptimeSeconds % 60);

        const uptimeStr = `${d > 0 ? `${d}d ` : ''}${h > 0 ? `${h}h ` : ''}${m_time > 0 ? `${m_time}m ` : ''}${s}s`;
        const time = new Date().toLocaleTimeString('es-ES', { timeZone: 'Europe/Madrid' });

        const content = `⏳ LATENCIA: ${latency}s\n🤖 UPTIME: ${uptimeStr}\n🕒 HORA: ${time}\n☁️ HOST: VPS Pro`;
        const text = style.createCard('PONG', content, 'Bot activo y estable');

        await professionalResponse(sock, m.key.remoteJid, text, [m.sender || m.key.participant || m.participant], { quoted: m });
    }
};
