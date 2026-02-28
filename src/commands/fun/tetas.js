const { getCleanNumber, getDisplayNumber, getCachedMetadata, getTarget, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'tetas',
    description: 'Calcula el tamaño de las tetas de alguien',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        let victim = getTarget(m);

        if (!victim || victim === chat) {
            victim = m.key.participant || m.participant || m.sender;
        }

        const percentage = Math.floor(Math.random() * 101);
        let size = '';

        if (percentage < 20) size = '🥚 Huevos fritos (A)';
        else if (percentage < 50) size = '🍊 Manzanitas (B)';
        else if (percentage < 85) size = '🥥 Cocos (C)';
        else size = '🍉 Sandías gigantes (D/E)';

        let participants = [];
        if (chat.endsWith('@g.us')) {
            const meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
        }

        const content = `👤 USUARIO: ${getDisplayNumber(victim, participants)}\n📊 NIVEL: ${percentage}%\n📏 RESULTADO: ${size}`;
        const text = style.createCard('Test de Pecho', content);

        await professionalResponse(sock, chat, text, [victim], { quoted: m });
    }
};
