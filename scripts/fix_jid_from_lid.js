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

    // Obtener el jidMap de la tabla de configuración
    let jidMap = {};
    try {
        const settings = db.prepare(`SELECT value FROM settings WHERE key = 'jidMap'`).get();
        if (settings && settings.value) {
            jidMap = JSON.parse(settings.value);
            console.log(`📊 jidMap cargado con ${Object.keys(jidMap).length} mapeos`);
        } else {
            console.log('⚠️ No se encontró jidMap en settings');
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
    let errors = [];

    // Procesar cada usuario con JID en formato LID
    for (const user of usersWithLidJid) {
        const currentJid = user.jid;  // Ejemplo: 239182802845716@lid
        const lid = user.lid;          // También puede tener un LID en el campo lid

        // El LID es el número antes de @lid
        const lidNumber = currentJid.replace('@lid', '');

        // Buscar en jidMap - puede haber mapeos como:
        // "239182802845716@lid" -> "34643960022@s.whatsapp.net"
        // O si el LID está en el campo lid, buscar ahí

        let correctJid = null;

        // 1. Buscar directamente en jidMap con el JID actual
        if (jidMap[currentJid]) {
            correctJid = jidMap[currentJid];
        }

        // 2. Buscar con versión @s.whatsapp.net como clave
        if (!correctJid) {
            const altKey = lidNumber + '@s.whatsapp.net';
            if (jidMap[altKey]) {
                correctJid = jidMap[altKey];
            }
        }

        // 3. Si el usuario tiene un campo 'lid', buscar con ese valor
        if (!correctJid && lid) {
            if (jidMap[lid]) {
                correctJid = jidMap[lid];
            }
            // También probar con @s.whatsapp.net
            const lidOnly = lid.replace('@lid', '');
            if (jidMap[lidOnly + '@s.whatsapp.net']) {
                correctJid = jidMap[lidOnly + '@s.whatsapp.net'];
            }
        }

        // 4. Si tenemos el número LID, buscar cualquier mapeo que contenga ese número
        if (!correctJid) {
            for (const [key, value] of Object.entries(jidMap)) {
                if (key.includes(lidNumber) || (lid && key.includes(lid))) {
                    // Verificar que el valor sea un JID válido
                    if (value.includes('@s.whatsapp.net') && !value.includes('@lid')) {
                        correctJid = value;
                        break;
                    }
                }
            }
        }

        if (correctJid) {
            console.log(`\n🔄 Corrigiendo: ${user.name || 'Unknown'} (ID: ${user.countMsg})`);
            console.log(`   Antes: ${currentJid}`);
            console.log(`   Después: ${correctJid}`);

            // Verificar si ya existe un usuario con el JID correcto
            const existing = db.prepare(`SELECT jid, countMsg, name FROM users_v2 WHERE jid = ?`).get(correctJid);

            if (existing) {
                // Merge: preservar el que tiene más mensajes
                if (user.countMsg > existing.countMsg) {
                    // Copiar datos del usuario problemático al existente
                    db.prepare(`
                        UPDATE users_v2 
                        SET name = COALESCE(?, name),
                            countMsg = ?,
                            lid = COALESCE(?, lid)
                        WHERE jid = ?
                    `).run(user.name, user.countMsg, currentJid, correctJid);

                    // Eliminar el registro duplicado
                    db.prepare(`DELETE FROM users_v2 WHERE jid = ?`).run(currentJid);

                    console.log(`   ➕ Mergeado (este usuario tiene más mensajes: ${user.countMsg} vs ${existing.countMsg})`);
                } else {
                    // Eliminar el usuario problemático
                    db.prepare(`DELETE FROM users_v2 WHERE jid = ?`).run(currentJid);
                    console.log(`   ❌ Eliminado (usuario existente tiene más mensajes: ${existing.countMsg} vs ${user.countMsg})`);
                }
            } else {
                // Solo corregir el JID
                db.prepare(`UPDATE users_v2 SET jid = ? WHERE jid = ?`).run(correctJid, currentJid);
                console.log(`   ✓ JID corregido`);
            }

            corrected++;
        } else {
            // No se encontró en jidMap - puede que no tenga solución sin WhatsApp API
            const lidInfo = lid || user.lid || 'sin LID';
            errors.push(`No se pudo resolver: ${user.name || 'Unknown'} (${currentJid}) - LID: ${lidInfo}`);
        }
    }

    console.log(`\n📊 Resumen:`);
    console.log(`   - Usuarios corregidos: ${corrected}`);
    console.log(`   - Errores/Sin solución: ${errors.length}`);

    if (errors.length > 0 && errors.length <= 20) {
        console.log(`\n⚠️ Errores:`);
        errors.forEach(e => console.log(`   - ${e}`));
    } else if (errors.length > 20) {
        console.log(`\n⚠️ ${errors.length} usuarios no pudieron ser resueltos (no hay mapeo en jidMap)`);
    }

    db.close();

    if (corrected > 0) {
        console.log(`\n✅ Proceso completado. ${corrected} usuarios corregidos.`);
        console.log(`   Ejecuta node scripts/check_db_health.js para verificar.`);
    } else {
        console.log(`\nℹ️ No se corrigieron usuarios.`);
        if (errors.length > 0) {
            console.log(`   Los ${errors.length} usuarios no tienen mapeo en jidMap.`);
            console.log(`   Esto puede requerir resolución manual o esperar a que WhatsApp proporcione el JID correcto.`);
        }
    }
}

main();
