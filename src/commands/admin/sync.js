const { getCachedMetadata, professionalResponse } = require('../../utils/group');
const { harvestIdentities, updateUser, getCleanNumber } = require('../../utils/db');
const style = require('../../utils/style');
const logger = require('../../utils/logger');

module.exports = {
    name: 'sync',
    aliases: ['sincronizar', 'contacts'],
    description: 'Sincroniza los nombres y números de todos los participantes del grupo.',
    adminOnly: true,
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        if (!chat.endsWith('@g.us')) return;

        try {
            await sock.sendMessage(chat, { react: { text: '🔄', key: m.key } });

            // 1. Forzar actualización de metadatos de WhatsApp
            const metadata = await getCachedMetadata(sock, chat, true); // true for force refresh
            const participants = metadata?.participants || [];

            if (participants.length === 0) {
                throw new Error('No se pudieron obtener los participantes del grupo.');
            }

            // 2. Cosechar identidades (LID -> PN) de forma masiva
            await harvestIdentities(participants);

            // 3. Actualizar perfiles individuales con nombres de WhatsApp
            let updated = 0;
            for (const p of participants) {
                const jid = p.id || p.jid;
                const lid = p.lid;
                const name = p.notify || p.name || p.verifiedName; // pushName de WhatsApp

                if (jid && name) {
                    // Si el nombre es válido, lo inyectamos en la DB
                    updateUserStats(jid, false, name, lid, chat);
                    updated++;
                }
            }

            const content = `✅ Sincronización Completada\n\n👥 Usuarios procesados: ${participants.length}\n📝 Nombres actualizados: ${updated}\n\nLos nombres ahora aparecerán en lugar de los IDs en todos los comandos.`;
            const text = style.createCard('Sincronización', content, 'Bot Contact Sync');

            professionalResponse(sock, chat, text, [], { quoted: m });
            await sock.sendMessage(chat, { react: { text: '✅', key: m.key } });

        } catch (e) {
            logger.error(`[Sync Command Error]: ${e.message}`);
            professionalResponse(sock, chat, `❌ Error en el proceso de sincronización: ${e.message}`, [], { quoted: m });
        }
    }
};
