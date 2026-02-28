const fs = require('fs');
const path = require('path');
const { isAdmin, getCleanNumber, isOwner: checkOwner, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../utils/group');
const { safeGet } = require('../utils/http');
const config = require('../config/index');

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
            '.info @user', '.leave', '.listban', '.restart', '.unban @user'
        ].sort();

        const admins = [
            '.add (numero)', '.bienvenida (on/off)', '.delete', '.demote @user',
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
            '.abrazo @user', '.attp (texto)', '.banana @user', '.besar @user',
            '.casar @user', '.choni @user', '.culo @user', '.culona @user', '.divorciar @user', '.emparejar',
            '.fan @user', '.follar @user', '.gay @user', '.goticas @user',
            '.guarro @user', '.ia (pregunta)', '.love @user', '.micropene @user',
            '.ninfomana @user', '.pajero @user', '.perfil @user', '.rexetona @user',
            '.tetas @user', '.tetona @user', '.tonto @user', '.top (texto)', '.troll @user'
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

        let text = `👋 *Hola ${displaySender}*\n\n📩 *Reportes:* .reporte\n💡 *Sugerencias:* .sugerencia\n\n🤖 *ESTADO*\n• *Prefijo:* [ ${config.prefix.join(' ')} ]\n• *Activo:* ${up}\n• *Velocidad:* ${ping} ms\n\n`;

        if (owner) {
            text += `👑 *OWNER*\n`;
            owners.forEach(c => text += `• ${c}\n`);
            text += `\n`;
        }

        if (admin || !isGroup) {
            text += `🛡️ *ADMIN*\n`;
            admins.forEach(c => text += `• ${c}\n`);
            text += `\n⚔️ *SEGURIDAD*\n`;
            sec.forEach(c => text += `• ${c}\n`);
            text += `\n`;
        }

        text += `🛠️ *HERRAMIENTAS*\n`;
        tools.forEach(c => text += `• ${c}\n`);
        text += `\n🎮 *DIVERSIÓN*\n`;
        fun.forEach(c => text += `• ${c}\n`);
        text += `\n💰 *ECONOMÍA*\n`;
        economy.forEach(c => text += `• ${c}\n`);
        text += `\n-《By Bot - Jaime》`;

        let thumb;
        const imgPath = path.join(__dirname, '../../assets/menu.png');
        if (fs.existsSync(imgPath)) {
            thumb = fs.readFileSync(imgPath);
        } else {
            try {
                const res = await safeGet('https://i.imgur.com/qZPvcwN.png', { responseType: 'arraybuffer' });
                thumb = Buffer.from(res.data);
            } catch (e) { thumb = null; }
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
