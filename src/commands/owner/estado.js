const os = require('os');
const { mediaQueue, iaQueue } = require('../../utils/queue');
// La base de datos se lee de global.db directamente
const style = require('../../utils/style');
const { professionalResponse } = require('../../utils/group');

module.exports = {
    name: 'estado',
    aliases: ['debug', 'status', 'health'],
    description: 'Muestra el estado de salud y recursos del bot',
    ownerOnly: true,
    async execute(sock, m, args) {

        const ramUsed = (process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2);
        const ramTotal = (os.totalmem() / 1024 / 1024 / 1024).toFixed(2);
        const uptime = process.uptime();
        const hours = Math.floor(uptime / 3600);
        const mins = Math.floor((uptime % 3600) / 60);

        const body = `💻 **Recursos**\n` +
            `• RAM: ${ramUsed} MB / ${Math.round(ramTotal * 1024)} MB\n` +
            `• Uptime: ${hours}h ${mins}m\n` +
            `• Plataforma: ${os.platform()} (${os.arch()})\n\n` +
            `📥 **Colas de Tareas**\n` +
            `• Media (Stickers): ${mediaQueue.running}/${mediaQueue.concurrency} (${mediaQueue.queue.length} en espera)\n` +
            `• IA (Gemini): ${iaQueue.running}/${iaQueue.concurrency} (${iaQueue.queue.length} en espera)\n\n` +
            `🗄️ **Base de Datos**\n` +
            `• Usuarios: ${Object.keys(global.db?.users || {}).length}\n` +
            `• Grupos: ${Object.keys(global.db?.groups || {}).length}\n` +
            `• JIDs Mapeados: ${Object.keys(global.db?.jidMap || {}).length}`;

        const res = style.createCard('ESTADO DEL SISTEMA', body);

        await professionalResponse(sock, m.key.remoteJid, res, [m.sender || m.key.participant || m.participant], { quoted: m });
    }
};
