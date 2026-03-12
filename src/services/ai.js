const fs = require('fs');
const logger = require('../utils/logger');

let GoogleGenAI = null;
try {
    ({ GoogleGenAI } = require('@google/genai'));
} catch {
    GoogleGenAI = null;
}

let GoogleGenerativeAI = null;
try {
    ({ GoogleGenerativeAI } = require('@google/generative-ai'));
} catch {
    GoogleGenerativeAI = null;
}

/**
 * Inicializar el nuevo SDK de Google GenAI (v1)
 * Configurado para usar v1alpha para acceso a modelos preview
 */
const getAIClient = () => {
    const apiKey = process.env.GEMINI_KEY || process.env.GEMINI_API_KEY || global.GEMINI_API_KEY;
    if (!apiKey) {
        throw new Error('API_KEY: La clave GEMINI_KEY no está configurada.');
    }

    if (!GoogleGenAI) {
        throw new Error('SDK_MISSING: Falta instalar @google/genai (npm install @google/genai).');
    }

    return new GoogleGenAI({
        apiKey,
        httpOptions: { apiVersion: "v1beta" }
    });
};

const DEFAULT_MODEL = "gemini-1.5-flash";
const FALLBACK_MODEL = "gemini-1.5-pro";
const IMAGE_GEN_MODEL = "imagen-3.0-generate-001";

/**
 * Función principal para conversar con Gemini (Texto)
 */
async function generateTextResponse(prompt) {
    try {
        const apiKey = process.env.GEMINI_KEY || process.env.GEMINI_API_KEY || global.GEMINI_API_KEY;
        if (!apiKey) throw new Error('API_KEY: La clave GEMINI_KEY no está configurada.');
        
        const genAI = new GoogleGenerativeAI(apiKey);
        const model = genAI.getGenerativeModel({ model: DEFAULT_MODEL });
        const result = await model.generateContent(prompt);
        return result?.response?.text?.() || 'Sin respuesta de la IA.';
    } catch (error) {
        logger.error('[AI Error - Text]: ' + error.message);
        throw error;
    }
}

/**
 * Función principal para analizar imágenes con Gemini (Visión)
 */
async function generateVisionResponse(prompt, buffer, mimeType) {
    try {
        const apiKey = process.env.GEMINI_KEY || process.env.GEMINI_API_KEY || global.GEMINI_API_KEY;
        if (!apiKey) throw new Error('API_KEY: La clave GEMINI_KEY no está configurada.');

        const genAI = new GoogleGenerativeAI(apiKey);
        const model = genAI.getGenerativeModel({ model: DEFAULT_MODEL });
        const result = await model.generateContent([
            prompt || "Describe esta imagen",
            {
                inlineData: {
                    data: buffer.toString("base64"),
                    mimeType: mimeType || "image/jpeg"
                }
            }
        ]);
        return result?.response?.text?.() || 'Sin respuesta de la IA.';
    } catch (error) {
        logger.error('[AI Error - Vision]: ' + error.message);
        throw error;
    }
}

/**
 * Función para GENERAR imágenes desde texto (TTI)
 * Nota: La generación de imágenes suele requerir el SDK v1beta 
 * pero vamos a intentar la llamada estable primero.
 */
async function generateImage(prompt, options = {}) {
    const { isSticker = false } = options;
    let finalPrompt = prompt;
    if (isSticker) {
        finalPrompt = `${prompt}, high resolution sticker style, vector art, white border, centered, isolated on plain background, professional digital illustration, die-cut style.`;
    }

    try {
        // Para Imagen 3.0 solemos necesitar el SDK v1beta (@google/genai)
        // Pero el error 404 indica que la ruta v1beta/models/... no está bien configurada en tu región/cuenta
        const ai = getAIClient();
        const response = await ai.models.generateContent({
            model: IMAGE_GEN_MODEL,
            contents: finalPrompt
        });

        if (response?.candidates?.[0]?.content?.parts) {
            for (const part of response.candidates[0].content.parts) {
                if (part.inlineData) return Buffer.from(part.inlineData.data, "base64");
            }
        }
        throw new Error("No se pudo generar la imagen.");
    } catch (error) {
        logger.error('[AI Error - ImageGen]: ' + error.message);
        throw error;
    }
}

module.exports = {
    generateTextResponse,
    generateVisionResponse,
    generateImage
};
