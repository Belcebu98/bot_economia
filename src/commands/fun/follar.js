const { getCleanNumber, getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'follar',
    aliases: ['violar', 'sexo'],
    description: 'Acción de follar imaginaria',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.key.participant || m.participant;
        const victim = getTarget(m);

        if (victim === (m.key.participant || m.participant)) {
            return professionalResponse(sock, chat, '⚠️ Menciona o cita a alguien.', [m.sender || m.key.participant || m.participant], {quoted: m});
        }

        let participants = [];
        if (chat.endsWith('@g.us')) {
            const meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
        }

        const actions = [
            `🥵 ${getDisplayNumber(sender, participants)} se ha follado brutalmente a ${getDisplayNumber(victim, participants)} 💦`,
            `🍆 ${getDisplayNumber(sender, participants)} ha dejado a ${getDisplayNumber(victim, participants)} sin poder caminar...`,
            `💦 ${getDisplayNumber(sender, participants)} le ha dado una noche inolvidable a ${getDisplayNumber(victim, participants)}.`,
            `🛌 ${getDisplayNumber(sender, participants)} y ${getDisplayNumber(victim, participants)} han roto la cama de tanto darle.`,
            `🔞 ${getDisplayNumber(sender, participants)} ha tomado a ${getDisplayNumber(victim, participants)} por la fuerza... del amor (o no).`
        ];

        const actionText = actions[Math.floor(Math.random() * actions.length)];
        const text = style.createCard('Acción: Sexo', actionText);

        await professionalResponse(sock, chat, text, [sender, victim], { quoted: m });
    }
};
