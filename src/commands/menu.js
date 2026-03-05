const fs = require('fs');
const path = require('path');
const { isAdmin, getCleanNumber, isOwner: checkOwner, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../utils/group');
const { safeGet } = require('../utils/http');
const config = require('../config/index');

module.exports = {
    name: 'menu',
    aliases: ['help', 'ayuda', 'comandos'],
    execute: async (sock, m, args) => {
        const chat = m.key.remoteJid;
        const isGroup = chat.endsWith('@g.us');
        const sender = m.sender || m.key.participant || m.participant || chat;
        const num = getCleanNumber(sender);
        const owner = checkOwner(sender, config.owners);
        const ping = Math.abs(Date.now() - (m.messageTimestamp * 1000));
        const time = new Date().toLocaleTimeString('es-ES', { timeZone: 'Europe/Madrid' });

        const owners = [
            '.addmoney @user (cantidad)', '.ban @user', '.cleanup', '.estado', '.eval (código)',
            '.info @user', '.inspect @user', '.leave', '.listban', '.owner', '.removemoney @user', '.restart', '.unban @user'
        ].sort();

        const admins = [
            '.antilink (on/off)', '.antigp (on/off)', '.antiviewonce (on/off)',
            '.bot (on/off)', '.delete', '.demote @user', '.fixwarns @user', '.forceviewonce (on/off)',
            '.grupo (open/close)', '.hide (txt)', '.hidetag (txt)', '.infogp', '.kick @user', '.link',
            '.listmute', '.listwarns', '.mencionar (txt)', '.mute @user', '.onlyadmins (on/off)',
            '.promover @user', '.resetmute', '.resetwarns @user', '.revoke', '.setdesc (txt)',
            '.setgcpp', '.setname (txt)', '.sync', '.top (texto)', '.unmute @user', '.unwarn @user', '.warn @user'
        ].sort();

        const tools = [
            '.debugme', '.ia (pregunta)', '.misfav', '.ping', '.play (canción)', '.reporte (texto)',
            '.sticker (imagen/gif)', '.sugerencia (texto)', '.toimg (sticker)', '.tiktok (link)'
        ].sort();

        const fun = [
            '.abrazo @user', '.attp (texto)', '.bailar', '.banana @user', '.besar @user', '.bofeton @user',
            '.casar @user', '.chocar @user', '.choni @user', '.comer', '.culo @user', '.culona @user',
            '.disparar @user', '.divorciar @user', '.emparejar', '.fan @user', '.feliz', '.follar @user',
            '.gay @user', '.goticas @user', '.guarro @user', '.llorar', '.love @user',
            '.micropene @user', '.ninfomana @user', '.pajero @user', '.patada @user', '.perfil @user',
            '.rexetona @user', '.saludar', '.tetas @user', '.tetona @user', '.tonto @user', '.troll @user'
        ].sort();

        const economy = [
            '.baltop', '.bank', '.bet (cantidad)', '.coinflip (cara/cruz)', '.crime', '.daily', '.deposit (cantidad)',
            '.pay @user (cantidad)', '.ruleta (color)', '.slots (cantidad)', '.weekly', '.withdraw (cantidad)', '.work'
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

        const displaySender = getDisplayNumber(sender, participants);

        // ===================================
        // ✨ DISEÑO PREMIUM DEL MENÚ ✨
        // ===================================

        // Líneas decorativas
        //        const DECO_TOP = '╭━━━━━━━━━━━━━━━━━━━━━╮\n';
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
        let text = `*¡Hola, ${displaySender}!*\n\n`;
        text += `✦ *Uptime:* ${up}\n`;
        text += `✦ *Ping:* ${ping} ms\n`;
        text += `✦ *Prefijo:* [ ${config.prefix.join(' ')} ]\n`;
        text += `✦ *Docs:* .reporte | .sugerencia\n\n`;

        // Secciones Condicionales
        if (owner) {
            text += formatCategory('Creador', '👑', owners);
        }

        // IMPORTANTE: Admins ven su sección SOLO si NO son owner (owner ya ve su propia sección)
        // O si están en un grupo y son admin
        if (!owner && (admin || !isGroup)) {
            text += formatCategory('Administración', '🛡️', admins);
        } else if (owner && isGroup) {
            // Owners en grupos también ven la sección de admin (son admin por defecto)
            text += formatCategory('Administración', '🛡️', admins);
        }

        // Secciones Públicas
        text += formatCategory('Herramientas', '🛠️', tools);
        text += formatCategory('Diversión', '🎮', fun);
        text += formatCategory('Economía', '💰', economy);

        // Footer
        text += `${DECO_BOT}`;

        let thumb = global.menuThumbCache || null;
        if (!thumb) {
            const candidates = ['menu_thumb.png', 'menu_small.jpg', 'menu.jpg', 'menu.png', 'menu.jpeg'];
            let imgPath = null;
            for (const c of candidates) {
                const p = path.join(__dirname, '../../assets', c);
                if (fs.existsSync(p)) { imgPath = p; break; }
            }
            if (imgPath) {
                try {
                    thumb = fs.readFileSync(imgPath);
                } catch (e) { thumb = null; }
            } else {
                try {
                    const res = await safeGet('https://i.imgur.com/x1NnLxg.jpeg', { responseType: 'arraybuffer' });
                    thumb = Buffer.from(res.data);
                } catch (e) { thumb = null; }
            }
            if (thumb) global.menuThumbCache = thumb; // Guardar en RAM
        }

        const options = {
            quoted: m,
            contextInfo: {
                externalAdReply: {
                    title: 'Menu de Bot - Jaime',
                    body: `Activo: ${time}`,
                    thumbnail: thumb,
                    mediaType: 1,
                    renderLargerThumbnail: true
                }
            }
        };

        await professionalResponse(sock, chat, text, [sender], options);
    }
};
