const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const { generateTextResponse, generateVisionResponse, generateImage } = require('../../services/ai');
const { professionalResponse, getCachedMetadata, resolveIdentity, getDisplayNumber } = require("../../utils/group");
const style = require("../../utils/style");
const { iaQueue } = require("../../utils/queue");
const logger = require('../../utils/logger');

module.exports = {
    name: 'ia',
    aliases: ['gemini', 'chat', 'pregunta', 'dibuja', 'imagine'],
    description: 'Habla con la IA o genera imágenes. Ej: !ia dibuja un gato',
    async execute(sock, m, args) {
        return iaQueue.push(async () => {
            const chat = m.key.remoteJid;
            const sender = m.sender || m.key.participant || m.participant;
            const metadata = await getCachedMetadata(sock, chat);
            const participants = metadata?.participants || [];
            const realSender = resolveIdentity(sender, participants);

            try {
                // 1. Detección de imagen (enviada directamente o respondida)
                let imageMsg = m.message?.imageMessage;
                if (!imageMsg && m.message?.extendedTextMessage?.contextInfo?.quotedMessage?.imageMessage) {
                    imageMsg = m.message.extendedTextMessage.contextInfo.quotedMessage.imageMessage;
                }

                const prompt = args.join(' ') || (imageMsg ? "Describe esta imagen en detalle." : "");

                if (!prompt && !imageMsg) {
                    return professionalResponse(sock, chat, '🤖 *¿En qué puedo ayudarte?*\nEscribe un texto o pide una imagen. Ej: *!ia dibuja un gato*', [realSender], { quoted: m });
                }

                await sock.sendMessage(chat, { react: { text: '🧠', key: m.key } });

                let iaResponse = "";

                // 2. Lógica de generación de IMAGEN (TTI)
                const isImageRequest = /dibuja|genera|imagen|imagine|crea.*imagen/i.test(prompt);

                if (isImageRequest && !imageMsg) {
                    const buffer = await generateImage(prompt);
                    await professionalResponse(sock, chat, `✨ *Imagen generada para:* ${getDisplayNumber(realSender, participants)}`, [realSender], {
                        attachment: { image: buffer },
                        quoted: m
                    });
                    return await sock.sendMessage(chat, { react: { text: '🎨', key: m.key } });
                }

                // 3. Procesamiento Multimodal (Visión) vs Texto
                if (imageMsg) {
                    const stream = await downloadContentFromMessage(imageMsg, 'image');
                    let buffer = Buffer.from([]);
                    for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);
                    iaResponse = await generateVisionResponse(prompt, buffer, "image/jpeg");
                } else {
                    iaResponse = await generateTextResponse(prompt);
                }

                // 4. Renderizado y envío
                const text = style.section('Asistente Virtual', iaResponse);
                await professionalResponse(sock, chat, text, [realSender], { quoted: m });
                await sock.sendMessage(chat, { react: { text: '✅', key: m.key } });

            } catch (error) {
                logger.error(`[IA Command Error]: ${error.message || error}`);
                await sock.sendMessage(chat, { react: { text: '❌', key: m.key } });

                let errorMsg = '❌ *Error Interno:* Los servidores de Google AI no están respondiendo.';
                if (error.message?.includes("SAFETY")) errorMsg = '🚫 *Bloqueo de Seguridad:* Mi filtro ético no me permite generar una respuesta para esto.';
                if (error.message?.includes("API_KEY") || error.message?.includes("403") || error.message?.includes("leaked")) {
                    errorMsg = '❌ *Error de Clave:* Tu API Key ha sido desactivada por seguridad (posible filtración). Por favor, genera una nueva en Google AI Studio.';
                }

                professionalResponse(sock, chat, errorMsg, [realSender], { quoted: m });
            }
        });
    }
};
