const { GoogleGenerativeAI } = require("@google/generative-ai");
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const config = require("../../config/index");
const { professionalResponse } = require("../../utils/group");
const style = require("../../utils/style");
const { iaQueue } = require("../../utils/queue");

const genAI = new GoogleGenerativeAI(config.apiKeys.gemini);

module.exports = {
    name: 'ia',
    aliases: ['gemini', 'chat', 'pregunta'],
    description: 'Pregunta a la IA de Google (Texto o Imagen)',
    async execute(sock, m, args) {
        return iaQueue.push(async () => {
            if (!args[0] && !m.message.imageMessage && !m.message.extendedTextMessage?.contextInfo?.quotedMessage?.imageMessage) {
                return professionalResponse(sock, m.key.remoteJid, '🤖 Pregúntame: *!ia Cuéntame un chiste* (O manda foto con texto)', [m.sender || m.key.participant || m.participant], {quoted: m});
            }

            await sock.sendMessage(m.key.remoteJid, { react: { text: '🧠', key: m.key } });

            try {
                let imageMsg = m.message.imageMessage;
                if (!imageMsg && m.message.extendedTextMessage?.contextInfo?.quotedMessage?.imageMessage) {
                    imageMsg = m.message.extendedTextMessage.contextInfo.quotedMessage.imageMessage;
                }

                const model = genAI.getGenerativeModel({ model: imageMsg ? "gemini-pro-vision" : "gemini-pro" });
                const prompt = args.join(' ') || (imageMsg ? "Describe esta imagen." : "Hola.");

                let result;
                if (imageMsg) {
                    const stream = await downloadContentFromMessage(imageMsg, 'image');
                    let buffer = Buffer.from([]);
                    for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);

                    const imagePart = {
                        inlineData: {
                            data: buffer.toString("base64"),
                            mimeType: "image/jpeg",
                        },
                    };

                    result = await model.generateContent([prompt, imagePart]);
                } else {
                    result = await model.generateContent(prompt);
                }

                const response = await result.response;
                const iaResponse = response.text();

                const text = style.section('Respuesta Gemini', iaResponse);

                await professionalResponse(sock, m.key.remoteJid, text, [m.sender || m.key.participant || m.participant], {quoted: m});
                await sock.sendMessage(m.key.remoteJid, { react: { text: '✅', key: m.key } });

            } catch (e) {
                console.error("Gemini Error:", e);
                await sock.sendMessage(m.key.remoteJid, { react: { text: '❌', key: m.key } });

                if (e.message.includes("SAFETY")) {
                    return professionalResponse(sock, m.key.remoteJid, '🚫 Respuesta bloqueada por seguridad (NSFW/Odio).', [m.sender || m.key.participant || m.participant], {quoted: m});
                }
                professionalResponse(sock, m.key.remoteJid, '❌ Error al conectar con Google AI.', [m.sender || m.key.participant || m.participant], {quoted: m});
            }
        }
        );
    }
};
