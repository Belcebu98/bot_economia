/**
 * Script para corregir usuarios con JID en formato LID
 * Usa la base de datos SQLite
 */

const Database = require('better-sqlite3');

function main() {
    console.log('🔧 Iniciando corrección de usuarios con JID en formato LID...\n');

    const dbPath = './src/database/database.db';
    const db = new Database(dbPath);

    // Obtener usuarios con JID en formato LID (número largo que parece LID)
    // JIDs válidos tienen números de teléfono (11-12 dígitos para España)
    // Los LID tienen números más largos (15-18 dígitos)
    const usersWithLidJid = db.prepare(`
    SELECT jid, lid, name FROM users_v2 
    WHERE jid LIKE '%@s.whatsapp.net'
  `).all();

    // Filtrar los que tienen JID con más de 12 dígitos (formato LID)
    const lidPattern = usersWithLidJid.filter(u => {
        const number = u.jid.split('@')[0];
        return number.length > 12;
    });

    console.log(`📊 Usuarios con JID en formato LID (número > 12 dígitos): ${lidPattern.length}`);

    // Obtener el jidMap de la tabla de configuración
    let jidMap = {};
    try {
        const settings = db.prepare(`SELECT value FROM settings WHERE key = 'jidMap'`).get();
        if (settings && settings.value) {
            jidMap = JSON.parse(settings.value);
            console.log(`📊 jidMap cargado con ${Object.keys(jidMap).length} mapeos`);
        }
    } catch (e) {
        console.log('⚠️ No se pudo cargar jidMap de settings');
    }

    let corrected = 0;
    let errors = [];

    // Procesar cada usuario problemático
    for (const user of lidPattern) {
        const currentJid = user.jid;
        const lidVersion = currentJid.replace('@s.whatsapp.net', '@lid');

        // Buscar en jidMap
        let correctJid = null;

        // 1. Buscar con el JID tal cual
        if (jidMap[currentJid]) {
            const mapped = jidMap[currentJid];
            const number = mapped.split('@')[0];
            if (number.length <= 12) {
                correctJid = mapped;
            }
        }

        // 2. Buscar con la versión @lid
        if (!correctJid && jidMap[lidVersion]) {
            const mapped = jidMap[lidVersion];
            const number = mapped.split('@')[0];
            if (number.length <= 12) {
                correctJid = mapped;
            }
        }

        if (correctJid) {
            console.log(`🔄 Corrigiendo: ${user.name || 'Unknown'}`);
            console.log(`   Antes: ${currentJid}`);
            console.log(`   Después: ${correctJid}`);

            // Verificar si ya existe un usuario con el JID correcto
            const existing = db.prepare(`SELECT jid, countMsg FROM users_v2 WHERE jid = ?`).get(correctJid);

            if (existing) {
                // Merge: preservar el que tiene más mensajes
                if (user.countMsg > existing.countMsg) {
                    db.prepare(`
            UPDATE users_v2 SET jid = ?, lid = COALESCE(?, lid)
            WHERE jid = ?
          `).run(correctJid, user.lid, currentJid);
                    console.log(`   ➕ Mergeado con usuario existente (mayor countMsg)`);
                } else {
                    // Eliminar el usuario duplicado
                    db.prepare(`DELETE FROM users_v2 WHERE jid = ?`).run(currentJid);
                    console.log(`   ❌ Eliminado (usuario existente tiene más mensajes)`);
                }
            } else {
                // Solo corregir el JID
                db.prepare(`UPDATE users_v2 SET jid = ? WHERE jid = ?`).run(correctJid, currentJid);
                console.log(`   ✓ JID corregido`);
            }

            corrected++;
        } else {
            errors.push(`No se pudo resolver: ${user.name} (${currentJid})`);
        }
    }

    console.log(`\n📊 Resumen:`);
    console.log(`   - Usuarios corregidos: ${corrected}`);
    console.log(`   - Errores: ${errors.length}`);

    if (errors.length > 0) {
        console.log(`\n⚠️ Errores:`);
        errors.forEach(e => console.log(`   - ${e}`));
    }

    db.close();

    if (corrected > 0) {
        console.log(`\n✅ Proceso completado. ${corrected} usuarios corregidos.`);
        console.log(`   Ejecuta node scripts/check_db_health.js para verificar.`);
    } else {
        console.log(`\nℹ️ No se encontró ningún usuario con JID en formato LID que corregir.`);
    }
}

main();
