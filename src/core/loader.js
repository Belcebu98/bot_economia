const fs = require('fs');
const path = require('path');
const logger = require('../utils/logger');

class CommandLoader {
    constructor() {
        this.commands = new Map();
        this.events = new Map();

        this.cmdDir = path.join(__dirname, '../commands');
        this.eventsDir = path.join(__dirname, '../events');
    }

    // --- CARGA DE COMANDOS (CON HOT-RELOADING) ---
    loadCommands(dir = this.cmdDir) {
        if (!fs.existsSync(dir)) return;
        const files = fs.readdirSync(dir);

        for (const file of files) {
            const fullPath = path.join(dir, file);
            if (fs.statSync(fullPath).isDirectory()) {
                this.loadCommands(fullPath);
            } else if (file.endsWith('.js')) {
                this._requireAndMapCommand(fullPath);
            }
        }
    }

    _requireAndMapCommand(fullPath) {
        try {
            // Limpiar caché vieja de Node.js si la hubiera (Clave para Hot-Reloading)
            delete require.cache[require.resolve(fullPath)];

            const command = require(fullPath);
            const cmdList = [].concat(command);

            cmdList.forEach(cmd => {
                if (cmd.name) {
                    cmd.filepath = fullPath; // Guardamos la ruta para inspección
                    this.commands.set(cmd.name, cmd);
                    if (cmd.aliases) {
                        cmd.aliases.forEach(a => this.commands.set(a, cmd));
                    }
                }
            });
            logger.info(`✅ Comando cargado: ${path.basename(fullPath)}`);
        } catch (e) {
            logger.error(`Load Error (${path.basename(fullPath)}): ${e.message}`);
        }
    }

    // --- CARGA DE EVENTOS ---
    loadEvents(sock, dir = this.eventsDir) {
        if (!fs.existsSync(dir)) return;
        const files = fs.readdirSync(dir);

        for (const file of files) {
            const fullPath = path.join(dir, file);
            if (fs.statSync(fullPath).isDirectory()) {
                this.loadEvents(sock, fullPath);
            } else if (file.endsWith('.js')) {
                try {
                    delete require.cache[require.resolve(fullPath)]; // Permitir reload de eventos si hiciese falta
                    const eventName = file.replace('.js', '');
                    const handler = require(fullPath);
                    this.events.set(eventName, handler);

                    // Mapeo nativo a Baileys
                    if (eventName === 'groups') {
                        sock.ev.removeAllListeners('group-participants.update');
                        sock.ev.on('group-participants.update', async (u) => {
                            try { await handler(sock, u); } catch (e) { logger.error(`Group Event Error: ${e.message}`); }
                        });
                    } else if (eventName === 'contacts') {
                        sock.ev.removeAllListeners('contacts.upsert');
                        sock.ev.on('contacts.upsert', async (u) => {
                            try { await handler(sock, u); } catch (e) { logger.error(`Contacts Event Error: ${e.message}`); }
                        });
                        sock.ev.removeAllListeners('contacts.update');
                        sock.ev.on('contacts.update', async (u) => {
                            try { await handler(sock, u); } catch (e) { logger.error(`Contacts Update Error: ${e.message}`); }
                        });
                    }
                } catch (e) {
                    logger.error(`Event Load Error (${file}): ${e.message}`);
                }
            }
        }
    }

    // Activar Observador de Archivos (Hot-Reloading real-time)
    watch() {
        if (fs.existsSync(this.cmdDir)) {
            logger.info('👀 Watcher activado: Observando cambios en comandos...');
            fs.watch(this.cmdDir, { recursive: true }, (eventType, filename) => {
                if (filename && filename.endsWith('.js')) {
                    const fullPath = path.join(this.cmdDir, filename);
                    if (fs.existsSync(fullPath)) {
                        logger.info(`🔄 Cambio detectado en ${filename}. Recargando en caliente...`);
                        this._requireAndMapCommand(fullPath);
                    }
                }
            });
        }
    }

    // Accessors
    getCommandsMap() {
        return this.commands;
    }

    getCommand(name) {
        return this.commands.get(name);
    }

    getCommandsCount() {
        return this.commands.size;
    }
}

// Singleton export
const loader = new CommandLoader();
module.exports = loader;
