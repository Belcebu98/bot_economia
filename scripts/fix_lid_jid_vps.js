/**
 * Script para corregir usuarios con JID en formato LID
 * Ejecutar en el VPS: node scripts/fix_lid_jid_vps.js
 * 
 * Este script:
 * 1. Busca usuarios con jid = xxx@lid
 * 2. Usa el jidMap para encontrar el JID real
 * 3. Corrige o mergea los usuarios
 */

const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const DB_PATH = process.argv[2] || './src/database/database.db';

function main() {
    console.log('=== CORRECCION DE USUARIOS CON JID EN FORMATO LID ===\n');
    console.log('Base de datos:', DB_PATH);

    if (!fs.existsSync(DB_PATH)) {
        console.error('ERROR: No se encontró la base de datos');
        process.exit(1);
    }

    // Crear backup
    const backupPath = DB_PATH + '.backup_' + Date.now();
    console.log('Creando backup...');
    fs.copyFileSync(DB_PATH, backupPath);
    console.log('Backup creado:', backupPath);

    const db = new Database(DB_PATH);

    // Cargar jidMap
    console.log('\nCargando jidMap...');
    let jidMap = {};
    try {
        const jidMapData = db.prepare("SELECT content FROM data WHERE section = 'jidMap'").get();
        if (jidMapData && jidMapData.content) {
            jidMap = JSON.parse(jidMapData.content);
            console.log('Entradas en jidMap:', Object.keys(jidMap).length);
        }
    } catch (e) {
        console.log('No se pudo cargar jidMap:', e.message);
    }

    // Buscar usuarios con JID en formato LID
    console.log('\nBuscando usuarios con JID en formato LID...');
    const lidUsers = db.prepare(`
        SELECT jid, lid, name, countMsg, wallet, bank, gems
        FROM users_v2 
        WHERE jid LIKE '%@lid'
    `).all();

    console.log('Usuarios encontrados:', lidUsers.length);

    if (lidUsers.length === 0) {
        console.log('No hay usuarios que corregir.');
        db.close();
        process.exit(0);
    }

    let fixed = 0;
    let merged = 0;
    let errors = 0;

    // Procesar cada usuario
    for (const user of lidUsers) {
        const lid = user.jid;
        const realJid = jidMap[lid];

        if (!realJid) {
            console.log(`  ⚠️ Sin mapeo para: ${lid}`);
            continue;
        }

        // Verificar si existe usuario con el JID real
        const existingUser = db.prepare(`
            SELECT jid, lid, name, countMsg, wallet, bank, gems
            FROM users_v2 
            WHERE jid = ?
        `).get(realJid);

        if (existingUser) {
            // Merge - conservar el que tiene más mensajes
            console.log(`  🔄 Merge: ${lid} -> ${realJid}`);
            console.log(`     LID msgs: ${user.countMsg}, Real msgs: ${existingUser.countMsg}`);

            try {
                const transaction = db.transaction(() => {
                    // Actualizar economy del usuario real
                    const wallet = (user.wallet || 0) + (existingUser.wallet || 0);
                    const bank = (user.bank || 0) + (existingUser.bank || 0);
                    const gems = (user.gems || 0) + (existingUser.gems || 0);

                    if (user.countMsg >= existingUser.countMsg) {
                        // Usuario LID tiene más mensajes - actualizar nombre
                        db.prepare(`UPDATE users_v2 SET name = ? WHERE jid = ?`).run(user.name, realJid);
                    }

                    // Sumar economy
                    db.prepare(`
                        UPDATE users_v2 
                        SET wallet = ?, bank = ?, gems = ?,
                            countMsg = countMsg + ?,
                            lid = COALESCE(?, lid)
                        WHERE jid = ?
                    `).run(
                        wallet, bank, gems,
                        user.countMsg || 0,
                        user.lid,
                        realJid
                    );

                    // Eliminar usuario LID
                    db.prepare(`DELETE FROM users_v2 WHERE jid = ?`).run(lid);
                });

                transaction();
                merged++;
            } catch (e) {
                console.log(`     ❌ Error en merge: ${e.message}`);
                errors++;
            }
        } else {
            // Solo corregir - actualizar JID
            console.log(`  ✅ Corrigiendo: ${lid} -> ${realJid}`);

            try {
                db.prepare(`
                    UPDATE users_v2 
                    SET jid = ?, lid = COALESCE(?, lid)
                    WHERE jid = ?
                `).run(realJid, user.lid, lid);
                fixed++;
            } catch (e) {
                console.log(`     ❌ Error: ${e.message}`);
                errors++;
            }
        }
    }

    console.log('\n=== RESULTADO ===');
    console.log(`Corregidos: ${fixed}`);
    console.log(`Mergedos: ${merged}`);
    console.log(`Errores: ${errors}`);

    // Verificar resultado
    const remaining = db.prepare("SELECT COUNT(*) as count FROM users_v2 WHERE jid LIKE '%@lid'").get();
    console.log(`\nRestantes con JID LID: ${remaining.count}`);

    if (remaining.count === 0) {
        console.log('✅ Todos los usuarios han sido corregidos.');
    } else {
        console.log('⚠️ Algunos usuarios no pudieron ser corregidos.');
    }

    db.close();
    console.log('\nProceso completado.');
}

if (require.main === module) {
    main();
}

module.exports = { main };
