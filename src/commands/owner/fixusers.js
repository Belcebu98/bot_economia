const Database = require('better-sqlite3');
const path = require('path');
const { isSupremeOwner, professionalResponse } = require('../../utils/group');
const { resolveJid, getCleanNumber } = require('../../utils/resolver');
const style = require('../../utils/style');
const logger = require('../../utils/logger');

module.exports = {
    name: 'fixusers',
    aliases: ['cleanusers', 'mapusers', 'mapjid'],
    description: 'Mapea usuarios LID a JID usando jidMap (solo Owner)',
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
                // ANALIZAR: Ver qué hay sin JID
                const sinJid = db.prepare(`
                    SELECT COUNT(*) as count 
                    FROM users_v2 
                    WHERE jid IS NULL OR jid = ''
                `).get();

                const soloLid = db.prepare(`
                    SELECT COUNT(*) as count 
                    FROM users_v2 
                    WHERE lid IS NOT NULL 
                    AND (jid IS NULL OR jid = '')
                `).get();

                const examples = db.prepare(`
                    SELECT id, lid, jid, name 
                    FROM users_v2 
                    WHERE jid IS NULL OR jid = ''
                    LIMIT 10
                `).all();

                let text = `📊 *ANÁLISIS DE MAPEO JID*\n\n`;
                text += `⚠️  Usuarios sin JID: ${sinJid.count}\n`;
                text += `🗺️  Usuarios solo con LID: ${soloLid.count}\n\n`;
                
                if (examples.length > 0) {
                    text += `*Primeros 10 sin JID:*\n`;
                    examples.forEach((u, i) => {
                        const jidStatus = u.jid ? '✅' : '❌';
                        const lidStatus = u.lid ? '✅' : '❌';
                        text += `${i + 1}. ${u.name || u.id} | LID ${lidStatus} | JID ${jidStatus}\n`;
                    });
                }

                text += `\n💡 Usa: *!fixusers mapear* para arreglarlo`;

                db.close();
                return professionalResponse(sock, chat, text, [sender], { quoted: m });

            } else if (subcommand === 'mapear' || subcommand === 'fix') {
                // MAPEAR: Resolver LIDs a JIDs usando jidMap
                await sock.sendMessage(chat, { react: { text: '⏳', key: m.key } });

                const jidMap = global.db?.jidMap || {};
                
                // Obtener todos los usuarios sin JID pero con LID
                const toFix = db.prepare(`
                    SELECT id, lid, jid, name 
                    FROM users_v2 
                    WHERE lid IS NOT NULL 
                    AND (jid IS NULL OR jid = '')
                `).all();

                let mapped = 0;
                let noResolved = 0;
                const updateStmt = db.prepare(`
                    UPDATE users_v2 
                    SET jid = ? 
                    WHERE id = ?
                `);

                for (const user of toFix) {
                    let resolvedJid = null;

                    // 1. Intentar resolver desde jidMap
                    if (user.lid && jidMap[user.lid]) {
                        resolvedJid = jidMap[user.lid];
                        mapped++;
                    }
                    // 2. Si es un número limpio, formar el JID
                    else if (user.id && user.id.length >= 7) {
                        resolvedJid = user.id.includes('@') ? user.id : `${user.id}@s.whatsapp.net`;
                        mapped++;
                    }
                    // 3. Si tiene LID, intentar extraer el número
                    else if (user.lid && user.lid.includes('@lid')) {
                        const clean = getCleanNumber(user.lid);
                        if (clean.length >= 7) {
                            resolvedJid = `${clean}@s.whatsapp.net`;
                            mapped++;
                        }
                    }

                    if (resolvedJid) {
                        updateStmt.run(resolvedJid, user.id);
                        logger.info(`[fixusers] Mapeado ${user.id} -> ${resolvedJid}`);
                    } else {
                        noResolved++;
                    }
                }

                db.close();

                let text = `✅ *MAPEO COMPLETADO*\n\n`;
                text += `🔄 Usuarios mapeados: ${mapped}\n`;
                text += `❌ No pudieron resolverse: ${noResolved}\n`;
                text += `✨ Estado: ${noResolved === 0 ? '✅ TODOS MAPEADOS' : '⚠️  '+ noResolved + ' pendientes'}`;

                await sock.sendMessage(chat, { react: { text: '✅', key: m.key } });
                logger.info(`[fixusers] Mapeo: ${mapped} usuarios arreglados, ${noResolved} sin resolver`);

                return professionalResponse(sock, chat, text, [sender], { quoted: m });

            } else if (subcommand === 'stats') {
                // ESTADÍSTICAS
                const dist = db.prepare(`
                    SELECT 
                        SUM(CASE WHEN jid IS NOT NULL AND jid != '' THEN 1 ELSE 0 END) as con_jid,
                        SUM(CASE WHEN jid IS NULL OR jid = '' THEN 1 ELSE 0 END) as sin_jid,
                        SUM(CASE WHEN lid IS NOT NULL THEN 1 ELSE 0 END) as con_lid,
                        COUNT(*) as total
                    FROM users_v2
                `).get();

                db.close();

                let text = `📈 *ESTADÍSTICAS DE MAPEO*\n\n`;
                text += `Total usuarios: ${dist.total}\n`;
                text += `✅ Con JID: ${dist.con_jid}\n`;
                text += `❌ Sin JID: ${dist.sin_jid}\n`;
                text += `🗺️  Con LID: ${dist.con_lid}\n\n`;
                text += `Progress: ${Math.round((dist.con_jid / dist.total) * 100)}% completado`;

                return professionalResponse(sock, chat, text, [sender], { quoted: m });

            } else {
                // AYUDA
                let text = `🛠️ *COMANDO DE MAPEO JID*\n\n`;
                text += `*Usos:*\n`;
                text += `  • *!fixusers analizar* - Ver usuarios sin JID\n`;
                text += `  • *!fixusers mapear* - Mapear LID → JID\n`;
                text += `  • *!fixusers stats* - Ver estadísticas\n\n`;
                text += `📌 Esto resuelve usuarios LID a su verdadero JID (@s.whatsapp.net)`;

                return professionalResponse(sock, chat, text, [sender], { quoted: m });
            }

        } catch (e) {
            logger.error(`[fixusers] Error: ${e.message}`);
            return professionalResponse(sock, chat, `❌ Error: ${e.message}`, [sender], { quoted: m });
        }
    }
};
