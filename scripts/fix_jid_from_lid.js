/**
 * Script para corregir usuarios con JID en formato LID
 * Busca usuarios donde el JID termina en @lid (no @s.whatsapp.net)
 * Usa la base de datos SQLite
 */

const Database = require('better-sqlite3');

function main() {
    console.log('🔧 Iniciando corrección de usuarios con JID en formato LID...\n');

    const dbPath = './src/database/database.db';
    const db = new Database(dbPath);

    // Obtener usuarios con JID que termina en @lid (formato incorrecto)
    const usersWithLidJid = db.prepare(`
        SELECT jid, lid, name, countMsg FROM users_v2 
        WHERE jid LIKE '%@lid'
    `).all();

    console.log(`📊 Usuarios con JID en formato LID (@lid): ${usersWithLidJid.length}`);

    // Obtener el jidMap de la tabla data
    let jidMap = {};
    try {
        const rowMap = db.prepare(`SELECT content FROM data WHERE section = ?`).get('jidMap');
        if (rowMap && rowMap.content) {
            jidMap = JSON.parse(rowMap.content);
            console.log(`📊 jidMap cargado con ${Object.keys(jidMap).length} mapeos`);
        } else {
            console.log('⚠️ No se encontró jidMap en la tabla data');
        }
    } catch (e) {
        console.log('⚠️ Error al cargar jidMap:', e.message);
    }

    if (usersWithLidJid.length === 0) {
        console.log('\n✅ No hay usuarios con JID en formato LID para corregir.');
        db.close();
        return;
    }

    let corrected = 0;
    let deleted = 0;
    let skipped = 0;

    // Procesar cada usuario con JID en formato LID
    for (const user of usersWithLidJid) {
        const currentJid = user.jid;
        const lidNumber = currentJid.replace('@lid', '');

        // Buscar en jidMap
        let correctJid = null;

        // 1. Buscar directamente en jidMap
        if (jidMap[currentJid]) {
            correctJid = jidMap[currentJid];
        }

        // 2. Buscar con número limpio
        if (!correctJid) {
            const altKey = lidNumber + '@s.whatsapp.net';
            if (jidMap[altKey]) {
                correctJid = jidMap[altKey];
            }
        }

        // 3. Buscar inverso en jidMap
        if (!correctJid) {
            for (const [key, value] of Object.entries(jidMap)) {
                if (key.includes(lidNumber) && value.includes('@s.whatsapp.net')) {
                    correctJid = value;
                    break;
                }
            }
        }

        if (correctJid) {
            console.log(`\n🔄 Corrigiendo: ${user.name || 'Unknown'}`);
            console.log(`   Antes: ${currentJid}`);
            console.log(`   Después: ${correctJid}`);

            // Verificar si ya existe un usuario con el JID correcto
            const existing = db.prepare(`SELECT jid, countMsg, lid FROM users_v2 WHERE jid = ?`).get(correctJid);

            if (existing) {
                // Merge: preservar el que tiene más mensajes
                if (user.countMsg > existing.countMsg) {
                    // Copiar datos al usuario existente
                    db.prepare(`
                        UPDATE users_v2 
                        SET name = COALESCE(?, name), countMsg = ?
                        WHERE jid = ?
                    `).run(user.name, user.countMsg, correctJid);

                    // Eliminar el usuario problemático (el que tiene @lid)
                    db.prepare(`DELETE FROM users_v2 WHERE jid = ?`).run(currentJid);
                    console.log(`   ➕ Mergeado con existente (mayor countMsg: ${user.countMsg} vs ${existing.countMsg})`);
                } else {
                    // Eliminar el usuario problemático
                    db.prepare(`DELETE FROM users_v2 WHERE jid = ?`).run(currentJid);
                    console.log(`   ❌ Eliminado (existente tiene más mensajes: ${existing.countMsg} vs ${user.countMsg})`);
                }
            } else {
                // Solo corregir el JID - NO tocar el campo lid para evitar unique constraint
                db.prepare(`UPDATE users_v2 SET jid = ? WHERE jid = ?`).run(correctJid, currentJid);
                console.log(`   ✓ JID corregido`);
            }
            corrected++;
        } else {
            // No se encontró en jidMap - eliminar el usuario inválido
            console.log(`\n⚠️ Sin mapeo para: ${user.name || 'Unknown'} (${currentJid})`);
            console.log(`   Eliminando usuario con JID inválido...`);

            db.prepare(`DELETE FROM users_v2 WHERE jid = ?`).run(currentJid);
            deleted++;
            console.log(`   ✓ Eliminado`);
        }
    }

    console.log(`\n📊 Resumen:`);
    console.log(`   - Usuarios corregidos: ${corrected}`);
    console.log(`   - Usuarios eliminados (sin solución): ${deleted}`);
    console.log(`   - Omitidos: ${skipped}`);

    db.close();

    if (corrected > 0 || deleted > 0) {
        console.log(`\n✅ Proceso completado.`);
        console.log(`   Ejecuta node scripts/check_db_health.js para verificar.`);
    } else {
        console.log(`\n⚠️ No se pudo realizar ninguna corrección.`);
    }
}

main();
