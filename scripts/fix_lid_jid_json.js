/**
 * Script para corregir usuarios con JID en formato LID usando jidMap
 * 
 * PROBLEMA: Usuarios tienen jid = xxx@lid en lugar de xxx@s.whatsapp.net
 * Esto ocurre cuando se almacenó el LID como JID porque no había mapeo aún
 * 
 * SOLUCIÓN: 
 * 1. Para cada usuario con JID en formato LID:
 *    - Buscar en jidMap el JID real correspondiente
 *    - Si existe un usuario con ese JID real, hacer merge (conservar el que tiene más mensajes)
 *    - Si no existe, actualizar el JID directamente
 * 
 * USO: node scripts/fix_lid_jid_json.js
 */

const fs = require('fs');
const path = require('path');

const DB_PATH = './database.json';

function main() {
    console.log('=== CORRECCION DE USUARIOS CON JID EN FORMATO LID (JSON) ===\n');

    // Cargar la base de datos
    if (!fs.existsSync(DB_PATH)) {
        console.error('ERROR: No se encontró la base de datos en:', DB_PATH);
        process.exit(1);
    }

    const db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    const users = db.users || {};
    const jidMap = db.jidMap || {};

    console.log(`Total de usuarios: ${Object.keys(users).length}`);
    console.log(`Entradas en jidMap: ${Object.keys(jidMap).length}\n`);

    // Paso 1: Encontrar usuarios con JID en formato LID
    const lidUsers = [];
    for (const [userId, userData] of Object.entries(users)) {
        if (userId.endsWith('@lid')) {
            lidUsers.push({ id: userId, ...userData });
        }
    }

    console.log(`Usuarios con JID en formato LID: ${lidUsers.length}`);

    if (lidUsers.length === 0) {
        console.log('No hay usuarios que corregir.');
        process.exit(0);
    }

    // Paso 2: Corregir cada usuario
    let fixed = 0;
    let merged = 0;
    const toDelete = [];

    for (const lidUser of lidUsers) {
        const lid = lidUser.id;
        const realJid = jidMap[lid];

        if (!realJid) {
            console.log(`  ⚠️ Sin mapeo para: ${lid}`);
            continue;
        }

        const realUserId = realJid;
        const realUser = users[realUserId];

        if (realUser) {
            // Existe usuario con el JID real - hacer merge
            console.log(`  🔄 Merge: ${lid} -> ${realUserId}`);
            console.log(`     LID user msgs: ${lidUser.countMsg || 0}, Real user msgs: ${realUser.countMsg || 0}`);

            // Conservar el que tiene más mensajes
            if ((lidUser.countMsg || 0) > (realUser.countMsg || 0)) {
                // Copiar datos del usuario LID al usuario real
                realUser.name = lidUser.name || realUser.name;
                realUser.limit = lidUser.limit ?? realUser.limit;
                realUser.warn = lidUser.warn ?? realUser.warn;
                realUser.ban = lidUser.ban ?? realUser.ban;

                // Mergear economía
                if (lidUser.economy) {
                    if (!realUser.economy) realUser.economy = {};
                    if (lidUser.economy.wallet) realUser.economy.wallet = (realUser.economy.wallet || 0) + lidUser.economy.wallet;
                    if (lidUser.economy.bank) realUser.economy.bank = (realUser.economy.bank || 0) + lidUser.economy.bank;
                    if (lidUser.economy.gems) realUser.economy.gems = (realUser.economy.gems || 0) + lidUser.economy.gems;
                }

                // Mergear cooldowns
                if (lidUser.cooldowns) {
                    if (!realUser.cooldowns) realUser.cooldowns = {};
                    Object.assign(realUser.cooldowns, lidUser.cooldowns);
                }

                // Actualizar lastMsg si es más reciente
                if (lidUser.lastMsg > realUser.lastMsg) {
                    realUser.lastMsg = lidUser.lastMsg;
                }

                // IMPORTANTE: Conservar el LID del usuario que tenía más mensajes
                // ya que es el más activo
                if (lidUser.lid) {
                    realUser.lid = lidUser.lid;
                }
            } else {
                // El usuario real tiene más mensajes, actualizar solo lo necesario
                if (lidUser.name && !realUser.name) realUser.name = lidUser.name;
                if (lidUser.economy) {
                    if (!realUser.economy) realUser.economy = {};
                    if (lidUser.economy.wallet) realUser.economy.wallet = (realUser.economy.wallet || 0) + lidUser.economy.wallet;
                    if (lidUser.economy.bank) realUser.economy.bank = (realUser.economy.bank || 0) + lidUser.economy.bank;
                    if (lidUser.economy.gems) realUser.economy.gems = (realUser.economy.gems || 0) + lidUser.economy.gems;
                }
            }

            toDelete.push(lid);
            merged++;
        } else {
            // No existe usuario con el JID real - simplemente renombrar la key
            console.log(`  ✅ Corrigiendo: ${lid} -> ${realUserId}`);

            // Crear nueva entrada con el JID correcto
            users[realUserId] = {
                ...lidUser,
                jid: realUserId
            };

            toDelete.push(lid);
            fixed++;
        }
    }

    // Eliminar usuarios LID duplicados
    for (const lid of toDelete) {
        delete users[lid];
    }

    // Guardar cambios
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));

    console.log(`\n=== RESULTADO ===`);
    console.log(`Corregidos directamente: ${fixed}`);
    console.log(`Mergedos: ${merged}`);
    console.log(`Total procesados: ${fixed + merged}`);
    console.log(`\n✅ Base de datos actualizada.`);
}

if (require.main === module) {
    main();
}

module.exports = { main };
