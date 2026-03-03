const fs = require('fs');
const path = require('path');
const db = require('../src/utils/db');
const groupUtils = require('../src/utils/group');

// STUBS GLOBALES
db.getUser = () => ({ money: 1000, bank: 5000, xp: 0, level: 1, lastDaily: 0, warns: 0 });
db.updateUser = () => { };
db.resolveJid = (jid) => jid;

groupUtils.professionalResponse = async (sock, chat, text, mentions, options) => {
    let out = '✅ RESPONSE: ' + text.replace(/\n+/g, ' | ');
    if (options?.attachment) out += ' [TIENE ADJUNTO]';
    console.log(out);
};
groupUtils.getCachedMetadata = async () => ({
    participants: [
        { id: 'yo@s.whatsapp.net', admin: 'admin' },
        { id: 'victima@s.whatsapp.net' }
    ]
});
groupUtils.getTarget = (m) => m.victim;
groupUtils.isAdmin = () => true;
groupUtils.isBotAdmin = () => true;
groupUtils.isOwner = () => true;

// Mock Sock
const mockSock = {
    groupParticipantsUpdate: async () => { },
    groupSettingUpdate: async () => { },
    sendMessage: async (chat, content) => {
        let msg = typeof content.text === 'string' ? content.text : '[Media/System Message]';
        console.log('✅ RAW SENDMESSAGE:', msg.replace(/\n+/g, ' | '));
    }
};

const commandsDir = path.join(__dirname, '../src/commands');

async function testFolder(folderName) {
    const dirPath = path.join(commandsDir, folderName);
    if (!fs.existsSync(dirPath)) return;
    const files = fs.readdirSync(dirPath).filter(f => f.endsWith('.js'));
    console.log(`\n================ SIMULANDO CARPETA: ${folderName.toUpperCase()} ================`);

    for (const file of files) {
        let cmds = require(path.join(dirPath, file));
        if (!Array.isArray(cmds)) cmds = [cmds];

        for (const cmd of cmds) {
            if (!cmd || !cmd.name) continue;
            console.log(`\n--- Probando .${cmd.name} ---`);

            const mockM = {
                key: { remoteJid: '123456-7890@g.us', participant: 'yo@s.whatsapp.net' },
                sender: 'yo@s.whatsapp.net',
                participant: 'yo@s.whatsapp.net',
                victim: 'victima@s.whatsapp.net',
                body: `.${cmd.name} algo`,
                message: { extendedTextMessage: { contextInfo: { mentionedJid: ['victima@s.whatsapp.net'] } } }
            };

            try {
                process.stdout.write('   ');
                await cmd.execute(mockSock, mockM, ['algo']);
            } catch (e) {
                console.log('❌ Error (Faltan variables reales/conexión para este):', e.message.split('\n')[0]);
            }
        }
    }
}

(async () => {
    await testFolder('admin');
    await testFolder('economy');
    await testFolder('fun');
    await testFolder('security');
    await testFolder('tools');
    console.log('\n--- SIMULACIÓN FINALIZADA ---');
    process.exit(0);
})();
