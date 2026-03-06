const { getCleanNumber, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'divorciar',
    aliases: ['divorcio', 'separar'],
    description: 'Simula un divorcio doloroso entre dos personas',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const mentions = (m.mentioned && Array.isArray(m.mentioned) ? m.mentioned : m.message?.extendedTextMessage?.contextInfo?.mentionedJid) || [];
        const { getTarget } = require('../../utils/group');

        let target1, target2;

        if (mentions.length >= 2) {
            target1 = mentions[0];
            target2 = mentions[1];
        } else if (mentions.length === 1) {
            target1 = m.sender || m.key.participant || m.participant;
            target2 = mentions[0];
        } else {
            const target = getTarget(m, args);
            const sender = m.sender || m.key.participant || m.participant;
            if (target && target !== chat && target !== sender) {
                target1 = sender;
                target2 = target;
            } else {
                return professionalResponse(sock, chat, '⚠️ Menciona a la persona de la que te quieres divorciar o a los dos implicados.', [sender], { quoted: m });
            }
        }

        let participants = [];
        if (chat.endsWith('@g.us')) {
            const meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
        }

        const text = `💔 ${getDisplayNumber(target1, participants)} y ${getDisplayNumber(target2, participants)} se han divorciado. El amor ha muerto oficialmente.`;



        await professionalResponse(sock, chat, text, [target1, target2], {
            quoted: m
        });
    }
};
