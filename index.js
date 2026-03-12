import makeWASocket, { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } from '@whiskeysockets/baileys';
import pino from 'pino';
import readline from 'readline';
import { handleMessage } from './messageHandler.js';
import { ownerNumbers } from './config.js'; // Importamos la configuración

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

const question = (text) => new Promise((resolve) => rl.question(text, resolve));

async function connectToWhatsApp() {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');
    const { version, isLatest } = await fetchLatestBaileysVersion();
    console.log(`Usando Baileys v${version.join('.')}, ¿es la última versión?: ${isLatest}`);

    const sock = makeWASocket({
        version,
        auth: state,
        logger: pino({ level: 'silent' }),
        printQRInTerminal: false, 
    });

    if (!sock.authState.creds.registered) {
        console.log("------------------------------------------------\n");
        const phoneNumber = await question('Por favor, introduce tu número de WhatsApp con el código de país (ej: +14155552671): \n');
        const code = await sock.requestPairingCode(phoneNumber);
        console.log(`\nTu código de emparejamiento es: ${code}\n`);
        console.log("Abre WhatsApp en tu teléfono > Dispositivos Vinculados > Vincular un dispositivo > Vincular con número de teléfono.");
        console.log("------------------------------------------------\n");
    }

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect } = update;
        if (connection === 'close') {
            const statusCode = (lastDisconnect.error)?.output?.statusCode;
            if (statusCode !== DisconnectReason.loggedOut) {
                console.log('Conexión perdida. Reiniciando...');
                process.exit(1);
            } else {
                console.log('Sesión cerrada (loggedOut). Borra la carpeta \'auth_info_baileys\' y reinicia.');
                process.exit(0);
            }
        } else if (connection === 'open') {
            console.log('¡Conexión abierta! Bot listo y escuchando exclusivamente en el grupo autorizado.');
            try { rl.close(); } catch {} 
        }
    });

    sock.ev.on('messages.upsert', async (m) => {
        const msg = m.messages[0];
        const chatJid = msg.key.remoteJid;

        // -- MURO DE SEGURIDAD ESTRICTO --
        // Solo procesar si el mensaje viene del grupo autorizado en config.js
        if (!ownerNumbers.includes(chatJid)) {
            return; // Ignorar silenciosamente cualquier otro chat.
        }

        if (!msg || !msg.message || m.type !== 'notify') {
            return;
        }

        // Log para confirmar que el mensaje pasó el filtro de grupo
        console.log(`[FILTRO OK] Mensaje del grupo ${chatJid} pasa al messageHandler.`);

        try {
            // Delegamos el mensaje al messageHandler que contiene la lógica de `farm` y promesas.
            await handleMessage(sock, msg);
        } catch (error) {
            console.error('[ERROR] Fallo al procesar el mensaje:', error);
        }
    });

    return sock;
}

connectToWhatsApp().catch(err => console.error("Error fatal al iniciar:", err));
