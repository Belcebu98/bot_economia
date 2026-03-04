const { getCleanNumber, getCachedMetadata, professionalResponse, getDisplayNumber, isAdmin } = require('../../utils/group');
const { resolveJid } = require('../../utils/db');
const style = require('../../utils/style');

/**
 * Extrae el número real (@s.whatsapp.net) de un participante, resolviendo LIDs si es necesario.
 */
function getParticipantPN(p) {
    // 1. Si p.id ya es un PN normal — perfecto
    if (p.id && p.id.endsWith('@s.whatsapp.net')) return p.id;

    // 2. Baileys a veces incluye phoneNumber directo en el objeto participant
    if (p.phoneNumber) {
        const clean = p.phoneNumber.replace(/[^0-9]/g, '');
        if (clean.length >= 7) return `${clean}@s.whatsapp.net`;
    }

    // 3. Intentar resolver el LID desde el mapa global (alimentado por .gay @user, metadata, etc.)
    if (p.id && p.id.endsWith('@lid')) {
        const resolved = resolveJid(p.id);
        if (resolved && resolved.endsWith('@s.whatsapp.net')) return resolved;
    }

    // 4. Fallback: extraer dígitos del id (puede ser LID largo, mejor que nada para la vista)
    const digits = (p.id || '').split('@')[0].replace(/[^0-9]/g, '');
    if (digits.length >= 7 && digits.length <= 15) return `${digits}@s.whatsapp.net`;

    return null;
}

module.exports = {
    name: 'top',
    description: 'Genera un top 10 de personas al azar para lo que desees',
    adminOnly: true,
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        if (!chat.endsWith('@g.us')) return;

        const topic = args.join(' ');
        if (!topic) return professionalResponse(sock, chat, '⚠️ Escribe el tema del top.\nEj: *.top borrachos*', [m.sender], { quoted: m });

        const groupMetadata = await getCachedMetadata(sock, chat);
        const participants = groupMetadata?.participants || [];

        const senderVal = (m.sender || m.key.participant || m.participant || chat).replace(/[^0-9]/g, '') + '@s.whatsapp.net';
        if (!isAdmin(participants, senderVal)) {
            return professionalResponse(sock, chat, '❌ Solo los administradores pueden usar este comando.', [m.sender], { quoted: m });
        }

        if (participants.length === 0) return professionalResponse(sock, chat, '❌ No pude obtener la lista del grupo.', [m.sender], { quoted: m });

        // Mezclar y coger hasta 10
        const shuffled = [...participants].sort(() => 0.5 - Math.random());
        const top10 = shuffled.slice(0, 10);

        const medals = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];
        const mentions = [];
        let list = '';

        top10.forEach((p, i) => {
            const pn = getParticipantPN(p);
            const dn = getDisplayNumber(p, participants);
            if (pn) mentions.push(pn);
            list += `${medals[i]} ${dn}\n`;
        });

        const text = style.section(`TOP 10: ${topic.toUpperCase()}`, list.trim());
        await professionalResponse(sock, chat, text, mentions, { quoted: m });
    }
};
