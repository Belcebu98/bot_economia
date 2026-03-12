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
const FALLBACK_MODEL = "gemini-1.5-flash-8b";
const IMAGE_GEN_MODEL = "imagen-3.0-generate-001";

/**
 * Función principal para conversar con Gemini (Texto)
 */
async function generateTextResponse(prompt) {
    try {
        if (GoogleGenAI) {
            const ai = getAIClient();
            const response = await ai.models.generateContent({
                model: DEFAULT_MODEL,
                contents: prompt
            });
            return response.text;
        }

        if (GoogleGenerativeAI) {
            const apiKey = process.env.GEMINI_KEY || process.env.GEMINI_API_KEY || global.GEMINI_API_KEY;
            if (!apiKey) throw new Error('API_KEY: La clave GEMINI_KEY no está configurada.');
            const genAI = new GoogleGenerativeAI(apiKey);
            const model = genAI.getGenerativeModel({ model: DEFAULT_MODEL });
            const result = await model.generateContent(prompt);
            return result?.response?.text?.() || 'Sin respuesta de la IA.';
        }

        throw new Error('SDK_MISSING: No hay SDK de Gemini instalado (@google/genai o @google/generative-ai).');
    } catch (error) {
        logger.error('[AI Error - Text Full]: ' + JSON.stringify(error, null, 2));
        logger.debug('[AI Error - Text]: ' + error.message);
        // Fallback dinámico si el modelo no está disponible
        const is429 = error.message?.includes('429') || error.message?.toLowerCase().includes('quota') || error.message?.includes('RESOURCE_EXHAUSTED');
        const is404 = error.message?.includes('not found') || error.message?.includes('404') || error.message?.includes('INVALID_ARGUMENT');

        if (GoogleGenAI && (is404 || is429)) {
            const reason = is429 ? 'Límite de cuota alcanzado' : 'Modelo no encontrado';
            logger.warn(`[AI] ${reason} en ${DEFAULT_MODEL}, usando fallback ${FALLBACK_MODEL}`);
            const ai = getAIClient();
            const res = await ai.models.generateContent({ model: FALLBACK_MODEL, contents: prompt });
            return res.text;
        }
        throw error;
    }
}

/**
 * Función principal para analizar imágenes con Gemini (Visión)
 */
async function generateVisionResponse(prompt, buffer, mimeType) {
    try {
        const ai = getAIClient();
        const response = await ai.models.generateContent({
            model: DEFAULT_MODEL,
            contents: [
                prompt || "Describe esta imagen",
                {
                    inlineData: {
                        data: buffer.toString("base64"),
                        mimeType: mimeType || "image/jpeg"
                    }
                }
            ]
        });

        return response.text;
    } catch (error) {
        logger.error('[AI Error - Vision Full]: ' + JSON.stringify(error, null, 2));
        logger.debug('[AI Error - Vision]: ' + error.message);
        const is429 = error.message?.includes('429') || error.message?.toLowerCase().includes('quota') || error.message?.includes('RESOURCE_EXHAUSTED');
        if (GoogleGenAI && is429) {
            logger.warn(`[AI Vision] Cuota excedida en ${DEFAULT_MODEL}, usando fallback ${FALLBACK_MODEL}`);
            const ai = getAIClient();
            const response = await ai.models.generateContent({
                model: FALLBACK_MODEL,
                contents: [
                    prompt || "Describe esta imagen",
                    {
                        inlineData: {
                            data: buffer.toString("base64"),
                            mimeType: mimeType || "image/jpeg"
                        }
                    }
                ]
            });
            return response.text;
        }
        throw error;
    }
}

/**
 * Función nueva para GENERAR imágenes desde texto (TTI)
 * Permite pasar un "estilo" para optimizar prompts (ej. 'sticker')
 */
async function generateImage(prompt, options = {}) {
    const { isSticker = false, quality = 'standard' } = options;

    // Mejorar prompt para mayor calidad/especificidad
    let finalPrompt = prompt;
    if (isSticker) {
        finalPrompt = `${prompt}, high resolution sticker style, vector art, white border, centered, isolated on plain background, professional digital illustration, die-cut style.`;
    } else {
        finalPrompt = `${prompt}, high resolution, detailed, professional digital art, cinematic lighting, 8k.`;
    }

    try {
        const ai = getAIClient();
        const response = await ai.models.generateContent({
            model: IMAGE_GEN_MODEL,
            contents: finalPrompt
        });

        if (!response.candidates?.[0]?.content?.parts) {
            throw new Error("Respuesta de IA vacía o incompleta.");
        }

        // Buscar el fragmento de datos en línea (Imagen)
        for (const part of response.candidates[0].content.parts) {
            if (part.inlineData) {
                return Buffer.from(part.inlineData.data, "base64");
            }
        }

        throw new Error("No se generó ninguna imagen en la respuesta.");
    } catch (error) {
        logger.error('[AI Error - ImageGen Full]: ' + JSON.stringify(error, null, 2));
        logger.debug('[AI Error - ImageGen]: ' + error.message);
        throw error;
    }
}

module.exports = {
    generateTextResponse,
    generateVisionResponse,
    generateImage
};
