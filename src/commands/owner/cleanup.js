const { isOwner, getCleanNumber, professionalResponse } = require('../../utils/group');
const { getUser } = require('../../utils/db');
const style = require('../../utils/style');
const config = require('../../config/index');

module.exports = {
    name: 'cleanup',
    aliases: ['sanitizar', 'limpiardb'],
    description: 'Limpia y optimiza la base de datos (Solo Owner)',
    async execute(sock, m, args) {
        const sender = m.sender || m.key.participant || m.participant;
        if (!isOwner(sender, config.owners)) return;

        const chat = m.key.remoteJid;
        await sock.sendMessage(chat, { react: { text: '⏳', key: m.key } });

        let groupCount = 0;
        let cleanedBans = 0;
        let cleanedMutes = 0;
        let cleanedWarns = 0;

        const groups = global.db?.groups || {};

        for (const jid in groups) {
            groupCount++;
            const group = groups[jid];

            // 1. Limpiar BannedUsers
            if (Array.isArray(group.bannedUsers)) {
                const before = group.bannedUsers.length;
                const standardized = group.bannedUsers.map(u => {
                    if (typeof u !== 'string') return null;
                    if (u.includes('@')) return u;
                    if (/^\d+$/.test(u)) return u + '@s.whatsapp.net';
                    return null;
                }).filter(Boolean);

                group.bannedUsers = [...new Set(standardized)];
                cleanedBans += (before - group.bannedUsers.length);
            }

            // 2. Limpiar MutedUsers
            if (Array.isArray(group.mutedUsers)) {
                const before = group.mutedUsers.length;
                const standardized = group.mutedUsers.map(u => {
                    if (typeof u !== 'string') return null;
                    if (u.includes('@')) return u;
                    if (/^\d+$/.test(u)) return u + '@s.whatsapp.net';
                    return null;
                }).filter(Boolean);

                group.mutedUsers = [...new Set(standardized)];
                cleanedMutes += (before - group.mutedUsers.length);
            }

            // 3. Limpiar Warns
            if (group.warns && typeof group.warns === 'object') {
                const newWarns = {};
                for (const user in group.warns) {
                    let fullJid = user;
                    if (!user.includes('@') && /^\d+$/.test(user)) {
                        fullJid = user + '@s.whatsapp.net';
                    }
                    const count = parseInt(group.warns[user]);
                    if (fullJid.includes('@') && !isNaN(count) && count > 0) {
                        newWarns[fullJid] = Math.max(newWarns[fullJid] || 0, count);
                    } else {
                        cleanedWarns++;
                    }
                }
                group.warns = newWarns;
            }
        }

        // Ya no hace falta flushStats(), el intervalo de 30s se encarga.

        const content = `🧹 *MANTENIMIENTO COMPLETADO*\n\n🏢 *Grupos procesados:* ${groupCount}\n🚫 *Baneos saneados:* ${cleanedBans}\n🔇 *Mutes saneados:* ${cleanedMutes}\n⚠️ *Warns corregidos:* ${cleanedWarns}\n\n✨ Registros migrados al formato JID completo.`;

        const text = style.createCard('Mantenimiento DB', content);
        await professionalResponse(sock, chat, text, [m.sender || m.key.participant || m.participant], { quoted: m });
        await sock.sendMessage(chat, { react: { text: '✅', key: m.key } });
    }
};
