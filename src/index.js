const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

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

const {
    default: makeWASocket,
    DisconnectReason,
    fetchLatestBaileysVersion,
    makeCacheableSignalKeyStore
} = require('@whiskeysockets/baileys');
const pino = require('pino');
const fs = require('fs');
const config = require('./config/index');
const logger = require('./utils/logger');
const { initDB, initStats, flushStats } = require('./utils/db');
const useMongoAuthState = require('./utils/mongoAuth');

const commands = new Map();
const events = new Map();
let globalAuthState = null;

// ── Variables de Reconexión de Fase 6 ──
let connectionRetries = 0;
let reconnectTimer = null;
let isShuttingDown = false;
let healthInterval = null;

// Sistema de escala de tiempo para reconexiones (Evita baneos de WhatsApp)
function getReconnectDelay(retries) {
    const base = 5000;
    const max = 60000;
    return Math.min(base * Math.pow(2, retries - 1), max);
}

// Resucitador Automático (Health Check). Monitoriza conexiones muertas de Docker.
function startHealthCheck(sock) {
    if (healthInterval) clearInterval(healthInterval);

    healthInterval = setInterval(async () => {
        try {
            if (!sock?.ws || sock.ws.readyState !== 1) { // 1 = OPEN
                logger.warn('[HealthCheck] El socket se ha quedado congelado o cerrado sin avisar. Forzando reconexión...');
                clearInterval(healthInterval);
                connectionRetries++;
                const delay = getReconnectDelay(connectionRetries);
                reconnectTimer = setTimeout(() => startBot(), delay);
            }
        } catch (e) {
            logger.error(`[HealthCheck] Error: ${e.message}`);
        }
    }, 5 * 60 * 1000); // Revisar cada 5 minutos
}

const loadCommands = (dir) => {
    const files = fs.readdirSync(dir);
    for (const file of files) {
        const fullPath = path.join(dir, file);
        if (fs.statSync(fullPath).isDirectory()) {
            loadCommands(fullPath);
        } else if (file.endsWith('.js')) {
            try {
                const command = require(fullPath);
                [].concat(command).forEach(cmd => {
                    if (cmd.name) {
                        commands.set(cmd.name, cmd);
                        if (cmd.aliases) cmd.aliases.forEach(a => commands.set(a, cmd));
                    }
                });
            } catch (e) {
                logger.error(`Load Error (${file}): ${e.message}`);
            }
        }
    }
};

const getCommandsCount = () => commands.size;

const loadEvents = (dir, sock) => {
    const files = fs.readdirSync(dir);
    for (const file of files) {
        const fullPath = path.join(dir, file);
        if (fs.statSync(fullPath).isDirectory()) {
            loadEvents(fullPath, sock);
        } else if (file.endsWith('.js')) {
            try {
                const eventName = file.replace('.js', '');
                const handler = require(fullPath);
                events.set(eventName, handler);

                // Mapeo automático de eventos de Baileys
                if (eventName === 'groups') {
                    sock.ev.on('group-participants.update', async (u) => {
                        try { await handler(sock, u); } catch (e) { logger.error(`Group Event: ${e.message}`); }
                    });
                }
                // Se pueden añadir más mapeos aquí (connection.update, etc.)
            } catch (e) {
                logger.error(`Event Load Error (${file}): ${e.message}`);
            }
        }
    }
};

const cmdPath = path.join(__dirname, 'commands');
if (fs.existsSync(cmdPath)) loadCommands(cmdPath);

const validateEnv = () => {
    const required = ['MONGO_URI', 'OWNER_NUMBER'];
    const missing = required.filter(key => !process.env[key]);
    if (missing.length > 0) {
        logger.error(`Faltan variables críticas en el .env: ${missing.join(', ')}`);
        process.exit(1);
    }
};

