const fs = require('fs');
const path = require('path');
const { isAdmin, getCleanNumber, isOwner: checkOwner, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../utils/group');
const { safeGet } = require('../utils/http');
const { harvestIdentities } = require('../utils/db');
const config = require('../config/index');

module.exports = {
    name: 'menu',
    aliases: ['help', 'ayuda', 'comandos'],
    execute: async (sock, m, args) => {
        const chat = m.key.remoteJid;
        const isGroup = chat.endsWith('@g.us');
        const sender = m.sender || m.key.participant || m.participant || chat;
        const num = getCleanNumber(sender);
        const owner = checkOwner(sender);
        const ping = Math.abs(Date.now() - (m.messageTimestamp * 1000));
        const time = new Date().toLocaleTimeString('es-ES', { timeZone: 'Europe/Madrid' });

        const owners = [
            'addbank @user', 'addmoney @user', 'ban @user', 'estado', 'eval (código)',
            'info @user', 'inspect (cmd)', 'leave', 'listban', 'owner', 'removebank @user', 
            'removemoney @user', 'restart', 'unban @user'
        ].sort();

        const admins = [
            'antiviewonce (on/off)', 'antigp (on/off)', 'antilink (on/off)', 'bot (on/off)', 
            'count', 'delete', 'demote @user', 'fixwarns @user', 'forceviewonce (on/off)', 
            'grupo (open/close)', 'hide (txt)', 'hidetag (txt)', 'infogp', 'kick @user', 
            'link', 'listmute', 'listwarns', 'mencionar (txt)', 'mute @user', 
            'onlyadmins (on/off)', 'promover @user', 'resetmute', 'resetwarns @user', 
            'revoke', 'setdesc (txt)', 'setgcpp', 'setname (txt)', 'sync', 'top', 
            'unmute @user', 'unwarn @user', 'warn @user'
        ].sort();

        const tools = [
            'attp (texto)', 'banana', 'feedback (texto)', 'ia (pregunta)', 
            'mp4 (link)', 'ping', 'pinterest (link)', 'play (canción)', 
            'sticker (imagen/gif)', 'toimg', 'ytsearch (texto)'
        ].sort();

        const fun = [
            'aborteras @user', 'abrazo @user', 'adictos @user', 'babosos @user', 
            'bailar', 'besar @user', 'bofeton @user', 'borrachos @user', 
            'cagon @user', 'carroneros @user', 'casar @user', 'castrar @user', 
            'chocar @user', 'choni @user', 'comer', 'culo @user', 'culona @user', 
            'disparar @user', 'divorciar @user', 'emparejar', 'fan @user', 
            'feliz', 'folladores @user', 'follar @user', 'friendzone @user', 
            'frikis @user', 'gay @user', 'gordo @user', 'goticas @user', 
            'guarro @user', 'huevones @user', 'infiel @user', 'llorar', 
            'lloron @user', 'love @user', 'maltratadores @user', 'masturbadora @user', 
            'mentirosas @user', 'micropene @user', 'ninfomana @user', 'otaku @user', 
            'pajero @user', 'patada @user', 'payasos @user', 'perfil @user', 
            'pescanova @user', 'pickme @user', 'psicopata @user', 'puta @user', 
            'rata @user', 'rexetona @user', 'saludar', 'tetas @user', 
            'tetona @user', 'tonto @user', 'toxicos @user', 'trans @user', 
            'vagos @user', 'virgen @user', 'yonkie @user', 'zorra @user'
        ].sort();

        const economy = [
            'baltop', 'bank', 'bet (cantidad)', 'bingo (apuesta)', 'coinflip (cara/cruz)', 
            'crime', 'daily', 'deposit (cantidad)', 'economyinfo', 'pay @user', 
            'ruleta (apuesta)', 'slots (cantidad)', 'slut', 'steal @user', 'weekly', 
            'withdraw (cantidad)', 'work'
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
            // Harvest identities para resolver LID -> JID
            if (participants.length > 0) {
                await harvestIdentities(participants);
            }
        }

        const mentionSender = `@${num}`;

        const formatCategory = (icon, title, list) => {
            let catText = `╠══ ${icon} *${title}*\n`;
            list.forEach((cmd) => {
                catText += `║ ✧ \`${cmd}\`\n`;
            });
            return catText;
        };

        // Construcción del Menú (estilo moderno compacto)
        let text = `╔═══════════════════════════╗\n`;
        text += `║ ✦ *Bienvenido* ${mentionSender}  \n`;
        text += `╠═══════════════════════════╣\n`;
        text += `║ ✦ *Uptime:* ${up}\n`;
        text += `║ ✦ *Ping:* ${ping} ms\n`;
        text += `║ ✦ *Prefijos:* ${config.prefix.join(' ')}\n`;
        text += `║ ✦ *Hora:* ${time}\n`;
        text += `╠═══════════════════════════╣\n`;

        // Secciones Condicionales
        if (owner) {
            text += formatCategory('👑', 'CREADOR', owners);
        }

        if (owner || admin || !isGroup) {
            text += formatCategory('🛡️', 'ADMINISTRACIÓN', admins);
        }

        // Secciones Públicas
        text += formatCategory('🛠️', 'HERRAMIENTAS', tools);
        text += formatCategory('🎮', 'DIVERSIÓN', fun);
        text += formatCategory('💰', 'ECONOMÍA', economy);

        // Footer
        text += `\n╠═══════════════════════════╣\n`;
        text += `║  💡 *Soporte:* feedback\n`;
        text += `╚═══════════════════════════╝`;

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
                    title: 'Panel de comandos',
                    body: `Activo: ${time}`,
                    thumbnail: thumb,
                    mediaType: 1,
                    renderLargerThumbnail: true
                }
            }
        };

        await professionalResponse(sock, m, text, [sender], options);
    }
};
