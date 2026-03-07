const { getCleanNumber, getCachedMetadata, professionalResponse, getDisplayNumber, isAdmin } = require('../../utils/group');
const { resolveJid } = require('../../utils/db');
const { safeGet } = require('../../utils/http');
const logger = require('../../utils/logger');
const fs = require('fs');
const path = require('path');



module.exports = {
    name: 'top',
    description: 'Genera un top 10 de personas al azar para lo que desees',
    adminOnly: true,
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant || chat;
        if (!chat.endsWith('@g.us')) return;

        const topic = args.join(' ');
        if (!topic) return professionalResponse(sock, chat, '⚠️ Escribe el tema del top.\nEj: !top borrachos', [sender], { quoted: m });

        const groupMetadata = await getCachedMetadata(sock, chat);
        const participants = groupMetadata?.participants || [];

        if (!isAdmin(participants, sender)) {
            return professionalResponse(sock, chat, '❌ Solo los administradores pueden usar este comando.', [sender], { quoted: m });
        }

        if (participants.length === 0) return professionalResponse(sock, chat, '❌ No pude obtener la lista del grupo.', [sender], { quoted: m });

        const shuffled = [...participants].sort(() => 0.5 - Math.random());
        const top10 = shuffled.slice(0, 10);

        const mentions = [];
        let list = '';

        top10.forEach((p, i) => {
            const validJid = p.jid || p.id;
            if (!validJid) return;
            
            let jid = validJid;
            if (!jid.includes('@')) {
                jid = getCleanNumber(jid) + '@s.whatsapp.net';
            }
            
            const pn = resolveJid(jid);
            if (pn && pn.endsWith('@s.whatsapp.net')) mentions.push(pn);
            list += `┃ ${i + 1}. ${getDisplayNumber(pn, participants)}\n`;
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
                logger.error(`[TOP THUMB ERROR]: ${e.message || e}`);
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
