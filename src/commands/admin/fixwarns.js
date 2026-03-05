const { getGroupConfig, updateGroupConfig } = require('../../utils/db');
const { isAdmin, getCleanNumber, isOwner, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');
const config = require('../../config/index');

module.exports = {
    name: 'fixwarns',
    aliases: ['repararwarns', 'sanitizar'],
    description: 'Sincroniza y repara los warns con los usuarios reales del grupo',
    adminOnly: true,
    async execute(sock, m, args) {
        if (!m.key.remoteJid.endsWith('@g.us')) return;

        const chat = m.key.remoteJid;
        const metadata = await getCachedMetadata(sock, chat);
        const participants = metadata?.participants || [];
        const sender = m.sender || m.key.participant || m.participant;

        const dbConfig = getGroupConfig(chat);
        const rawWarns = dbConfig.warns || {};
        const sanitized = {};
        const participantNums = new Set((participants || [])
            .map(p => getCleanNumber(p.id || p.jid || p.lid))
            .filter(Boolean));

        let initialCount = Object.keys(rawWarns).length;
        let fixed = 0;
        let removed = 0;

        for (const key in rawWarns) {
            const count = parseInt(rawWarns[key]);
            if (isNaN(count) || count <= 0) { removed++; continue; }

            const cleanNum = getCleanNumber(key);
            if (!cleanNum || cleanNum.length < 7 || key.includes('@g.us')) { removed++; continue; }
            if (participantNums.size > 0 && !participantNums.has(cleanNum)) { removed++; continue; }

            // Si ya existe este número limpio en el proceso, nos quedamos con el máximo de avisos
            sanitized[cleanNum] = Math.max(sanitized[cleanNum] || 0, count);
            fixed++;
        }

        await updateGroupConfig(chat, { warns: sanitized });

        const content = `🛠️ *SANEAMIENTO COMPLETADO*\n\n` +
            `📊 *Antes:* ${initialCount} registros\n` +
            `✅ *Ahora:* ${Object.keys(sanitized).length} usuarios limpios\n` +
            `🗑️ *Borrados:* ${removed} (datos corruptos)\n\n` +
            `✨ He sincronizado los IDs con los participantes actuales del grupo para que las menciones funcionen correctamente.`;

        await professionalResponse(sock, chat, style.createCard('Limpieza de Sistema', content), [m.sender || m.key.participant || m.participant], { quoted: m });
    }
};
