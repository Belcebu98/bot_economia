const { isOwner, getCleanNumber, formatPhoneNumber, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const { getGroupConfig } = require('../../utils/db');
const style = require('../../utils/style');
const config = require('../../config/index');

module.exports = {
    name: 'listban',
    aliases: ['baneados', 'banlist'],
    description: 'Lista los usuarios baneados (Solo Owner)',
    async execute(sock, m, args) {
        const sender = m.sender || m.key.participant || m.participant;
        if (!isOwner(sender, config.owners)) return;

        const chat = m.key.remoteJid;
        const isGlobal = args[0] === 'all' || args[0] === 'global';

        let content = '';
        let title = '';
        let mentions = [];

        if (isGlobal) {
            title = 'Baneos Globales (Todos los GPs)';
            const db = global.db?.groups || {}; // global.db.groups es el mapa en memoria de todos los grupos
            let allBans = new Set();

            for (const jid in db) {
                const bans = db[jid]?.bannedUsers;
                if (Array.isArray(bans)) {
                    bans.forEach(u => {
                        if (u) {
                            const clean = getCleanNumber(u);
                            if (clean) allBans.add(clean);
                        }
                    });
                }
            }

            if (allBans.size === 0) {
                content = 'No hay usuarios baneados en ningún grupo.';
            } else {
                const uniqueBans = Array.from(allBans);
                content = uniqueBans.map(num => `• ${getDisplayNumber(num + '@s.whatsapp.net')}`).join('\n');
                mentions = uniqueBans.map(num => num + '@s.whatsapp.net');
            }
        } else {
            title = 'Baneados en este Grupo';
            const dbConfig = getGroupConfig(chat) || {};
            let bannedUsers = dbConfig.bannedUsers || [];

            if (!Array.isArray(bannedUsers)) bannedUsers = [];

            // Filtrar y limpiar
            let usersToDisplay = bannedUsers.map(u => getCleanNumber(u)).filter(Boolean);
            usersToDisplay = [...new Set(usersToDisplay)];

            if (usersToDisplay.length === 0) {
                content = 'No hay usuarios baneados en este grupo.';
            } else {
                // Obtener participantes para resolución
                let participants = [];
                if (chat.endsWith('@g.us')) {
                    const metadata = await getCachedMetadata(sock, chat);
                    participants = metadata?.participants || [];
                }

                // Generar contenido con los números resueltos
                content = usersToDisplay
                    .map(num => `• ${getDisplayNumber(num + '@s.whatsapp.net', participants)}`)
                    .sort()
                    .join('\n');

                mentions = usersToDisplay.map(num => num + '@s.whatsapp.net');
            }
        }

        // Limitar menciones para evitar errores de WhatsApp si son demasiados
        if (mentions.length > 50) mentions = mentions.slice(0, 50);

        const text = style.createCard(title, content, isGlobal ? '' : 'Usa ".listban all" para ver todos los grupos');
        await professionalResponse(sock, chat, text, mentions, { quoted: m });
    }
};
