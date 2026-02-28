const { getCleanNumber, isAdmin, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'top',
    description: 'Genera un top de personas al azar para lo que desees',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        if (!chat.endsWith('@g.us')) return;

        const groupMetadata = await getCachedMetadata(sock, chat);
        const participants = groupMetadata?.participants || [];
        const sender = m.key.participant || m.participant;

        if (!isAdmin(participants, sender)) {
            return professionalResponse(sock, chat, '❌ Solo los administradores pueden usar el comando *!top*.', [m.sender || m.key.participant || m.participant], {quoted: m});
        }

        const topic = args.join(' ');
        if (!topic) return professionalResponse(sock, chat, '⚠️ Escribe el tema del top.\nEj: *!top borrachos*', [m.sender || m.key.participant || m.participant], {quoted: m});

        const shuffled = participants.sort(() => 0.5 - Math.random());
        const top10 = shuffled.slice(0, 10);

        let list = "";
        const medals = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];

        top10.forEach((p, i) => {
            list += `${medals[i]} ${getDisplayNumber(p.id, participants)}\n`;
        });

        const text = style.section(`TOP 10: ${topic.toUpperCase()}`, list);

        const mentions = top10.map(p => p.id);
        await professionalResponse(sock, chat, text, mentions, { quoted: m });
    }
};
