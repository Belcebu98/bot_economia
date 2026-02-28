const pino = require('pino');

const logger = pino({
    level: 'info',
    transport: {
        target: 'pino-pretty',
        options: {
            colorize: true,
            ignore: 'pid,hostname',
            translateTime: 'SYS:HH:MM:ss', // Tiempo más limpio y conciso sin fecha larga
            messageFormat: '{msg}',
            singleLine: true,
            customColors: 'err:red,info:cyan,warn:yellow,debug:magenta,fatal:bgRed' // Colores más 'pro'
        }
    }
});

module.exports = logger;
