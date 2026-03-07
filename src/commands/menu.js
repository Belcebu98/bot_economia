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
        const owner = checkOwner(sender);
        const ping = Math.abs(Date.now() - (m.messageTimestamp * 1000));
        const time = new Date().toLocaleTimeString('es-ES', { timeZone: 'Europe/Madrid' });

        // Descripciones de comandos
        const cmdDescriptions = {
            'addmoney': 'Añadir dinero a usuario',
            'ban': 'Banear usuario del bot',
            'cleanup': 'Limpiar caché del bot',
            'estado': 'Ver estado del bot',
            'eval': 'Ejecutar código JavaScript',
            'info': 'Ver información de usuario',
            'inspect': 'Inspeccionar usuario',
            'leave': 'Salir de grupo',
            'listban': 'Ver lista de baneados',
            'owner': 'Gestionar owners',
            'removemoney': 'Quitar dinero a usuario',
            'restart': 'Reiniciar el bot',
            'unban': 'Desbanear usuario',
            'antilink': 'Bloquear enlaces',
            'antigp': 'Bloquear invites de grupos',
            'antiviewonce': 'Bloquear audios efímeros',
            'bot': 'Activar/desactivar bot',
            'delete': 'Eliminar mensaje',
            'demote': 'Degradar admin',
            'fixwarns': 'Reparar advertencias',
            'forceviewonce': 'Forzar audios efímeros',
            'grupo': 'Abrir/cerrar grupo',
            'hide': 'Ocultar texto',
            'hidetag': 'Ocultar mención',
            'infogp': 'Info del grupo',
            'kick': 'Expulsar usuario',
            'link': 'Obtener link del grupo',
            'listmute': 'Ver silenciados',
            'listwarns': 'Ver advertencias',
            'mencionar': 'Mencionar a todos',
            'mute': 'Silenciar y borrar mensajes',
            'onlyadmins': 'Solo admins',
            'promover': 'Promover admin',
            'resetmute': 'Limpiar silenciados',
            'resetwarns': 'Limpiar advertencias',
            'revoke': 'Revocar link',
            'setdesc': 'Cambiar descripción',
            'setgcpp': 'Cambiar foto grupo',
            'setname': 'Cambiar nombre grupo',
            'sync': 'Sincronizar grupo',
            'top': 'Top mensajes',
            'unmute': 'Dessilenciar usuario',
            'unwarn': 'Quitar advertencia',
            'warn': 'Advertir usuario',
            'ping': 'Medir latencia',
            'ia': 'Preguntar a IA',
            'play': 'Descargar canción',
            'feedback': 'Enviar reporte o sugerencia',
            'sticker': 'Crear sticker',
            'banana': 'Crear sticker con IA',
            'toimg': 'Convertir sticker a foto',
            'tiktok': 'Descargar TikTok',
            'abrazo': 'Dar abrazo',
            'attp': 'Texto artístico',
            'bailar': 'Bailar',
            'besar': 'Besar usuario',
            'bofeton': 'Dar bofetón',
            'casar': 'Casar usuarios',
            'chocar': 'Chocar manos',
            'choni': 'Reacción choni',
            'comer': 'Comer',
            'culo': 'Acción culo',
            'culona': 'Acción culona',
            'disparar': 'Disparar a usuario',
            'divorciar': 'Divorciar usuarios',
            'emparejar': 'Emparejar usuarios',
            'fan': 'Ser fan',
            'feliz': 'Estar feliz',
            'follar': 'Acción follar',
            'gay': 'Acción gay',
            'goticas': 'Chicas góticas',
            'guarro': 'Acción guarra',
            'llorar': 'Llorar',
            'love': 'Amor',
            'micropene': 'Acción micropene',
            'ninfomana': 'Acción ninfómana',
            'pajero': 'Acción pajero',
            'patada': 'Dar patada',
            'perfil': 'Ver perfil',
            'rexetona': 'Acción rexetona',
            'saludar': 'Saludar',
            'tetas': 'Acción tetas',
            'tetona': 'Acción tetona',
            'tonto': 'Llamar tonto',
            'troll': 'Ser troll',
            'trolleo': '--- 🎭 TROLLEO ---',
            'gordo': 'Acción gordo',
            'virgen': 'Acción virgen',
            'puta': 'Acción puta',
            'chancla': 'Dar chanclazo',
            'violar': 'Acción violar',
            'trapo': 'Acción trapo',
            'estupido': 'Acción estúpido',
            'rata': 'Acción rata',
            'toxico': 'Acción tóxico',
            'idiota': 'Acción idiota',
            'manco': 'Acción manco',
            'pobre': 'Acción pobre',
            'retrasado': 'Acción retrasado',
            'cornudo': 'Acción cornudo',
            'baltop': 'Top de dinero',
            'bank': 'Ver banco',
            'bet': 'Apostar dinero',
            'coinflip': 'Cara o cruz',
            'crime': 'Cometer crimen',
            'daily': 'Dinero diario',
            'deposit': 'Depositar dinero',
            'pay': 'Enviar dinero',
            'ruleta': 'Jugar ruleta',
            'slots': 'Jugar slots',
            'weekly': 'Dinero semanal',
            'withdraw': 'Retirar dinero',
            'work': 'Trabajar',
            'slut': 'Ganar dinero... "alternativo"',
            'steal': 'Robar dinero a un usuario',
            'economyinfo': 'Info económica del grupo',
            'facebook': 'Descargar video de Facebook',
            'mediafire': 'Descargar archivo MediaFire',
            'mp4': 'Descargar video de YouTube',
            'pinterest': 'Descargar de Pinterest',
            'reel': 'Descargar de Instagram',
            'twitter': 'Descargar de Twitter/X',
            'ytsearch': 'Buscar en YouTube'
        };

        const owners = [
            'addmoney @user (cantidad)', 'ban @user', 'cleanup', 'estado', 'eval (código)',
            'info @user', 'inspect @user', 'leave', 'listban', 'owner', 'removemoney @user', 'restart', 'unban @user'
        ].sort();

        const admins = [
            'antilink (on/off)', 'antigp (on/off)', 'antiviewonce (on/off)',
            'bot (on/off)', 'delete', 'demote @user', 'fixwarns @user', 'forceviewonce (on/off)',
            'grupo (open/close)', 'hide (txt)', 'hidetag (txt)', 'infogp', 'kick @user', 'link',
            'listmute', 'listwarns', 'mencionar (txt)', 'mute @user', 'onlyadmins (on/off)',
            'promover @user', 'resetmute', 'resetwarns @user', 'revoke', 'setdesc (txt)',
            'setgcpp', 'setname (txt)', 'sync', 'top (texto)', 'unmute @user', 'unwarn @user', 'warn @user'
        ].sort();

        const tools = [
            'ia (pregunta)', 'ping', 'play (canción)', 'feedback (texto)',
            'sticker (imagen/gif)', 'banana (texto)', 'toimg (sticker)', 'tiktok (link)'
        ].sort();

        const fun = [
            'abrazo @user', 'attp (texto)', 'bailar', 'besar @user', 'bofeton @user',
            'casar @user', 'chocar @user', 'choni @user', 'comer', 'culo @user', 'culona @user',
            'disparar @user', 'divorciar @user', 'emparejar', 'fan @user', 'feliz', 'follar @user',
            'gay @user', 'goticas @user', 'guarro @user', 'llorar', 'love @user',
            'micropene @user', 'ninfomana @user', 'pajero @user', 'patada @user', 'perfil @user',
            'rexetona @user', 'saludar', 'tetas @user', 'tetona @user', 'tonto @user', 'troll @user'
        ].sort();

        const economy = [
            'baltop', 'bank', 'bet (cantidad)', 'coinflip (cara/cruz)', 'crime', 'daily', 'deposit (cantidad)',
            'economyinfo', 'pay @user (cantidad)', 'ruleta (color)', 'slots (cantidad)', 'slut', 'steal @user', 'weekly', 'withdraw (cantidad)', 'work'
        ].sort();

        const downloads = [
            'facebook (link)', 'mediafire (link)', 'mp4 (link)', 'pinterest (link)', 'reel (link)', 'twitter (link)', 'ytsearch (texto)', 'tiktok (link)', 'play (texto)'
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

        const mentionSender = `@${num}`;

        const formatCategory = (icon, title, list) => {
            let catText = `┣━ ${icon} *${title}*\n`;
            list.forEach((cmd, i) => {
                const cmdName = cmd.split(' ')[0];
                const desc = cmdDescriptions[cmdName] || 'Sin descripción';
                catText += `┃ ✧ *${cmd}*\n┃   └ ${desc}\n`;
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

        // IMPORTANTE: Admins ven su sección SOLO si NO son owner (owner ya ve su propia sección)
        // O si están en un grupo y son admin
        if (!owner && (admin || !isGroup)) {
            text += formatCategory('🛡️', 'ADMINISTRACIÓN', admins);
        } else if (owner && isGroup) {
            // Owners en grupos también ven la sección de admin (son admin por defecto)
            text += formatCategory('🛡️', 'ADMINISTRACIÓN', admins);
        }

        // Secciones Públicas
        text += formatCategory('🛠️', 'HERRAMIENTAS', tools);
        text += formatCategory('🎮', 'DIVERSIÓN', fun);
        text += formatCategory('💰', 'ECONOMÍA', economy);
        text += formatCategory('📥', 'DESCARGAS', downloads);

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

        await professionalResponse(sock, chat, text, [sender], options);
    }
};
