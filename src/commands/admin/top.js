const { getCleanNumber, getCachedMetadata, professionalResponse, getDisplayNumber, isAdmin } = require('../../utils/group');
const { resolveJid } = require('../../utils/db');
const { safeGet } = require('../../utils/http');
const style = require('../../utils/style');
const fs = require('fs');
const path = require('path');
const config = require('../../config/index');

/**
 * Extrae el número real (@s.whatsapp.net) de un participante, resolviendo LIDs si es necesario.
 */
function getParticipantPN(p) {
    if (p.id && p.id.endsWith('@s.whatsapp.net')) return p.id;

    if (p.phoneNumber) {
        const clean = p.phoneNumber.replace(/[^0-9]/g, '');
        if (clean.length >= 7) return `${clean}@s.whatsapp.net`;
    }

    if (p.id && p.id.endsWith('@lid')) {
        const resolved = resolveJid(p.id);
        if (resolved && resolved.endsWith('@s.whatsapp.net')) return resolved;
    }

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

        const shuffled = [...participants].sort(() => 0.5 - Math.random());
        const top10 = shuffled.slice(0, 10);

        const medals = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];
        const mentions = [];
        let list = '';

        top10.forEach((p, i) => {
            const pn = getParticipantPN(p);
            const dn = getDisplayNumber(p, participants);
            if (pn) mentions.push(pn);
            list += `┃ ${medals[i]} ${dn}\n`;
        });

        const DECO_MID = '┣━━━━━━━━━━━━━━━━━━━━━┫\n';
        const DECO_BOT = '╰━━━━━━━━━━━━━━━━━━━━━╯\n';

        // Calcular Uptime (Igual que en menu.js)
        const upMs = Date.now() - (global.startTime || Date.now());
        const s = Math.floor((upMs / 1000) % 60);
        const mn = Math.floor((upMs / (1000 * 60)) % 60);
        const h = Math.floor((upMs / (1000 * 60 * 60)) % 24);
        const up = `${h > 0 ? `${h}h ` : ''}${mn}m ${s}s`;

        const title = `⭐ TOP 10: ${topic.toUpperCase()} ⭐`;
        let text = `╔═ 「 *RANKING* 」\n`;
        text += `${DECO_MID}`;
        text += list;
        text += `${DECO_BOT}`;

        // Cargar imagen de top con Caching Galáctico
        let thumb = global.topThumbCache || null;
        if (!thumb) {
            try {
                const imgPath = path.join(__dirname, '../../../assets/top.png');
                if (fs.existsSync(imgPath)) {
                    thumb = fs.readFileSync(imgPath);
                } else {
                    const res = await safeGet('https://i.imgur.com/pfZurJA.png', { responseType: 'arraybuffer' });
                    thumb = Buffer.from(res.data);
                }
                global.topThumbCache = thumb; // Guardar en RAM para siempre
            } catch (e) {
                console.error('[TOP THUMB ERROR]:', e.message);
            }
        }

        const options = {
            quoted: m,
            instant: true,
            contextInfo: {
                externalAdReply: {
                    title: title,
                    body: `Bot activo : ${up}`,
                    thumbnail: thumb,
                    thumbnailUrl: 'https://i.imgur.com/pfZurJA.png',
                    mediaType: 1,
                    renderLargerThumbnail: true
                }
            }
        };

        await professionalResponse(sock, chat, text, mentions, options);
    }
};
