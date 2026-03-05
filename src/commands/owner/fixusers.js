const Database = require('better-sqlite3');
const path = require('path');
const { isSupremeOwner, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');
const logger = require('../../utils/logger');

module.exports = {
    name: 'fixusers',
    aliases: ['cleanusers', 'mapusers'],
    description: 'Limpia y mapea usuarios con LID === JID (solo Owner)',
    ownerOnly: true,
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant;

        // Verificar que sea Supreme Owner
        if (!isSupremeOwner(sender)) {
            return professionalResponse(sock, chat, '🔒 Solo el Supreme Owner puede usar este comando.', [sender], { quoted: m });
        }

        const subcommand = args[0]?.toLowerCase();

        try {
            const dbPath = path.join(process.cwd(), 'src', 'database', 'database.db');
            const db = new Database(dbPath);

            if (subcommand === 'analizar' || subcommand === 'check') {
                // ANALIZAR: Ver qué hay sin mapear
                const problematic = db.prepare(`
                    SELECT COUNT(*) as count 
                    FROM users_v2 
                    WHERE lid IS NOT NULL 
                    AND jid IS NOT NULL 
                    AND lid = jid
                `).get();

                const distribution = db.prepare(`
                    SELECT 
                        SUM(CASE WHEN lid IS NOT NULL THEN 1 ELSE 0 END) as con_lid,
                        SUM(CASE WHEN jid IS NOT NULL THEN 1 ELSE 0 END) as con_jid,
                        SUM(CASE WHEN lid IS NOT NULL AND jid IS NOT NULL THEN 1 ELSE 0 END) as con_ambos,
                        COUNT(*) as total
                    FROM users_v2
                `).get();

                const examples = db.prepare(`
                    SELECT id, lid, jid, name 
                    FROM users_v2 
                    WHERE lid IS NOT NULL 
                    AND jid IS NOT NULL 
                    AND lid = jid
                    LIMIT 5
                `).all();

                let text = `📊 *ANÁLISIS DE MAPEO DE USUARIOS*\n\n`;
                text += `⚠️ *Usuarios sin mapear:* ${problematic.count}\n`;
                text += `📈 *Total usuarios:* ${distribution.total}\n\n`;
                text += `*Distribución:*\n`;
                text += `  • Con LID: ${distribution.con_lid}\n`;
                text += `  • Con JID: ${distribution.con_jid}\n`;
                text += `  • Con ambos: ${distribution.con_ambos}\n\n`;
                
                if (examples.length > 0) {
                    text += `*Primeros 5 ejemplos:*\n`;
                    examples.forEach((u, i) => {
                        text += `${i + 1}. ${u.name || 'Sin nombre'} (${u.id})\n`;
                    });
                }

                text += `\n💡 Usa: *!fixusers limpiar* para arreglarlo`;

                db.close();
                return professionalResponse(sock, chat, text, [sender], { quoted: m });

            } else if (subcommand === 'limpiar' || subcommand === 'fix') {
                // LIMPIAR: Poner JID a NULL cuando LID === JID
                const before = db.prepare(`
                    SELECT COUNT(*) as count 
                    FROM users_v2 
                    WHERE lid IS NOT NULL 
                    AND jid IS NOT NULL 
                    AND lid = jid
                `).get();

                const updateStmt = db.prepare(`
                    UPDATE users_v2 
                    SET jid = NULL 
                    WHERE lid IS NOT NULL 
                    AND jid IS NOT NULL 
                    AND lid = jid
                `);

                const result = updateStmt.run();

                const after = db.prepare(`
                    SELECT COUNT(*) as count 
                    FROM users_v2 
                    WHERE lid IS NOT NULL 
                    AND jid IS NOT NULL 
                    AND lid = jid
                `).get();

                db.close();

                let text = `✅ *LIMPIEZA COMPLETADA*\n\n`;
                text += `🔄 Registros procesados: ${result.changes}\n`;
                text += `❌ Usuarios aún problemáticos: ${after.count}\n`;
                text += `✨ Estado: ${after.count === 0 ? 'PERFECTO ✅' : 'Aún hay '+ after.count + ' por revisar'}`;

                logger.info(`[fixusers] Limpieza ejecutada: ${result.changes} registros corregidos`);

                return professionalResponse(sock, chat, text, [sender], { quoted: m });

            } else {
                // AYUDA
                let text = `🛠️ *COMANDO DE MANTENIMIENTO DE USUARIOS*\n\n`;
                text += `*Usos:*\n`;
                text += `  • *!fixusers analizar* - Ver estado de mapeo\n`;
                text += `  • *!fixusers limpiar* - Reparar usuarios sin mapear\n\n`;
                text += `📌 Esto arregla casos donde LID === JID (identidades no mapeadas)`;

                db.close();
                return professionalResponse(sock, chat, text, [sender], { quoted: m });
            }

        } catch (e) {
            logger.error(`[fixusers] Error: ${e.message}`);
            return professionalResponse(sock, chat, `❌ Error: ${e.message}`, [sender], { quoted: m });
        }
    }
};
