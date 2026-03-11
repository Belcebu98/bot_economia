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

    // Obtener el jidMap de la tabla data (no settings)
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
    let errors = [];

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

        // 3. Buscar inverso en jidMap (buscar si algún LID mapea a este)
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
            const existing = db.prepare(`SELECT jid, countMsg FROM users_v2 WHERE jid = ?`).get(correctJid);

            if (existing) {
                if (user.countMsg > existing.countMsg) {
                    // Copiar datos y eliminar duplicado
                    db.prepare(`
                        UPDATE users_v2 
                        SET name = COALESCE(?, name), countMsg = ?, lid = COALESCE(?, lid)
                        WHERE jid = ?
                    `).run(user.name, user.countMsg, currentJid, correctJid);
                    db.prepare(`DELETE FROM users_v2 WHERE jid = ?`).run(currentJid);
                    console.log(`   ➕ Mergeado con existente (mayor countMsg)`);
                } else {
                    db.prepare(`DELETE FROM users_v2 WHERE jid = ?`).run(currentJid);
                    console.log(`   ❌ Eliminado (existente tiene más mensajes)`);
                }
            } else {
                db.prepare(`UPDATE users_v2 SET jid = ? WHERE jid = ?`).run(correctJid, currentJid);
                console.log(`   ✓ JID corregido`);
            }
            corrected++;
        } else {
            // No se encontró en jidMap - opción: eliminar el usuario inválido
            // ya que no se puede resolver sin el mapeo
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

    db.close();

    if (corrected > 0 || deleted > 0) {
        console.log(`\n✅ Proceso completado.`);
        console.log(`   Ejecuta node scripts/check_db_health.js para verificar.`);
    } else {
        console.log(`\n⚠️ No se pudo realizar ninguna corrección.`);
    }
}

main();