async function startBot() {
    if (isShuttingDown) return;
    if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
    }
    try {
        validateEnv();
        await initDB();
        await initStats();

        // MongoDB Auth State
        if (!globalAuthState) {
            const mongoose = require('mongoose');
            const collection = mongoose.connection.db.collection('auth_info_baileys');
            globalAuthState = await useMongoAuthState(collection);
        }
        const { state, saveCreds } = globalAuthState;

        let version;
        try { version = (await fetchLatestBaileysVersion()).version; }
        catch (e) { version = [2, 3000, 1015901307]; }

        const sock = makeWASocket({
            version,
            logger: pino({ level: 'silent' }),
            printQRInTerminal: false,
            browser: config.connection.browser,
            syncFullHistory: false,
            generateHighQualityLinkPreview: false,
            getMessage: async (key) => {
                return undefined;
            },
            auth: {
                creds: state.creds,
                keys: makeCacheableSignalKeyStore(state.keys, pino({ level: 'silent' })),
            },
        });
        global.lastSock = sock;

        // VINCULACIÓN DIRECTA Y SEGURA DE MENSAJES (Bypass de loadEvents para garantizar respuesta)
        sock.ev.on('messages.upsert', async (upsert) => {
            try {
                const { handleMessages } = require('./messageHandler');
                await handleMessages(sock, upsert, commands);
            } catch (err) {
                logger.error(`Error crítico procesando mensaje: ${err.message}`);
            }
        });

        sock.ev.on('creds.update', saveCreds);

        sock.ev.on('connection.update', async (update) => {
            const { connection, lastDisconnect, qr } = update;
            if (qr) require('qrcode-terminal').generate(qr, { small: true });

            if (connection === 'close') {
                connectionRetries++;
                const code = lastDisconnect?.error?.output?.statusCode;
                logger.warn(`Desconectado. Razón: ${code}. Reintentando (${connectionRetries})...`);
                logger.error('Full Disconnect Trace:', lastDisconnect?.error || lastDisconnect);

                if (code === DisconnectReason.loggedOut || code === 401) {
                    logger.error('Sesión inválida o cerrada desde el móvil. Purgando credenciales de la base de datos...');
                    try {
                        const mongoose = require('mongoose');
                        await mongoose.connection.db.collection('auth_info_baileys').drop();
                        logger.info('Colección auth_info_baileys purgada correctamente. El bot generará un nuevo QR al reiniciar.');
                    } catch (err) {
                        logger.error('No se pudo purgar la sesión automáticamente. Bórrala manual en MongoDB.', err);
                    }
                    process.exit(1);
                } else {
                    const delay = getReconnectDelay(connectionRetries);
                    logger.warn(`Modo reinicio por backoff: Esperando ${delay / 1000}s para reintento #${connectionRetries}...`);
                    reconnectTimer = setTimeout(() => startBot(), delay);
                }
            } else if (connection === 'open') {
                connectionRetries = 0; // Reset éxito
                startHealthCheck(sock);
                const botJid = sock.user.id.split(':')[0] + '@s.whatsapp.net';
                config.botNumber = botJid; // Actualizar config global
                global.botNumber = botJid; // Mantener global por compatibilidad

                const cmdList = Array.from(commands.keys()).join(', ');

                // Formateo visual chulo para el arranque
                const numSpace = `│ Número: ${botJid.padEnd(29)}`;
                const cmdSpace = `│ Comandos Cargados: ${commands.size.toString().padEnd(19)}`;

                logger.info('╭───────────────────────────────────────────');
                logger.info('│ SISTEMA ONLINE                         ');
                logger.info(numSpace);
                logger.info(cmdSpace);
                logger.info('╰───────────────────────────────────────────');

                // Cargar eventos dinámicamente AQUI para asegurar que sock existe
                const eventPath = path.join(__dirname, 'events');
                if (fs.existsSync(eventPath)) {
                    logger.info('Cargando eventos dinámicos...');
                    loadEvents(eventPath, sock);
                } else {
                    logger.warn('No se encontró la carpeta de eventos.');
                }

                // Sincronización inicial de usuarios y grupos
                const { syncGroupsAndUsers } = require('./utils/db');
                syncGroupsAndUsers(sock).catch(err => logger.error(`Sync Error: ${err.message}`));
            }
        });

    } catch (err) {
        logger.error(`FATAL START: ${err.message}`);
        if (!isShuttingDown) {
            connectionRetries++;
            const delay = getReconnectDelay(connectionRetries);
            reconnectTimer = setTimeout(() => startBot(), delay);
        }
    }
}

const shutdown = async (signal) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    logger.info(`Shutting down (${signal})...`);
    if (reconnectTimer) clearTimeout(reconnectTimer);
    if (healthInterval) clearInterval(healthInterval);
    await flushStats().catch(() => { });
    process.exit(0);
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startBot();
