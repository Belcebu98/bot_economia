const { GoogleGenAI } = require("@google/genai");
const fs = require('fs');

/**
 * Inicializar el nuevo SDK de Google GenAI (v1)
 * Configurado para usar v1alpha para acceso a modelos preview
 */
const getAIClient = () => {
    const apiKey = process.env.GEMINI_KEY || process.env.GEMINI_API_KEY || global.GEMINI_API_KEY;
    if (!apiKey) {
        throw new Error('API_KEY: La clave GEMINI_KEY no está configurada.');
    }
    return new GoogleGenAI({
        apiKey,
        httpOptions: { apiVersion: "v1alpha" }
    });
};

const DEFAULT_MODEL = "gemini-2.5-flash";
const IMAGE_GEN_MODEL = "gemini-3.1-flash-image-preview";

/**
 * Función principal para conversar con Gemini (Texto)
 */
async function generateTextResponse(prompt) {
    try {
        const ai = getAIClient();
        const response = await ai.models.generateContent({
            model: DEFAULT_MODEL,
            contents: prompt
        });
        return response.text;
    } catch (error) {
        console.error('[AI Error - Text]:', error);
        // Fallback dinámico si el modelo no está disponible
        if (error.message?.includes('not found') || error.message?.includes('404')) {
            const ai = getAIClient();
            const res = await ai.models.generateContent({ model: "gemini-1.5-flash", contents: prompt });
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
        console.error('[AI Error - Vision]:', error);
        throw error;
    }
}

/**
 * Función nueva para GENERAR imágenes desde texto (TTI)
 * Basado en la captura de pantalla del usuario.
 */
async function generateImage(prompt) {
    try {
        const ai = getAIClient();
        const response = await ai.models.generateContent({
            model: IMAGE_GEN_MODEL,
            contents: prompt
        });

        // Buscar el fragmento de datos en línea (Imagen)
        for (const part of response.candidates[0].content.parts) {
            if (part.inlineData) {
                return Buffer.from(part.inlineData.data, "base64");
            }
        }

        throw new Error("No se generó ninguna imagen en la respuesta.");
    } catch (error) {
        console.error('[AI Error - ImageGen]:', error);
        throw error;
    }
}

module.exports = {
    generateTextResponse,
    generateVisionResponse,
    generateImage
};
