/**
 * Extrae de forma robusta el texto real y las menciones ocultas del objeto complejo de Baileys
 * @param {object} m - Objeto de mensaje original
 */
function parseMessageContent(m) {
    let msgType = Object.keys(m.message || {})[0];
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
    const mentionedJids = contextInfo.mentionedJid || [];
    const quotedParticipant = contextInfo.participant || null;

    return {
        body,
        msgType,
        mentionedJids,
        quotedParticipant
    };
}

module.exports = {
    parseMessageContent
};
