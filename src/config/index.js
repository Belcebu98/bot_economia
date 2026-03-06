const path = require('path');
require('dotenv').config({ path: path.join(process.cwd(), '.env') });

module.exports = {
    botName: 'JaimeV2',
    owners: process.env.OWNER_NUMBER ? process.env.OWNER_NUMBER.split(',').map(n => n.trim()) : [],
    prefix: process.env.COMMAND_PREFIXES ? process.env.COMMAND_PREFIXES.split(',').map(p => p.trim()).filter(p => p) : ['!'],
    botNumber: process.env.BOT_NUMBER || '',
    connection: {
        mobile: false,
        browser: ["Ubuntu", "Chrome", "20.0.0.4"],
        authDir: './auth_info',
        printQRInTerminal: true,
    },
    security: {
        antiLink: true,
        antiGroup: true,
    },
    paths: {
        commands: './src/commands',
        events: './src/events'
    },
    apiKeys: {
        gemini: process.env.GEMINI_KEY,
        banana: process.env.BANANA_KEY
    },
    mongodb: {
        uri: process.env.MONGO_URI || ''
    },
    performance: {
        fastResponse: true // Respuestas instantáneas sin delays
    }
};
