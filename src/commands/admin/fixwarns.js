const { getGroupConfig, updateGroupConfig } = require('../../utils/db');
const { isAdmin, getCleanNumber, isOwner, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');
const config = require('../../config/index');

module.exports = {
    name: 'fixwarns',
    aliases: ['repararwarns', 'reparar'],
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
        const participantIds = new Set((participants || [])
            .map(p => p.id || p.jid || p.lid)
            .filter(Boolean));

        let initialCount = Object.keys(rawWarns).length;
        let fixed = 0;
        let removed = 0;

        for (const key in rawWarns) {
            const count = parseInt(rawWarns[key]);
            if (isNaN(count) || count <= 0) { removed++; continue; }

            // Si es un ID de grupo o algo raro, borrar
            if (key.includes('@g.us')) { removed++; continue; }

            // Si el usuario no está en el grupo actualmente, borrar sus warns
            if (participantIds.size > 0 && !participantIds.has(key)) {
                // Intentar buscar por número limpio (compatibilidad)
                const clean = getCleanNumber(key);
                const foundInGroup = Array.from(participantIds).find(p => getCleanNumber(p) === clean);
                
                if (!foundInGroup) {
                    removed++; 
                    continue; 
                }
                
                // Si estaba pero con otro ID (PN vs LID), migrar al ID actual del grupo
                sanitized[foundInGroup] = Math.max(sanitized[foundInGroup] || 0, count);
                fixed++;
            } else {
                sanitized[key] = Math.max(sanitized[key] || 0, count);
                fixed++;
            }
        }

        await updateGroupConfig(chat, { warns: sanitized });

        const content = `🛠️ *SANEAMIENTO COMPLETADO*\n\n` +
            `📊 *Antes:* ${initialCount} registros\n` +
            `✅ *Ahora:* ${Object.keys(sanitized).length} usuarios limpios\n` +
            `🗑️ *Borrados:* ${removed} (datos corruptos)\n\n` +
            `✨ He sincronizado los IDs con los participantes actuales del grupo para que las menciones funcionen correctamente.`;

        await professionalResponse(sock, m, style.createCard('Limpieza de Sistema', content), [m.sender || m.key.participant || m.participant], { quoted: m });
    }
};
