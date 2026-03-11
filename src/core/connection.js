const {
    default: makeWASocket,
    DisconnectReason,
    fetchLatestBaileysVersion,
    makeCacheableSignalKeyStore,
    useMultiFileAuthState
} = require('@whiskeysockets/baileys');
const pino = require('pino');
const config = require('../config/index');
const logger = require('../utils/logger');
const { initDB } = require('../utils/db');
const loader = require('./loader');
const { handleMessages } = require('../messageHandler');

let globalAuthState = null;
let connectionRetries = 0;
let reconnectTimer = null;
let isShuttingDown = false;
let healthInterval = null;
let botStarting = false;

function getReconnectDelay(retries) {
    const base = 5000;
    const max = 60000;
    return Math.min(base * Math.pow(2, retries - 1), max);
}

function startHealthCheck(sock) {
    if (healthInterval) clearInterval(healthInterval);

    healthInterval = setInterval(async () => {
        try {
            // En las nuevas versiones de Baileys, el WebSocket está en sock.ws y puede que no exponga readyState de la misma forma,
            // o que la comprobación estricta !== 1 falle si es un proxy.
            // Alternativa: Si el socket fuera null o estuviera cerrado, la librería emitiría 'connection.update' con 'close'.
            // Haremos un ping manual o comprobaremos si la sesión sigue viva internamente.
            if (sock && sock.ws) {
                const state = sock.ws.readyState;
                // 1 = OPEN. Si es undefined, no podemos asegurar que esté cerrado, así que no forzamos.
                if (state !== undefined && state !== 1) {
                    logger.warn(`[HealthCheck] WebSocket state is ${state}, not OPEN. Forzando reconexión...`);
                    clearInterval(healthInterval);
                    connectionRetries++;
                    const delay = getReconnectDelay(connectionRetries);
                    reconnectTimer = setTimeout(() => startBot(), delay);
                }
            }
        } catch (e) {
            logger.error(`[HealthCheck] Error: ${e.message}`);
        }
    }, 5 * 60 * 1000);
}

const validateEnv = () => {
    const required = ['OWNER_NUMBER'];
    const missing = required.filter(key => !process.env[key]);
    if (missing.length > 0) {
        logger.error(`Faltan variables críticas en el .env: ${missing.join(', ')}`);
        process.exit(1);
    }
};

