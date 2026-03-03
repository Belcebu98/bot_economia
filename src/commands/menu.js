const fs = require('fs');
const path = require('path');
const { isAdmin, getCleanNumber, isOwner: checkOwner, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../utils/group');
const { safeGet } = require('../utils/http');
const config = require('../config/index');

let cachedThumb = null;

module.exports = {
    name: 'menu',
    aliases: ['help', 'ayuda'],
    execute: async (sock, m, args) => {
        const chat = m.key.remoteJid;
        const isGroup = chat.endsWith('@g.us');
        const sender = m.sender || m.key.participant || m.participant || chat;
        const num = getCleanNumber(sender);
        const owner = checkOwner(sender, config.owners);
        const ping = Math.abs(Math.floor(Date.now() / 1000) - m.messageTimestamp);
        const time = new Date().toLocaleTimeString('es-ES', { timeZone: 'Europe/Madrid' });

        const owners = [
            '.addmoney @user (cantidad)', '.ban @user', '.cleanup', '.debugme', '.estado', '.eval (código)',
            '.info @user', '.leave', '.listban', '.owner add/remove', '.restart', '.unban @user'
        ].sort();

        const admins = [
            '.add (numero)', '.bienvenida (on/off)', '.bot (on/off)', '.delete', '.demote @user',
            '.fixwarns @user', '.grupo (open/close)', '.hide (txt)', '.hidetag (txt)',
            '.infogp', '.kick @user', '.link', '.listmute', '.listwarns', '.mencionar (txt)',
            '.mute @user', '.promover @user', '.resetwarns @user', '.revoke',
            '.setdesc (txt)', '.setgcpp', '.setname (txt)', '.unmute @user',
            '.unwarn @user', '.warn @user'
        ].sort();

        const sec = [
            '.antigp (on/off)', '.antilink (on/off)', '.antiviewonce (on/off)',
            '.forceviewonce (on/off)'
        ].sort();

        const tools = [
            '.ping', '.play (canción)', '.reporte (texto)',
            '.sticker (imagen/gif)', '.sugerencia (texto)', '.toimg (sticker)'
        ].sort();

        const fun = [
            '.aborteras @user', '.abrazo @user', '.adictos @user', '.attp (texto)', '.babosos @user',
            '.bailar', '.banana @user', '.besar @user', '.bofeton @user', '.borrachos @user', '.cagon @user', '.carroneros @user',
            '.casar @user', '.castrar @user', '.chocar @user', '.choni @user', '.comer', '.culo @user', '.culona @user', '.disparar @user', '.divorciar @user',
            '.emparejar', '.fan @user', '.feliz', '.folladores @user', '.follar @user', '.friendzone @user', '.frikis @user',
            '.gay @user', '.gordo @user', '.goticas @user', '.guarro @user', '.huevones @user', '.ia (pregunta)',
            '.infiel @user', '.llorar', '.lloron @user', '.love @user', '.maltratadores @user', '.masturbadora @user',
            '.mentirosas @user', '.micropene @user', '.ninfomana @user', '.otaku @user', '.pajero @user', '.patada @user',
            '.payasos @user', '.perfil @user', '.pescanova @user', '.pickme @user', '.psicopata @user',
            '.puta @user', '.rata @user', '.rexetona @user', '.saludar', '.tetas @user', '.tetona @user', '.tonto @user',
            '.top (texto)', '.toxicos @user', '.trans @user', '.vagos @user', '.virgen @user', '.yonkie @user',
            '.zorra @user'
        ].sort();

        const economy = [
            '.bank', '.bet (cantidad)', '.coinflip (cara/cruz)', '.daily', '.deposit (cantidad)',
            '.ruleta (color)', '.slots (cantidad)', '.top', '.weekly', '.withdraw (cantidad)', '.work'
        ].sort();

        const upMs = Date.now() - (global.startTime || Date.now());
        const s = Math.floor((upMs / 1000) % 60);
        const mn = Math.floor((upMs / (1000 * 60)) % 60);
        const h = Math.floor((upMs / (1000 * 60 * 60)) % 24);
        const up = `${h > 0 ? `${h}h ` : ''}${mn}m ${s}s`;

        let admin = false;
        let participants = [];
        if (isGroup) {
            const meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
            admin = isAdmin(participants, sender);
        }

        const displaySender = isGroup
            ? getDisplayNumber(sender, participants)
            : `@${sender.split('@')[0].split(':')[0]}`;

        // ===================================
        // ✨ DISEÑO PREMIUM DEL MENÚ ✨
        // ===================================

        // Líneas decorativas
        const DECO_TOP = '╭━━━━━━━━━━━━━━━━━━━━━╮\n';
        const DECO_MID = '┣━━━━━━━━━━━━━━━━━━━━━┫\n';
        const DECO_BOT = '╰━━━━━━━━━━━━━━━━━━━━━╯\n';
        const PARR = '┃';
        const DOT = '✦';

        // Función para formatear listas en doble columna si es posible o una sola muy limpia
        const formatCategory = (title, icon, list) => {
            let catText = `${DECO_MID}┃  ${icon} *${title.toUpperCase()}*\n┃\n`;
            list.forEach(cmd => {
                catText += `┃ ${DOT} \`${cmd}\`\n`;
            });
            return catText;
        };

        // Construcción del Encabezado
        let text = `${DECO_TOP}`;
        text += `┃ 👋 *¡Hola, ${displaySender}!*\n`;
        text += `┃\n`;
        text += `┃ 💎 *B O T   P R E M I U M*\n`;
        text += `┃\n`;
        text += `┃ ⏱️ *Uptime:* ${up}\n`;
        text += `┃ ⚡ *Ping:* ${ping} ms\n`;
        text += `┃ 📌 *Prefijo:* [ ${config.prefix.join(' ')} ]\n`;
        text += `┃ 📩 *Docs:* .reporte | .sugerencia\n`;

        // Secciones Condicionales
        if (owner) {
            text += formatCategory('Creador', '👑', owners);
        }

        if (admin || !isGroup) {
            text += formatCategory('Administración', '🛡️', admins);
            text += formatCategory('Seguridad', '⚔️', sec);
        }

        // Secciones Públicas
        text += formatCategory('Herramientas', '🛠️', tools);
        text += formatCategory('Diversión', '🎮', fun);
        text += formatCategory('Economía', '💰', economy);

        // Footer
        text += `${DECO_BOT}`;

        let thumb = cachedThumb;
        if (!thumb) {
            const imgPath = path.join(__dirname, '../../assets/menu.png');
            if (fs.existsSync(imgPath)) {
                thumb = fs.readFileSync(imgPath);
                cachedThumb = thumb;
            } else {
                try {
                    const res = await safeGet('https://i.imgur.com/qZPvcwN.png', { responseType: 'arraybuffer' });
                    thumb = Buffer.from(res.data);
                    cachedThumb = thumb;
                } catch (e) { thumb = null; }
            }
        }

        await professionalResponse(sock, chat, text, [sender], {
            quoted: m,
            contextInfo: {
                externalAdReply: {
                    title: 'Menu de Bot - Jaime',
                    body: `Activo: ${time}`,
                    thumbnail: thumb,
                    sourceUrl: 'https://i.imgur.com/qZPvcwN.png',
                    mediaType: 1,
                    renderLargerThumbnail: true
                }
            }
        });
    }
};
