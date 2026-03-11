/**
 * Script para corregir usuarios con JID en formato LID
 * Este script busca usuarios donde el JID es un número largo (formato LID)
 * y lo corrige usando el jidMap si existe un mapeo válido
 */

const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, '..', 'src', 'database', 'json', 'users.json');

function loadDatabase() {
    try {
        const data = fs.readFileSync(DB_PATH, 'utf8');
        return JSON.parse(data);
    } catch (err) {
        console.error('❌ Error al cargar la base de datos:', err.message);
        process.exit(1);
    }
}

function saveDatabase(db) {
    try {
        fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
        console.log('✅ Base de datos guardada');
    } catch (err) {
        console.error('❌ Error al guardar la base de datos:', err.message);
        process.exit(1);
    }
}

/**
 * Detecta si un JID es un LID (número largo que parece LID)
 * Los LID tienen más de 11 dígitos typically
 */
function isLidFormat(jid) {
    if (!jid || !jid.includes('@s.whatsapp.net')) return false;
    const number = jid.split('@')[0];
    // Los LID typically tienen más de 11 dígitos
    // Los números de teléfono españoles tienen 11-12 dígitos (34 + 9)
    return number.length > 11;
}

/**
 * Intenta resolver el JID correcto usando el jidMap
 */
function resolveJid(jid, jidMap) {
    if (!jid) return null;

    // Si ya es un JID válido (número de teléfono), devolverlo
    if (!isLidFormat(jid)) return jid;

    // Buscar en jidMap si hay un mapeo
    // Primero probar con el JID tal cual
    if (jidMap && jidMap[jid]) {
        const mapped = jidMap[jid];
        // Verificar que el mapeo no sea también un LID
        if (!isLidFormat(mapped)) {
            return mapped;
        }
    }

    // Probar con formato @lid
    const lidVersion = jid.replace('@s.whatsapp.net', '@lid');
    if (jidMap && jidMap[lidVersion]) {
        const mapped = jidMap[lidVersion];
        if (!isLidFormat(mapped)) {
            return mapped;
        }
    }

    return null;
}

function main() {
    console.log('🔧 Iniciando corrección de usuarios con JID en formato LID...\n');

    const db = loadDatabase();
    const users = db.users || {};
    const jidMap = db.jidMap || {};

    let correctedCount = 0;
    let fixedJids = [];
    let errors = [];

    // Procesar cada usuario
    for (const [key, user] of Object.entries(users)) {
        let needsSave = false;

        // Verificar si el JID es un LID
        if (user.jid && isLidFormat(user.jid)) {
            const correctJid = resolveJid(user.jid, jidMap);

            if (correctJid) {
                console.log(`🔄 Corrigiendo JID para ${user.name || 'Unknown'}:`);
                console.log(`   Antes: ${user.jid}`);
                console.log(`   Después: ${correctJid}`);

                // Verificar si ya existe un usuario con el JID correcto
                if (users[correctJid]) {
                    // Mergear datos - preservar el que tiene más mensajes
                    const existingUser = users[correctJid];
                    if (user.countMsg > existingUser.countMsg) {
                        // Copiar datos del usuario actual al correcto
                        Object.assign(existingUser, user);
                        existingUser.jid = correctJid;
                    }
                    // Eliminar el usuario con JID incorrecto
                    delete users[key];
                    console.log(`   ➕ Mergeado con usuario existente`);
                } else {
                    // Solo corregir el JID
                    user.jid = correctJid;
                    // Renombrar la clave
                    delete users[key];
                    users[correctJid] = user;
                    console.log(`   ✓ JID corregido`);
                }

                correctedCount++;
                needsSave = true;
            } else {
                errors.push(`No se pudo resolver JID para ${user.name}: ${user.jid}`);
                console.log(`⚠️ No se pudo resolver JID para ${user.name}: ${user.jid}`);
            }
        }
    }

    console.log(`\n📊 Resumen:`);
    console.log(`   - Usuarios corregidos: ${correctedCount}`);
    console.log(`   - Errores: ${errors.length}`);

    if (errors.length > 0) {
        console.log(`\n⚠️ Errores:`);
        errors.forEach(e => console.log(`   - ${e}`));
    }

    if (correctedCount > 0) {
        saveDatabase(db);
        console.log(`\n✅ Proceso completado. ${correctedCount} usuarios corregidos.`);
    } else {
        console.log(`\nℹ️ No se encontró ningún usuario con JID en formato LID que corregir.`);
    }
}

main();
