const logger = require('./logger');

/**
 * Sistema de Cola de Mensajes (Message Queue)
 * Evita el spam masivo y reduce el riesgo de baneo por ráfagas de mensajes.
 */
class MessageQueue {
    constructor() {
        this.queue = [];
        this.isProcessing = false;
        this.minDelay = 300; // Delay mínimo entre mensajes (ms)
        this.maxDelay = 1200; // Delay máximo entre mensajes (ms)
        this.maxSize = 200;   // Límite máximo de mensajes en cola (evitar memory leak)
    }

    /**
     * Añade un mensaje a la cola para ser enviado.
     */
    async enqueue(sock, chat, content, options) {
        if (this.queue.length >= this.maxSize) {
            logger.warn(`[QUEUE] Cola llena (${this.maxSize}). Descartando mensaje a ${chat}.`);
            return Promise.reject(new Error('Cola de mensajes llena'));
        }
        return new Promise((resolve, reject) => {
            this.queue.push({ sock, chat, content, options, resolve, reject });
            this._process();
        });
    }

    async _process() {
        if (this.isProcessing || this.queue.length === 0) return;
        this.isProcessing = true;

        while (this.queue.length > 0) {
            const { sock, chat, content, options, resolve, reject } = this.queue.shift();

            try {
                // 1. Simulación Humana (Leer y Escribir rápido)
                try {
                    await sock.readMessages([options.quoted?.key || {}]); // Tick Azul instantáneo al mensaje origen
                    await sock.sendPresenceUpdate('composing', chat); // Aparece "Escribiendo..."
                } catch (e) { }

                // 2. Delay aleatorio ultrarrápido (entre 0.3 y 1 segundo max)
                const delay = Math.floor(Math.random() * (this.maxDelay - this.minDelay + 1)) + this.minDelay;
                await new Promise(res => setTimeout(res, delay));

                // 3. Enviar mensaje y parar de escribir
                const result = await sock.sendMessage(chat, content, options);
                try { await sock.sendPresenceUpdate('paused', chat); } catch (e) { }

                resolve(result);
            } catch (err) {
                logger.error(`[QUEUE ERROR]: Falló envío a ${chat}: ${err.message}`);
                reject(err);
            }
        }

        this.isProcessing = false;
    }
}

/**
 * Sistema de Cola de Tareas Genéricas (Task Queue)
 * Gestiona ejecuciones asíncronas concurrentes (Media, IA, etc.)
 */
class TaskQueue {
    constructor(concurrency = 1) {
        this.concurrency = concurrency;
        this.running = 0;
        this.queue = [];
    }

    async push(task) {
        return new Promise((resolve, reject) => {
            this.queue.push(async () => {
                try {
                    const res = await task();
                    resolve(res);
                } catch (e) {
                    reject(e);
                }
            });
            this._next();
        });
    }

    async _next() {
        if (this.running >= this.concurrency || this.queue.length === 0) return;

        this.running++;
        const task = this.queue.shift();

        try {
            await task();
        } finally {
            this.running--;
            this._next();
        }
    }
}

const messageQueue = new MessageQueue();
const mediaQueue = new TaskQueue(2); // Máximo 2 stickers/videos a la vez (FFMPEG es pesado)
const iaQueue = new TaskQueue(5);    // Máximo 5 consultas de IA simultáneas

module.exports = messageQueue;
module.exports.mediaQueue = mediaQueue;
module.exports.iaQueue = iaQueue;
module.exports.MessageQueue = MessageQueue;
module.exports.TaskQueue = TaskQueue;
