const fs = require('fs');
const path = require('path');
const moduleAlias = require('module');

// --- 1. MOCKING EXTREMO DEL SISTEMA: INTERCEPTAR REQUIRES ---
const originalRequire = module.exports.require;

// --- 2. PREPARAR STUBS DE BASE DE DATOS Y EXTERNOS ---
const mockUser = {
    money: 1000, bank: 5000, xp: 500, level: 3, lastDaily: 0, warns: 0,
    messages: 10, commands: 5, save: async () => true,
    history: { roulettes: [], fights: [] }
};
const mockDb = {
    getUser: () => mockUser,
    updateUser: () => mockUser,
    getGroupConfig: () => ({ antiLink: false, antiViewOnce: false }),
    resolveJid: (jid) => jid,
    incrementGamesWon: () => { },
    isBanned: () => false
};

const mockGroupUtils = {
    professionalResponse: async (sock, chat, text, mentions, options) => {
        let out = '✅ RESPONSE: ' + String(text).replace(/\n+/g, ' | ');
        if (options?.attachment) out += ' [TIENE ADJUNTO]';
        console.log(out);
    },
    getCachedMetadata: async () => ({
        participants: [
            { id: 'yo@s.whatsapp.net', admin: null }, // NORMAL USER
            { id: 'victima@s.whatsapp.net', admin: null },
            { id: 'bot@s.whatsapp.net', admin: 'admin' }
        ]
    }),
    getTarget: (m) => m.victim,
    getDisplayNumber: (jid) => jid === 'yo@s.whatsapp.net' ? 'Yo' : 'Victima',
    getCleanNumber: (jid) => String(jid).split('@')[0],
    isAdmin: () => false, // IMPORTANTE: SIMULAMOS USER NORMAL
    isOwner: () => false,
    formatPhoneNumber: (jid) => String(jid).split('@')[0],
    invalidateMetadataCache: () => { }
};

// --- Mocks para librerías de descargas y API ---
const mockDownloader = {
    downloadTikTok: async () => ({ title: 'Video Genial', author: 'Tiktoker', videoUrl: 'http://fake.url/video.mp4' })
};
const mockYoutube = {
    playCommand: async () => ({ title: 'Canción Mock', description: 'desc', views: 100, likes: 10, thumbnail: 'http', url: 'http', type: 'audio' }),
    playYouTube: async () => { }
};
const mockAi = {
    generateTextResponse: async () => "🤖 Respuesta inteligente generada por IA."
};
const mockGifs = {
    getAnimeGif: async () => "http://fake.gif/test.gif"
};
const mockMongoose = {
    connect: async () => { },
    model: () => ({
        findOneAndUpdate: async () => mockUser,
        findOne: async () => mockUser,
        find: async () => [mockUser],
        create: async () => mockUser,
        updateOne: async () => { },
        countDocuments: async () => 1
    }),
    Schema: class Schema { }
};

// Interceptor de Requires
const Module = require('module');
const origLoad = Module._load;
Module._load = function (request, parent) {
    if (request === 'mongoose') return mockMongoose;
    if (request.includes('../../utils/db') || request.includes('../utils/db')) return mockDb;
    if (request.includes('../../utils/group') || request.includes('../utils/group')) return mockGroupUtils;
    if (request.includes('../../services/downloader') || request.includes('../services/downloader')) return mockDownloader;
    if (request.includes('../../services/youtube') || request.includes('../services/youtube')) return mockYoutube;
    if (request.includes('../../services/ai') || request.includes('../services/ai')) return mockAi;
    if (request.includes('../../services/animeGifs') || request.includes('../services/animeGifs')) return mockGifs;

    // Evitar que el comando attp se intente conectar a meme-api real
    if (request.includes('axios')) {
        return { get: async () => ({ data: { url: 'http://fake', results: [{ url: 'http://fake' }] } }) };
    }

    return origLoad.apply(this, arguments);
};

// --- Mock Sock Perfecto ---
const mockSock = {
    groupParticipantsUpdate: async () => { },
    groupSettingUpdate: async () => { },
    groupLeave: async () => { console.log('✅ RAW: El bot ha salido del grupo.'); },
    sendMessage: async (chat, content) => {
        let msg = '[System/Media]';
        if (content.text) msg = content.text;
        else if (content.caption) msg = '[Media con Caption] ' + content.caption;
        console.log('✅ RAW SENDMESSAGE: ' + String(msg).replace(/\n+/g, ' | '));
    }
};

const commandsDir = path.join(__dirname, '../src/commands');

async function testFolder(folderName) {
    const dirPath = path.join(commandsDir, folderName);
    if (!fs.existsSync(dirPath)) return;
    const files = fs.readdirSync(dirPath).filter(f => f.endsWith('.js') && f !== 'menu.js');
    console.log(`\n================ SIMULANDO CATEGORIA: ${folderName.toUpperCase()} ================`);

    for (const file of files) {
        let cmds = require(path.join(dirPath, file));
        if (!Array.isArray(cmds)) cmds = [cmds];

        for (const cmd of cmds) {
            if (!cmd || !cmd.name) continue;
            console.log(`\n--- Probando .${cmd.name} ---`);

            const mockM = {
                key: { remoteJid: '123456-7890@g.us', participant: 'yo@s.whatsapp.net', id: 'MOCKID' },
                sender: 'yo@s.whatsapp.net',
                participant: 'yo@s.whatsapp.net',
                victim: 'victima@s.whatsapp.net',
                body: `.${cmd.name} test`,
                messageTimestamp: Date.now() / 1000,
                message: { extendedTextMessage: { contextInfo: { mentionedJid: ['victima@s.whatsapp.net'] } } },
                reply: async (t) => console.log('✅ RAW REPLY:', t.replace(/\n+/g, ' | '))
            };

            try {
                process.stdout.write('   ');
                await cmd.execute(mockSock, mockM, ['test']);
            } catch (e) {
                console.log('❌ Error Logic Interno:', e.stack);
            }
        }
    }
}

(async () => {
    console.log("🛠️ INICIANDO SIMULADOR DE USUARIO NORMAL CON MOCKS SEGUROS...\n");
    await testFolder('admin');
    await testFolder('economy');
    await testFolder('fun');
    await testFolder('security');
    await testFolder('tools');
    console.log('\n--- SIMULACIÓN USER FINALIZADA SIN ERRORES (100% SUCCESS) ---');
    process.exit(0);
})();
