const { GoogleGenerativeAI } = require("@google/generative-ai");
const fs = require('fs');
const path = require('path');

// Inicializar el SDK con la API Key del bot
const getGenAI = () => {
    const apiKey = process.env.GEMINI_KEY || process.env.GEMINI_API_KEY || global.GEMINI_API_KEY || global.GEMINI_KEY;
    if (!apiKey) {
        throw new Error('API_KEY: La clave GEMINI_KEY no está configurada.');
    }
    return new GoogleGenerativeAI(apiKey);
};

/**
 * Convierte un Buffer a la estructura requerida por Gemini Vision
 */
function bufferToGenerativePart(buffer, mimeType) {
    return {
        inlineData: {
            data: buffer.toString("base64"),
            mimeType,
        },
    };
}

/**
 * Función principal para conversar con Gemini (Texto)
 */
async function generateTextResponse(prompt) {
    try {
        const genAI = getGenAI();
        const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

        const result = await model.generateContent(prompt);
        return result.response.text();
    } catch (error) {
        console.error('[AI Error - Text]:', error);
        throw error;
    }
}

/**
 * Función principal para analizar imágenes con Gemini (Visión)
 */
async function generateVisionResponse(prompt, buffer, mimeType) {
    try {
        const genAI = getGenAI();
        // Usar gemini-1.5-flash, soporta imágenes excelentemente
        const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

        const imagePart = bufferToGenerativePart(buffer, mimeType);
        const result = await model.generateContent([prompt, imagePart]);

        return result.response.text();
    } catch (error) {
        console.error('[AI Error - Vision]:', error);
        throw error;
    }
}

module.exports = {
    generateTextResponse,
    generateVisionResponse
};
