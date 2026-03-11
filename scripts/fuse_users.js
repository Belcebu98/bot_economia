/**
 * Script para fusionar usuarios duplicados (jid y lid del mismo número)
 * 
 * PROBLEMA: Un usuario puede tener 2 perfiles:
 * - Uno con jid = 34600000000@s.whatsapp.net
 * - Otro con lid = 100xxx@lid
 * 
 * SOLUCIÓN: Fusionar en un solo perfil, sumando el dinero
 */

const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

function main() {
    const dbPath = './src/database/database.db';
    const backupDir = './src/database/backups';

    console.log('=== FUSIÓN DE USUARIOS DUPLICADOS ===\n');

    if (!fs.existsSync(dbPath)) {
        console.error('ERROR: No se encontró la base de datos en:', dbPath);
        process.exit(1);
    }

    // Crear backup
    const timestamp = Date.now();
    const backupPath = path.join(backupDir, `users_before_merge_${timestamp}.db`);

    console.log('Creando backup...');
    if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir, { recursive: true });
    }
    fs.copyFileSync(dbPath, backupPath);
    console.log('Backup creado:', backupPath);

    const db = new Database(dbPath);

    // Buscar usuarios con el mismo número en jid y lid
    // Primero, encontrar todos los usuarios que tienen tanto jid como lid
    const users = db.prepare(`
        SELECT jid, lid, name, wallet, bank, gems 
        FROM users_v2 
        WHERE jid IS NOT NULL AND lid IS NOT NULL AND jid != ''
    `).all();

    console.log(`\nUsuarios con ambos jid y lid: ${users.length}`);

    let fused = 0;
    let errors = 0;

    try {
        // Para cada usuario, buscar si hay otro perfil con su LID
        for (const user of users) {
            const jidNum = user.jid.split('@')[0];
            const lidNum = user.lid.split('@')[0];

            // Buscar perfil con ese LID como jid (el caso problemático)
            const dupByJid = db.prepare(`
                SELECT jid, lid, name, wallet, bank, gems 
                FROM users_v2 
                WHERE jid = ? AND jid != ?
            `).get(user.lid, user.jid);

            if (dupByJid) {
                console.log(`\n📌 Fusionando:`);
                console.log(`   Perfil 1: jid=${user.jid}, wallet=${user.wallet}, bank=${user.bank}`);
                console.log(`   Perfil 2: jid=${dupByJid.jid}, wallet=${dupByJid.wallet}, bank=${dupByJid.bank}`);

                // Fusionar: sumar dinero al perfil principal (jid)
                const newWallet = (user.wallet || 0) + (dupByJid.wallet || 0);
                const newBank = (user.bank || 0) + (dupByJid.bank || 0);
                const newGems = (user.gems || 0) + (dupByJid.gems || 0);

                // Actualizar perfil principal
                db.prepare(`
                    UPDATE users_v2 
                    SET wallet = ?, bank = ?, gems = ?
                    WHERE jid = ?
                `).run(newWallet, newBank, newGems, user.jid);

                // Eliminar perfil duplicado
                db.prepare(`DELETE FROM users_v2 WHERE jid = ?`).run(dupByJid.jid);

                console.log(`   ➜ Resultado: wallet=${newWallet}, bank=${newBank}`);
                fused++;
            }
        }

        console.log(`\n=== RESULTADO ===`);
        console.log(`Fus completadas: ${fused}`);
        console.log(`Errores: ${errors}`);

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
