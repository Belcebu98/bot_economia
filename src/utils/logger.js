const pino = require('pino');
const path = require('path');

const transport = pino.transport({
    targets: [
        {
            target: 'pino-pretty',
            options: {
                colorize: true,
                ignore: 'pid,hostname',
                translateTime: 'SYS:HH:MM:ss',
                messageFormat: '{msg}',
                singleLine: true,
                customColors: 'err:red,info:cyan,warn:yellow,debug:magenta,fatal:bgRed'
            },
            level: 'info'
        },
        {
            target: 'pino/file',
            options: { destination: path.join(process.cwd(), 'logs', 'error.log'), mkdir: true },
            level: 'error'
        },
        {
            target: 'pino/file',
            options: { destination: path.join(process.cwd(), 'logs', 'combined.log'), mkdir: true },
            level: 'info'
        }
    ]
});

const logger = pino(transport);

module.exports = logger;
