const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const { generateTextResponse, generateVisionResponse } = require('../../services/ai');
const { professionalResponse } = require("../../utils/group");
const style = require("../../utils/style");
const { iaQueue } = require("../../utils/queue");

module.exports = {
    name: 'ia',
    aliases: ['gemini', 'chat', 'pregunta'],
    description: 'Habla con la Inteligencia Artificial (Soporta imágenes)',
    async execute(sock, m, args) {
        return iaQueue.push(async () => {
            try {
                // 1. Detección de imagen (enviada directamente o respondida)
                let imageMsg = m.message?.imageMessage;
                if (!imageMsg && m.message?.extendedTextMessage?.contextInfo?.quotedMessage?.imageMessage) {
                    imageMsg = m.message.extendedTextMessage.contextInfo.quotedMessage.imageMessage;
                }

                const prompt = args.join(' ') || (imageMsg ? "Describe esta imagen en detalle." : "");

                if (!prompt && !imageMsg) {
                    return professionalResponse(sock, m.key.remoteJid, '🤖 *¿En qué puedo ayudarte?*\nEscribe un texto o responde a una imagen. Ej: *!ia Hola*', [m.sender || m.key.participant], { quoted: m });
                }

                await sock.sendMessage(m.key.remoteJid, { react: { text: '🧠', key: m.key } });

                let iaResponse = "";

                // 2. Procesamiento Multimodal (Visión) vs Texto
                if (imageMsg) {
                    // Descargar buffer de la imagen desde WhatsApp
                    const stream = await downloadContentFromMessage(imageMsg, 'image');
                    let buffer = Buffer.from([]);
                    for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);

                    iaResponse = await generateVisionResponse(prompt, buffer, "image/jpeg");
                } else {
                    iaResponse = await generateTextResponse(prompt);
                }

                // 3. Renderizado y envío
                const text = style.section('Asistente Virtual', iaResponse);

                await professionalResponse(sock, m.key.remoteJid, text, [m.sender || m.key.participant], { quoted: m });
                await sock.sendMessage(m.key.remoteJid, { react: { text: '✅', key: m.key } });

            } catch (error) {
                console.error("[IA Command Error]:", error);
                await sock.sendMessage(m.key.remoteJid, { react: { text: '❌', key: m.key } });

                if (error.message && error.message.includes("SAFETY")) {
                    return professionalResponse(sock, m.key.remoteJid, '🚫 *Bloqueo de Seguridad:* Mi filtro ético no me permite generar una respuesta para esto.', [m.sender || m.key.participant], { quoted: m });
                }

                if (error.message && error.message.includes("API_KEY")) {
                    return professionalResponse(sock, m.key.remoteJid, '❌ *Error de Configuración:* La clave de GEMINI_API_KEY no es válida o falta en el archivo .env', [m.sender || m.key.participant], { quoted: m });
                }

                professionalResponse(sock, m.key.remoteJid, '❌ *Error Interno:* Los servidores de Google AI no están respondiendo ahora mismo.', [m.sender || m.key.participant], { quoted: m });
            }
        });
    }
};
