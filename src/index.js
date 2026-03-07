const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

// Guardar el tiempo de inicio para calcular el uptime en comandos
global.startTime = Date.now();

process.on('uncaughtException', (err) => {
    console.error('CRITICAL:', err.message);
    if (err.stack) console.error(err.stack);
});

process.on('unhandledRejection', (reason) => {
    console.error('REJECTION:', reason);
    if (reason && reason.stack) console.error(reason.stack);
});

// --- OVERRIDE GLOBAL CONSOLE PARA SILENCIAR LIBSIGNAL SPAM ---
const originalConsoleInfo = console.info;
console.info = function () {
    const text = typeof arguments[0] === 'string' ? arguments[0] : '';
    if (text.includes('Closing session:') || text.includes('SessionEntry') || text.includes('Removing old closed session')) {
        return; // Ignora el spam hardcodeado de node_modules/libsignal
    }
    originalConsoleInfo.apply(console, arguments);
};
// -------------------------------------------------------------

const loader = require('./core/loader');
const { startBot, shutdown } = require('./core/connection');
const logger = require('./utils/logger');

// 1. Cargar comandos inicialmente en RAM y habilitar Hot-Reloading
try {
    loader.loadCommands(); // Carga todos los comandos
    loader.watch();        // Activa el file watcher (Hot-Reloading) para cambios en vivo
} catch (e) {
    logger.error(`Error inicializando comandos: ${e.message}`);
}

// 2. Controladores de Apagado Seguro (Graceful Shutdown)
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

// 3. Iniciar la conexión de WhatsApp
startBot();
