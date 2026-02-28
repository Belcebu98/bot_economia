const os = require('os');
const { mediaQueue, iaQueue } = require('../../utils/queue');
const { userCache, dbCache, jidMap } = require('../../utils/db');
const style = require('../../utils/style');
const { professionalResponse } = require('../../utils/group');

module.exports = {
    name: 'estado',
    aliases: ['debug', 'status', 'health'],
    description: 'Muestra el estado de salud y recursos del bot',
    async execute(sock, m, args) {
        if (!m.key.fromMe && !args.includes('--force')) return; // Solo owner por defecto

        const ramUsed = (process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2);
        const ramTotal = (os.totalmem() / 1024 / 1024 / 1024).toFixed(2);
        const uptime = process.uptime();
        const hours = Math.floor(uptime / 3600);
        const mins = Math.floor((uptime % 3600) / 60);

        let res = style.header('📊 ESTADO DEL SISTEMA');

        res += style.section('💻 Recursos',
            `• RAM: ${ramUsed} MB / ${Math.round(ramTotal * 1024)} MB\n` +
            `• Uptime: ${hours}h ${mins}m\n` +
            `• Plataforma: ${os.platform()} (${os.arch()})`
        );

        res += style.section('📥 Colas de Tareas',
            `• Media (Stickers): ${mediaQueue.running}/${mediaQueue.concurrency} (${mediaQueue.queue.length} en espera)\n` +
            `• IA (Gemini): ${iaQueue.running}/${iaQueue.concurrency} (${iaQueue.queue.length} en espera)`
        );

        res += style.section('🗄️ Base de Datos (Caché)',
            `• Usuarios: ${Object.keys(userCache).length}\n` +
            `• Grupos: ${Object.keys(dbCache).length}\n` +
            `• JIDs Mapeados: ${Object.keys(jidMap).length}`
        );

        await professionalResponse(sock, m.key.remoteJid, res, [m.sender || m.key.participant || m.participant], {quoted: m});
    }
};
