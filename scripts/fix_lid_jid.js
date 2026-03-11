/**
 * Script para corregir usuarios con JID en formato LID
 * 
 * PROBLEMA: 623 usuarios tienen jid = xxx@lid en lugar de xxx@s.whatsapp.net
 * Esto ocurre cuando se almacenó el LID como JID porque no había mapeo aún
 * 
 * SOLUCIÓN: Para cada usuario con JID en formato LID:
 * 1. Poner el JID a NULL (ya que no hay forma de convertir LID a JID sin más info)
 * 2. El sistema seguirá funcionando porque las búsquedas usan jid OR lid
 * 
 * IMPORTANTE: Ejecutar con precaución. Se recomienda hacer backup de la DB primero.
 */

const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

/**
 * Main function to fix users with LID in JID field
 */
function main() {
    const dbPath = './src/database/database.db';
    const backupDir = './src/database/backups';

    console.log('=== CORRECCION DE USUARIOS CON JID EN FORMATO LID ===\n');

    // Verificar que la base de datos existe
    if (!fs.existsSync(dbPath)) {
        console.error('ERROR: No se encontró la base de datos en:', dbPath);
        process.exit(1);
    }

    // Paso 0: Crear backup de seguridad
    const timestamp = Date.now();
    const backupPath = path.join(backupDir, `users_v2_before_lid_fix_${timestamp}.db`);

    console.log('Creando backup de seguridad...');
    try {
        if (!fs.existsSync(backupDir)) {
            fs.mkdirSync(backupDir, { recursive: true });
        }
        fs.copyFileSync(dbPath, backupPath);
        console.log('Backup creado:', backupPath);
    } catch (e) {
        console.error('ERROR al crear backup:', e.message);
        console.log('Abortando por seguridad. Corrija el problema y reintente.');
        process.exit(1);
    }

    const db = new Database(dbPath);

    // Paso 1: Encontrar usuarios con JID incorrecto (en formato LID)
    const incorrectUsers = db.prepare(`
        SELECT jid, lid, name, wallet, bank 
        FROM users_v2 
        WHERE jid LIKE '%@lid'
    `).all();

    console.log(`Usuarios con JID incorrecto: ${incorrectUsers.length}`);

    if (incorrectUsers.length === 0) {
        console.log('No hay usuarios que corregir.');
        db.close();
        process.exit(0);
    }

    // Paso 2: Corregir estableciendo JID a NULL
    // NOTE: lastMerge is reused to track when the LID correction was applied
    // as a simple audit trail. Consider adding a dedicated field for data fixes.
    let fixed = 0;
    const fixedUsers = []; // Track fixed users for audit

    try {
        const transaction = db.transaction(() => {
            const updateStmt = db.prepare(`
                UPDATE users_v2 
                SET jid = NULL, lastMerge = ?
                WHERE jid LIKE '%@lid'
            `);
            const result = updateStmt.run(Date.now());
            fixed = result.changes;
        });

        transaction();

        console.log(`\n=== RESULTADO ===`);
        console.log(`Corregidos: ${fixed}`);

        // Get audit log of fixed users (up to 50)
        if (fixed > 0) {
            const auditUsers = db.prepare(`
                SELECT lid, name FROM users_v2 
                WHERE jid IS NULL AND lid LIKE '%@lid' 
                ORDER BY lastMerge DESC LIMIT 50
            `).all();
            fixedUsers.push(...auditUsers);

            console.log(`\n=== USUARIOS CORREGIDOS (últimos ${fixedUsers.length}) ===`);
            fixedUsers.forEach(u => console.log(`  LID: ${u.lid} | Name: ${u.name || 'N/A'}`));
        }
    } catch (e) {
        console.error('\n❌ ERROR durante la corrección:', e.message);
        console.log('Se ha creado un backup antes de los cambios. Puede restaurarlo si es necesario.');
    } finally {
        db.close();
    }
}

// Execute only when run directly (not when imported)
if (require.main === module) {
    main();
}

module.exports = { main };
