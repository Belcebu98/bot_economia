/**
 * Extrae de forma robusta el texto real y las menciones ocultas del objeto complejo de Baileys
 * @param {object} m - Objeto de mensaje original
 */
function parseMessageContent(m) {
    // Filtrar llaves internas inyectadas por Baileys/WhatsApp para obtener el tipo real
    const validKeys = Object.keys(m.message || {}).filter(k => k !== 'messageContextInfo' && k !== 'senderKeyDistributionMessage');
    let msgType = validKeys[0] || Object.keys(m.message || {})[0];
    let msgContent = m.message[msgType];

    // Desentrañar mensajes efímeros (ViewOnce)
    if (msgType === 'viewOnceMessage' || msgType === 'viewOnceMessageV2' || msgType === 'ephemeralMessage') {
        msgContent = msgContent.message ? msgContent.message[Object.keys(msgContent.message)[0]] : msgContent;
        msgType = Object.keys(m.message[msgType]?.message || {})[0];
    }

    // Identificar el cuerpo principal según el tipo de archivo adjunto o mensaje
    const body = (
        m.message.conversation ||
        msgContent?.text ||
        msgContent?.caption ||
        m.message.extendedTextMessage?.text ||
        m.message.imageMessage?.caption ||
        m.message.videoMessage?.caption ||
        m.message.documentMessage?.caption ||
        m.message.templateButtonReplyMessage?.selectedId ||
        m.message.buttonsResponseMessage?.selectedButtonId ||
        m.message.listResponseMessage?.singleSelectReply?.selectedRowId ||
        ""
    ).trim();

    // Obtener contexto extra del framework (ej. si alguien responde visualmente a otro)
    const contextInfo = msgContent?.contextInfo || m.message?.extendedTextMessage?.contextInfo || {};

    // LIMPIEZA SEGURA: Normalizar JIDs multi-dispositivo (quitar :xx) pero PRESERVAR LIDs intactos.
    // La resolución LID→PN real la hace resolveJid() en messageHandler y los comandos.
    let mentionedJids = contextInfo.mentionedJid || [];
    mentionedJids = mentionedJids.map(jid => {
        if (typeof jid !== 'string') return jid;
        // Solo quitar el sufijo de multi-dispositivo (:xx) manteniendo el dominio original
        if (jid.includes(':')) {
            const [idPart, domain] = jid.split('@');
            const cleanId = idPart.split(':')[0];
            return domain ? `${cleanId}@${domain}` : cleanId;
        }
        return jid;
    });

    let quotedParticipant = contextInfo.participant || null;
    if (quotedParticipant && typeof quotedParticipant === 'string' && quotedParticipant.includes(':')) {
        const [idPart, domain] = quotedParticipant.split('@');
        const cleanId = idPart.split(':')[0];
        quotedParticipant = domain ? `${cleanId}@${domain}` : cleanId;
    }

    return {
        body,
        msgType,
        mentionedJids,
        quotedParticipant
    };
}

/**
 * Serializador Universal Base: Envuelve un mensaje raw de Baileys
 * y le inyecta métodos amigables como m.reply() y m.quoted.sender
 * @param {object} sock - El socket principal
 * @param {object} m - Objeto de mensaje original
 */
async function serializeMessage(sock, m) {
    if (m.isSerialized) return m;

    const { body, msgType, mentionedJids, quotedParticipant } = parseMessageContent(m);

    m.body = body;
    m.msgType = msgType;
    m.mentioned = mentionedJids;

    const msgData = m.message[msgType] || {};

    // Check if message has media directly
    m.hasMedia = !!(msgData.imageMessage || msgData.videoMessage || msgData.documentMessage || msgData.audioMessage || msgData.stickerMessage || msgData.gifPlayback);

    // Setup quote object natively
    m.quoted = null;
    if (msgData.contextInfo && msgData.contextInfo.quotedMessage) {
        m.quoted = {
            message: msgData.contextInfo.quotedMessage,
            sender: quotedParticipant,
            hasMedia: !!(msgData.contextInfo.quotedMessage.imageMessage ||
                msgData.contextInfo.quotedMessage.videoMessage ||
                msgData.contextInfo.quotedMessage.documentMessage ||
                msgData.contextInfo.quotedMessage.stickerMessage ||
                msgData.contextInfo.quotedMessage.audioMessage)
        };

        // Extract quoted text
        const qm = msgData.contextInfo.quotedMessage;
        m.quoted.text = qm.conversation ||
            qm.extendedTextMessage?.text ||
            qm.imageMessage?.caption ||
            qm.videoMessage?.caption ||
            '';
    }

    // Inyectores mágicos
    const { professionalResponse, getCachedMetadataOnly } = require('../utils/group');

    // Inyectores de Datos de Grupo (Sugerencia del amigo para .eval m.admins)
    const chat = m.key.remoteJid;
    if (chat && chat.endsWith('@g.us')) {
        const { getCachedMetadata } = require('../utils/group');
        // Usamos la versión asíncrona para que el bot no se rinda si el cache aún no existe (ej: tras restart)
        const metadata = await getCachedMetadata(sock, chat).catch(() => null);

        if (metadata) {
            const { resolveJid } = require('../utils/db');
            m.metadata = metadata;

            // --- 🧠 MAPEO PROFESIONAL (Sugerencia del amigo) ---
            // Limpiamos los objetos para que tengan la estructura exacta que el usuario quiere ver en el eval
            m.participants = (metadata?.participants || []).map(p => {
                const id = p.id || p.jid || p.lid;
                let jid = resolveJid(id);

                // --- 🛡️ FILTRO ANTI-GHOST (Sugerencia del amigo) ---
                const pnDigits = (jid || '').split('@')[0].replace(/\D/g, '');
                const idDigits = (id || '').split('@')[0].replace(/\D/g, '');
                if (pnDigits === idDigits || pnDigits.length >= 15) jid = id;

                return { id, jid };
            });

            m.admins = (metadata?.participants || [])
                .filter(p => p.admin === 'admin' || p.admin === 'superadmin' || p.isAdmin || p.isSuperAdmin)
                .map(p => {
                    const id = p.id || p.jid || p.lid;
                    let jid = resolveJid(id);

                    // --- 🛡️ FILTRO ANTI-GHOST ---
                    const pnDigits = (jid || '').split('@')[0].replace(/\D/g, '');
                    const idDigits = (id || '').split('@')[0].replace(/\D/g, '');
                    if (pnDigits === idDigits || pnDigits.length >= 15) jid = id;

                    return { id, jid };
                });

            // Flag de conveniencia para saber si el remitente es admin del grupo actual
            m.isGroupAdmin = (m.admins || []).some(a => a.id === m.sender || a.jid === m.sender);
        } else {
            // Fallbacks de seguridad si falla la descarga de metadata
            m.participants = [];
            m.admins = [];
            m.isGroupAdmin = false;
        }
    }

    // --- 👑 INYECTORES DE RANGO (Sugerencia del amigo) ---
    const { isOwner } = require('../utils/group');
    const { getUser } = require('../utils/db');

    const userGlobal = getUser(m.sender);
    m.isOwner = m.key.fromMe || isOwner(m);
    m.user = userGlobal; // Perfil global directo en el mensaje (db.users)

    m.reply = async (text, mentions = [], options = {}) => {
        return await professionalResponse(sock, chat, text, mentions, { quoted: m, ...options });
    };

    m.isSerialized = true;
    return m;
}

module.exports = {
    parseMessageContent,
    serializeMessage
};
