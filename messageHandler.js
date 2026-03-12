import farmCommand from './commands/farm.js';
import { einfoPromiseResolvers, bankPromiseResolvers, betPromiseResolvers } from './state.js';

// Helper para obtener el texto de cualquier tipo de mensaje
function getMessageText(message) {
    if (!message) return '';
    return message.conversation || 
           message.extendedTextMessage?.text || 
           message.ephemeralMessage?.message?.extendedTextMessage?.text || 
           message.ephemeralMessage?.message?.conversation || 
           '';
}

// Lógica para manejar las respuestas del bot de economía
function handlePromiseResolution(m) {
    const messageText = getMessageText(m.message);
    const chatJid = m.key.remoteJid;

    // Si estamos esperando una respuesta de .einfo en este chat, la procesamos.
    if (einfoPromiseResolvers.has(chatJid)) {
        console.log(`[PROMISE] Resolviendo .einfo en ${chatJid}`);
        einfoPromiseResolvers.get(chatJid)(messageText);
        einfoPromiseResolvers.delete(chatJid);
        return true; // Mensaje manejado
    }
    // Si estamos esperando una respuesta de .bank en este chat, la procesamos.
    if (bankPromiseResolvers.has(chatJid)) {
        console.log(`[PROMISE] Resolviendo .bank en ${chatJid}`);
        bankPromiseResolvers.get(chatJid)(messageText);
        bankPromiseResolvers.delete(chatJid);
        return true; // Mensaje manejado
    }
    // Si estamos esperando una respuesta de .bet en este chat, la procesamos.
    if (betPromiseResolvers.has(chatJid)) {
        console.log(`[PROMISE] Resolviendo .bet en ${chatJid}`);
        betPromiseResolvers.get(chatJid)(messageText);
        betPromiseResolvers.delete(chatJid);
        return true; // Mensaje manejado
    }

    return false; // No era una respuesta esperada
}


export async function handleMessage(sock, m) {
    // No procesar si el mensaje no es válido.
    if (!m.message) return;

    // Primero, verificar si este mensaje es una respuesta que estamos esperando.
    // No se comprueba `fromMe` aquí, porque las respuestas vienen de otro bot.
    if (handlePromiseResolution(m)) {
        return; // Si era una respuesta, detenemos el procesamiento aquí.
    }

    const messageBody = getMessageText(m.message).trim().toLowerCase();
    const sender = m.key.remoteJid;

    // Segundo, verificar si es el comando de activación `farm`.
    // Este comando debe ser `fromMe: true`.
    if (messageBody === 'farm' && m.key.fromMe) {
        console.log(`[COMANDO] Activando ciclo de farmeo en ${sender} por comando 'farm' (fromMe).`);
        try {
            await farmCommand.execute(sock, sender);
        } catch (error) {
            console.error(`[ERROR] Fallo al ejecutar farmCommand:`, error);
        }
    }
}
