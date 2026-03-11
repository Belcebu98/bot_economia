/**
 * Script para vincular LID a usuarios que tienen JID pero no tienen LID
 * 
 * PROBLEMA: Un usuario tiene:
 * - Perfil A: jid=346xxxxx@s.whatsapp.net, lid=NULL (creó perfil con número)
 * - Perfil B: jid=NULL, lid=100xxx@lid (el LID real del usuario)
 * 
 * SOLUCIÓN: Buscar el LID que corresponde al número y actualizar el perfil principal
 */

const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

function main() {
    const dbPath = './src/database/database.db';
    const backupDir = './src/database/backups';

    console.log('=== VINCULAR LID A USUARIOS ===\n');

    if (!fs.existsSync(dbPath)) {
        console.error('ERROR: No se encontró la base de datos en:', dbPath);
        process.exit(1);
    }

    // Crear backup
    const timestamp = Date.now();
    const backupPath = path.join(backupDir, `users_before_lid_fix_${timestamp}.db`);

    console.log('Creando backup...');
    if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir, { recursive: true });
    }
    fs.copyFileSync(dbPath, backupPath);
    console.log('Backup creado:', backupPath);

    const db = new Database(dbPath);

    // 1. Buscar usuarios que tienen jid (número@s.whatsapp.net) pero NO tienen lid
    const usersWithoutLid = db.prepare(`
        SELECT jid, lid, name, wallet, bank 
        FROM users_v2 
        WHERE jid IS NOT NULL AND jid != '' AND (lid IS NULL OR lid = '')
    `).all();

    console.log(`\nUsuarios con jid pero sin lid: ${usersWithoutLid.length}`);

    let fixed = 0;
    let notFound = 0;

    try {
        for (const user of usersWithoutLid) {
            // Extraer el número del jid
            const num = user.jid.split('@')[0];

            // Buscar un perfil que tenga ese número en el LID
            // IMPORTANTE: El LID es del formato numero@lid, no numero@s.whatsapp.net
            const lidProfile = db.prepare(`
                SELECT jid, lid, name, wallet, bank 
                FROM users_v2 
                WHERE lid LIKE ?
            `).get(`%${num}@lid`);

            if (lidProfile) {
                console.log(`\n📌 Vinculando:`);
                console.log(`   Perfil principal: jid=${user.jid}, wallet=${user.wallet}`);
                console.log(`   LID encontrado: lid=${lidProfile.lid}, wallet=${lidProfile.wallet}`);

                // Si el perfil con LID tiene dinero, transferírselo al perfil principal
                if (lidProfile.wallet > 0 || lidProfile.bank > 0) {
                    const newWallet = (user.wallet || 0) + (lidProfile.wallet || 0);
                    const newBank = (user.bank || 0) + (lidProfile.bank || 0);
                    const newGems = (user.gems || 0) + (lidProfile.gems || 0);

                    // Actualizar perfil principal con el dinero combinado
                    // IMPORTANTE: Mantener el JID original (número@s.whatsapp.net), NO reemplazar con LID
                    db.prepare(`
                        UPDATE users_v2 
                        SET wallet = ?, bank = ?, gems = ?, lid = ?
                        WHERE jid = ?
                    `).run(newWallet, newBank, newGems, lidProfile.lid, user.jid);

                    // NO eliminar el perfil del LID - en su lugar, actualizar su JID al JID correcto
                    // Esto evita duplicados y mantiene los datos vinculados
                    db.prepare(`
                        UPDATE users_v2 
                        SET jid = ?
                        WHERE lid = ?
                    `).run(user.jid, lidProfile.lid);

                    console.log(`   ➜ Transferido: wallet=${newWallet}, bank=${newBank}, gems=${newGems}, lid=${lidProfile.lid}`);
                } else {
                    // Solo actualizar el LID del perfil principal
                    // NO eliminar el perfil vacío del LID - actualizar su JID para evitar duplicados
                    db.prepare(`
                        UPDATE users_v2 
                        SET lid = ?
                        WHERE jid = ?
                    `).run(lidProfile.lid, user.jid);

                    // Actualizar el JID del perfil del LID para que apunte al JID correcto
                    db.prepare(`
                        UPDATE users_v2 
                        SET jid = ?
                        WHERE lid = ?
                    `).run(user.jid, lidProfile.lid);

                    console.log(`   ➜ Vinculado lid=${lidProfile.lid}`);
                }

                fixed++;
            } else {
                notFound++;
                console.log(`\n⚠️ No se encontró LID para: ${user.jid}`);
            }
        }

        console.log(`\n=== RESULTADO ===`);
        console.log(`Vinculados: ${fixed}`);
        console.log(`No encontrados: ${notFound}`);

    } catch (e) {
        console.error('\n❌ Error:', e.message);
    } finally {
        db.close();
    }
}

if (require.main === module) {
    main();
}

module.exports = { main };