async function startBot() {
    if (isShuttingDown || botStarting) return;
    botStarting = true;

    if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
    }

    try {
        // --- 🛡️ ANTI-DUPLICADO: Cerrar socket anterior si existe ---
        if (global.lastSock) {
            try {
                global.lastSock.ev.removeAllListeners();
                global.lastSock.terminate();
            } catch (e) { }
            global.lastSock = null;
        }

        validateEnv();
        await initDB();

        // --- 🧬 RESET DE SESIÓN (SEGURO: NO BORRADO AUTOMÁTICO) ---
        if (process.env.RESET_SESSION === 'true') {
            logger.warn('⚠️ [RESET_SESSION] Detectado, pero el borrado automático está deshabilitado por seguridad.');
            logger.warn('ℹ️ Si quieres cerrar sesión manualmente, elimina la carpeta auth_info_baileys y reinicia.');
            process.exit(0);
        }

        // Auth State Local (Multi-file)
        if (!globalAuthState) {
            logger.info('Usando autenticación basada en archivos locales (auth_info_baileys)...');
            globalAuthState = await useMultiFileAuthState('auth_info_baileys');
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
            getMessage: async () => undefined,
            auth: {
                creds: state.creds,
                keys: makeCacheableSignalKeyStore(state.keys, pino({ level: 'silent' })),
            },
        });
        global.lastSock = sock;

        // --- 🔗 EMPAREJAMIENTO POR CÓDIGO DE 8 DÍGITOS (NUEVO) ---
        if (!sock.authState.creds.registered) {
            const pairingNumber = process.env.PAIRING_NUMBER;
            if (pairingNumber) {
                // Darle tiempo a la conexión a establecer los Handshakes
                setTimeout(async () => {
                    try {
                        const code = await sock.requestPairingCode(pairingNumber.replace(/\D/g, ''));
                        const formattedCode = code?.match(/.{1,4}/g)?.join('-') || code;
                        logger.info('╭───────────────────────────────────────────');
                        logger.info('│ 🔑 CÓDIGO DE VINCULACIÓN LISTO            ');
                        logger.info(`│ 👉 ${formattedCode}`);
                        logger.info('│ Pon esto en tu WhatsApp -> Vincular Disp.');
                        logger.info('╰───────────────────────────────────────────');
                    } catch (err) {
                        logger.error(`Error pidiendo el código de 8 dígitos: ${err.message}`);
                    }
                }, 3000);
            } else {
                logger.info('📌 Consejo: Si prefieres vincularte con el Código de 8 Dígitos en lugar del QR, pon tu número en tu archivo .env -> PAIRING_NUMBER=34600112233');
            }
        }

        // Message Listener
        sock.ev.on('messages.upsert', async (upsert) => {
            try {
                const { harvestIdentities } = require('../utils/db');
                // Captura proactiva de identidades desde los metadatos del mensaje (Alt fields)
                for (const msg of upsert.messages) {
                    const jid = msg.key.participant || msg.key.remoteJid;
                    const pn = msg.key.participantAlt || msg.key.remoteJidAlt;
                    if (jid && pn && jid.includes('@lid') && pn.includes('@s.whatsapp.net')) {
                        harvestIdentities([{ id: pn, lid: jid }]).catch(() => { });
                    }
                }
                await handleMessages(sock, upsert, loader.getCommandsMap());
            } catch (err) {
                logger.error(`Error crítico procesando mensaje: ${err.message}`);
            }
        });

        // --- 🧬 NUEVOS EVENTOS BAILEYS v7 (GESTIÓN DE IDENTIDAD) ---
        
        // Mapeo directo LID <-> Teléfono proporcionado por WhatsApp
        sock.ev.on('lid-mapping.update', async (mappings) => {
            try {
                const { harvestIdentities } = require('../utils/db');
                const formatted = mappings.map(m => ({ id: m.pn, lid: m.lid }));
                await harvestIdentities(formatted);
                logger.debug(`[Identity] Procesados ${mappings.length} nuevos mapeos LID de WhatsApp.`);
            } catch (err) {
                logger.error(`Error en lid-mapping.update: ${err.message}`);
            }
        });

        // Historial inicial (contiene mapas JID-LID del dispositivo principal)
        sock.ev.on('messaging-history.set', async ({ contacts }) => {
            try {
                const { harvestIdentities } = require('../utils/db');
                const formatted = (contacts || [])
                    .filter(c => c.id && c.lid)
                    .map(c => ({ id: c.id, lid: c.lid }));
                
                if (formatted.length > 0) {
                    await harvestIdentities(formatted);
                    logger.info(`[Identity] Cosechadas ${formatted.length} identidades desde el historial.`);
                }
            } catch (err) {
                logger.error(`Error en messaging-history.set: ${err.message}`);
            }
        });

        // --- 🛡️ ESCUDO ANTI-LLAMADAS (ANTI-BAN) ---
        // WhatsApp banea bots si reciben muchas llamadas y no contestan.
        // Aquí detectamos si nos llaman, rechazamos instantáneamente y evitamos que bloqueen el bot.
        sock.ev.on('call', async (calls) => {
            for (const call of calls) {
                if (call.status === 'offer') {
                    try {
                        logger.warn(`Llamada entrante bloqueada/rechazada de: ${call.from}`);
                        await sock.rejectCall(call.id, call.from);
                    } catch (e) {
                        logger.error(`Error al rechazar llamada: ${e.message}`);
                    }
                }
            }
        });

        // Group Participants Listener (Nativo, instantáneo, ignora lag de BD)
        const handleParticipantsUpdate = require('../events/participants');
        sock.ev.on('group-participants.update', async (update) => {
            try {
                await handleParticipantsUpdate(sock, update);
            } catch (err) {
                logger.error(`Error crítico procesando actualización de grupo: ${err.message}`);
            }
        });

        sock.ev.on('creds.update', saveCreds);

        sock.ev.on('connection.update', async (update) => {
            const { connection, lastDisconnect, qr } = update;
            if (qr && !process.env.PAIRING_NUMBER) {
                require('qrcode-terminal').generate(qr, { small: true });
            }

            if (connection === 'close') {
                botStarting = false; // Permitir que el sistema intente iniciar de nuevo
                connectionRetries++;
                const code = lastDisconnect?.error?.output?.statusCode;
                logger.warn(`Desconectado. Razón: ${code}. Reintentando (${connectionRetries})...`);

                if (code === DisconnectReason.loggedOut || code === 401 || code === 403 || code === 405) {
                    logger.error(`Sesión inválida o terminada (Razón: ${code}).`);
                    logger.error('🛡️ El borrado automático de sesión está deshabilitado por seguridad.');
                    logger.error('ℹ️ Si necesitas reset manual: rm -rf auth_info_baileys y vuelve a vincular.');
                    process.exit(1);
                } else {
                    const delay = getReconnectDelay(connectionRetries);
                    logger.warn(`Modo reinicio por backoff: Esperando ${delay / 1000}s...`);
                    reconnectTimer = setTimeout(() => startBot(), delay);
                }
            } else if (connection === 'open') {
                global.startTime = global.startTime || Date.now();
                connectionRetries = 0;
                botStarting = false;
                startHealthCheck(sock);

                const botJid = sock.user.id.split(':')[0] + '@s.whatsapp.net';
                config.botNumber = botJid;
                global.botNumber = botJid;

                const numSpace = `│ Número: ${botJid.padEnd(29)}`;
                const cmdSpace = `│ Comandos Cargados: ${loader.getCommandsCount().toString().padEnd(19)}`;

                logger.info('╭───────────────────────────────────────────');
                logger.info('│ SISTEMA ONLINE                         ');
                logger.info(numSpace);
                logger.info(cmdSpace);
                logger.info('╰───────────────────────────────────────────');

                loader.loadEvents(sock);

                // contacts.upsert y contacts.update los gestiona loader.js para evitar duplicados

                // Gestión de grupos (Solo lo necesario)
                sock.ev.on('groups.upsert', (groups) => {
                    groups.forEach(g => {
                        const { harvestIdentities, autoSyncGroup } = require('../utils/db');
                        if (g.participants) harvestIdentities(g.participants).catch(() => { });

                        // Sincronización controlada al entrar a nuevos grupos o al iniciar
                        autoSyncGroup(sock, g.id || g.remoteJid).catch(() => { });
                    });
                });

                // Gestión de Contactos (Captura de LIDs en perfiles)
                sock.ev.on('contacts.upsert', async (contacts) => {
                    const { harvestIdentities } = require('../utils/db');
                    const formatted = contacts
                        .filter(c => c.id && c.lid)
                        .map(c => ({ id: c.id, lid: c.lid }));
                    if (formatted.length > 0) await harvestIdentities(formatted);
                });

                sock.ev.on('contacts.update', async (updates) => {
                    const { harvestIdentities } = require('../utils/db');
                    const formatted = updates
                        .filter(c => c.id && c.lid)
                        .map(c => ({ id: c.id, lid: c.lid }));
                    if (formatted.length > 0) await harvestIdentities(formatted);
                });
            }
        });

    } catch (err) {
        logger.error(`FATAL START: ${err.message}`);
        botStarting = false;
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
    process.exit(0);
};

module.exports = { startBot, shutdown };
