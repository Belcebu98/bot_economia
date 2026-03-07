const { isAdmin, isOwner, getCleanNumber, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const { getGroupConfig } = require('../../utils/db');
const style = require('../../utils/style');

module.exports = {
    name: 'listwarns',
    aliases: ['warnlist', 'advertenciaslista'],
    description: 'Muestra la lista de usuarios con advertencias',
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const sender = m.sender || m.key.participant || m.participant || (m.key.fromMe ? sock.user.id : null);

        if (!isAdmin(participants, sender) && !isOwner(sender)) {
            return professionalResponse(sock, chat, '❌ Solo los *Administradores* u *Owners* pueden ver la lista.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        const dbConfig = getGroupConfig(chat);
        const maxWarns = Math.max(1, parseInt(dbConfig.maxWarns, 10) || 3);
        const rawWarns = dbConfig.warns || {};

        // Agrega con max() en vez de suma para evitar contar duplicados (mismo user guardado como LID y PN)
        const aggregated = {};
        for (const key in rawWarns) {
            const cleanNum = getCleanNumber(key);
            if (!cleanNum) continue;
            const jid = cleanNum + '@s.whatsapp.net';
            const count = parseInt(rawWarns[key]);
            if (count > 0) {
                aggregated[jid] = Math.max(aggregated[jid] || 0, count);
            }
        }

        const userList = Object.entries(aggregated).map(([jid, count]) => ({ jid, count }));
        userList.sort((a, b) => b.count - a.count);

        if (userList.length === 0) {
            return professionalResponse(sock, chat, '✅ No hay usuarios con advertencias en este grupo.', [m.sender || m.key.participant || m.participant], { quoted: m });
        }

        const medals = ['🥇', '🥈', '🥉', '🏅', '🎖️'];
        const mentions = [];
        const lines = userList.map((u, i) => {
            const jid = u.jid;
            mentions.push(jid);
            const medal = medals[i] || '•';
            return `${medal} ${getDisplayNumber(jid, participants)} : *${u.count}/${maxWarns}*`;
        });

        const listText = lines.join('\n');
        const text = style.createCard('Lista de Advertencias', listText, '🛡️ Sistema de seguridad activo');

        await professionalResponse(sock, chat, text, mentions, { quoted: m });
    }
};
