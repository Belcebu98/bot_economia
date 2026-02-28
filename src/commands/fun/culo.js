const { getCleanNumber, getDisplayNumber, getCachedMetadata, getTarget, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'culo',
    description: 'Calcula el tamaño del culo de alguien',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        let victim = getTarget(m);

        if (!victim || victim === chat) {
            victim = m.key.participant || m.participant || m.sender;
        }

        const percentage = Math.floor(Math.random() * 101);
        let result = '';

        if (percentage < 20) result = '🕳️ ¡No tienes nada! Pareces una tabla de planchar... 🧹';
        else if (percentage < 45) result = '🍑 Un culito discreto, pero apañado. ✨';
        else if (percentage < 75) result = '🍑 ¡Vaya melocotón! Está en su punto. 🔥';
        else if (percentage < 95) result = '🚛 ¡Cuidado que viene el camión! ¡Vaya culazo! 💨';
        else result = '🌋 ¡ES UN VOLCÁN! ¡Eso tiene gravedad propia! 🪐';

        let participants = [];
        if (chat.endsWith('@g.us')) {
            const meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
        }

        const content = `👤 USUARIO: ${getDisplayNumber(victim, participants)}\n📊 NIVEL: ${percentage}%\n📝 VEREDICTO: ${result}`;
        const text = style.createCard('Test de Culo', content);

        await professionalResponse(sock, chat, text, [victim], { quoted: m });
    }
};
