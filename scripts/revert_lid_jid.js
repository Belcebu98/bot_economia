/**
 * Script para revertir usuarios que fueron dañados por la fusión incorrecta de LID/JID
 * 
 * PROBLEMA: El JID fue reemplazado por un LID malformado (ej: 239182@s.whatsapp.net)
 * SOLUCIÓN: Buscar el LID correcto y restaurar el JID real
 */

const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

function main() {
    const dbPath = './src/database/database.db';
    const backupDir = './src/database/backups';

    console.log('=== REVERTIR JID DAÑADOS POR FUSIÓN INCORRECTA ===\n');

    if (!fs.existsSync(dbPath)) {
        console.error('ERROR: No se encontró la base de datos en:', dbPath);
        process.exit(1);
    }

    // Crear backup
    const timestamp = Date.now();
    const backupPath = path.join(backupDir, `users_before_revert_${timestamp}.db`);

    console.log('Creando backup...');
    if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir, { recursive: true });
    }
    fs.copyFileSync(dbPath, backupPath);
    console.log('Backup creado:', backupPath);

    const db = new Database(dbPath);

    // 1. Buscar usuarios con JIDs que parecen LIDs malformados
    // Un LID malformado tiene 6 o menos dígitos antes de @s.whatsapp.net
    const damagedUsers = db.prepare(`
        SELECT jid, lid, name, wallet, bank, gems 
        FROM users_v2 
        WHERE jid LIKE '_______@s.whatsapp.net'
    `).all();

    console.log(`\nUsuarios con JID potencialmente dañado: ${damagedUsers.length}`);

    let fixed = 0;
    let skipped = 0;

    try {
        for (const user of damagedUsers) {
            const jidNum = user.jid.split('@')[0];

            // Buscar un perfil con ese número en el LID o en otro JID válido
            const correctProfile = db.prepare(`
                SELECT jid, lid, name, wallet, bank, gems 
                FROM users_v2 
                WHERE lid LIKE ? OR (jid LIKE ? AND jid != ?)
            `).get(`%${jidNum}@lid`, `%${jidNum}@s.whatsapp.net`, user.jid);

            if (correctProfile && correctProfile.jid && correctProfile.jid !== user.jid) {
                console.log(`\n📌 Corrigiendo:`);
                console.log(`   Actual: jid=${user.jid}, wallet=${user.wallet}, bank=${user.bank}`);
                console.log(`   Encontrado: jid=${correctProfile.jid}, wallet=${correctProfile.wallet}, bank=${correctProfile.bank}`);

                // Combinar el dinero y actualizar al JID correcto
                const newWallet = (user.wallet || 0) + (correctProfile.wallet || 0);
                const newBank = (user.bank || 0) + (correctProfile.bank || 0);
                const newGems = (user.gems || 0) + (correctProfile.gems || 0);

                // Actualizar el perfil encontrado con el dinero combinado
                db.prepare(`
                    UPDATE users_v2 
                    SET wallet = ?, bank = ?, gems = ?, lid = COALESCE(?, lid)
                    WHERE jid = ?
                `).run(newWallet, newBank, newGems, user.lid, correctProfile.jid);

                // Eliminar el perfil dañado
                db.prepare(`DELETE FROM users_v2 WHERE jid = ?`).run(user.jid);

                console.log(`   ➜ Corregido: jid=${correctProfile.jid}, wallet=${newWallet}, bank=${newBank}, gems=${newGems}`);
                fixed++;
            } else {
                skipped++;
                console.log(`\n⚠️ No se encontró perfil correcto para: ${user.jid}`);
            }
        }

        console.log(`\n=== RESULTADO ===`);
        console.log(`Corregidos: ${fixed}`);
        console.log(`Omitidos: ${skipped}`);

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
