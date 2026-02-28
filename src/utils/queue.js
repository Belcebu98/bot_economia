const logger = require('./logger');

class TaskQueue {
    constructor(concurrency = 1) {
        this.concurrency = concurrency;
        this.running = 0;
        this.queue = [];
    }

    /**
     * Añade una tarea a la cola
     * @param {Function} task - Función asíncrona a ejecutar
     */
    push(task) {
        return new Promise((resolve, reject) => {
            this.queue.push(async () => {
                try {
                    const result = await task();
                    resolve(result);
                } catch (err) {
                    reject(err);
                }
            });
            this.next();
        });
    }

    async next() {
        if (this.running >= this.concurrency || this.queue.length === 0) return;

        this.running++;
        const task = this.queue.shift();

        try {
            await task();
        } catch (err) {
            logger.error(`Queue Task Error: ${err.message}`);
        } finally {
            this.running--;
            this.next();
        }
    }
}

// Colas globales especializadas
const mediaQueue = new TaskQueue(2); // Máximo 2 procesos FFmpeg/Media simultáneos
const iaQueue = new TaskQueue(3);    // Máximo 3 peticiones Gemini simultáneas

module.exports = { TaskQueue, mediaQueue, iaQueue };
