const logger = require('./logger');

/**
 * Sistema de Cola de Mensajes (Message Queue)
 * Evita el spam masivo y reduce el riesgo de baneo por ráfagas de mensajes.
 */
class MessageQueue {
    constructor() {
        this.queue = [];
        this.isProcessing = false;
        this.minDelay = 5;   // Delay mínimo imperceptible
        this.maxDelay = 15;  // Delay máximo casi instantáneo
        this.maxSize = 500;   // Límite aumentado para ráfagas rápidas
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
                const config = require('../config');
                const isInstant = options.instant === true || process.env.FAST_RESPONSE === 'true' || config.performance?.fastResponse === true;

                // 1. Simulación Humana (Solo si no es instantáneo)
                if (!isInstant) {
                    if (options.quoted?.key) {
                        sock.readMessages([options.quoted.key]).catch(() => { });
                    }
                    sock.sendPresenceUpdate('composing', chat).catch(() => { });
                    // 2. Delay aleatorio mínimo (solo para evitar colisión de sockets puros)
                    const delayMs = Math.floor(Math.random() * (this.maxDelay - this.minDelay + 1)) + this.minDelay;
                    await new Promise(res => setTimeout(res, delayMs));
                }

                // 3. Enviar mensaje 
                const result = await sock.sendMessage(chat, content, options);
                if (!isInstant) sock.sendPresenceUpdate('paused', chat).catch(() => { });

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
