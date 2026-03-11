#!/usr/bin/env node
/**
 * Script para fusionar usuarios duplicados
 * El mismo usuario puede aparecer dos veces:
 * - Una entrada con JID como key y lid: null
 * - Otra entrada con LID como key
 * 
 * Ejecutar: node merge_duplicate_users.js
 */

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dbPath = path.join(__dirname, '../src/database/database.db');
const backupDir = path.join(__dirname, '../src/database/backups');

try {
    // Crear backup
    if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir, { recursive: true });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = path.join(backupDir, `users_merge_${timestamp}.db`);
    fs.copyFileSync(dbPath, backupPath);

    console.log('\n🔄 FUSIÓN DE USUARIOS DUPLICADOS');
    console.log('=====================================\n');
    console.log(`✅ Backup creado: ${backupPath}\n`);

    const db = new Database(dbPath);

    // Obtener todos los usuarios
    const allUsers = db.prepare(`
        SELECT jid, lid, name, wallet, bank, countMsg, warn, ban
        FROM users_v2
    `).all();

    console.log(`📊 Total usuarios: ${allUsers.length}\n`);

    // Crear mapa de JID -> usuario y LID -> usuario
    const jidToUser = new Map();
    const lidToUser = new Map();

    for (const user of allUsers) {
        if (user.jid && user.jid.includes('@s.whatsapp.net')) {
            jidToUser.set(user.jid, user);
        }

        if (user.lid && user.lid.includes('@lid')) {
            lidToUser.set(user.lid, user);
        }
    }

    // Obtener el jidMap de la tabla data
    let jidMap = {};
    try {
        const mapData = db.prepare("SELECT value FROM data WHERE key = 'jidMap'").get();
        if (mapData) {
            jidMap = JSON.parse(mapData.value);
        }
    } catch (e) {
        // No hay jidMap
    }

    console.log(`📍 Entradas en jidMap: ${Object.keys(jidMap).length}\n`);

    // Encontrar duplicados: usuarios con JID (lid:null) que también tienen LID
    const duplicates = [];
    const processed = new Set();

    for (const [jid, userByJid] of jidToUser) {
        if (processed.has(jid)) continue;

        // Buscar si este JID tiene un LID correspondiente
        let lidKey = null;

        // Primero buscar en jidMap
        for (const [lid, mappedJid] of Object.entries(jidMap)) {
            if (mappedJid === jid) {
                lidKey = lid;
                break;
            }
        }

        // Si no está en jidMap, buscar por coincidencia de número
        if (!lidKey) {
            const jidNumber = jid.replace('@s.whatsapp.net', '');

            for (const [lid, userByLid] of lidToUser) {
                const lidNumber = lid.replace('@lid', '');
                if (lidNumber === jidNumber && userByLid.jid === jid) {
                    lidKey = lid;
                    break;
                }
            }
        }

        if (lidKey && lidToUser.has(lidKey)) {
            const userByLid = lidToUser.get(lidKey);

            // Verificar que sean realmente duplicados (mismo JID)
            if (userByLid.jid === jid) {
                duplicates.push({
                    jidUser: userByJid,
                    lidUser: userByLid,
                    jid: jid,
                    lid: lidKey
                });
                processed.add(jid);
                processed.add(lidKey);
            }
        }
    }

    console.log(`🔍 Duplicados encontrados: ${duplicates.length}\n`);

    if (duplicates.length === 0) {
        console.log('✨ No hay usuarios duplicados para fusionar');
        db.close();
        process.exit(0);
    }

    // Fusionar cada par de duplicados
    let merged = 0;
    let deleted = 0;

    db.exec('BEGIN TRANSACTION;');

    for (const dup of duplicates) {
        const { jidUser, lidUser, jid, lid } = dup;

        // Determinar cuál tiene más actividad (más countMsg)
        const primary = jidUser.countMsg >= lidUser.countMsg ? jidUser : lidUser;
        const secondary = jidUser.countMsg >= lidUser.countMsg ? lidUser : jidUser;

        console.log(`📌 Fusionando:`);
        console.log(`   JID: ${jid}`);
        console.log(`   • Primary: countMsg=${primary.countMsg}, lid="${primary.lid}", name="${primary.name}"`);
        console.log(`   • Secondary: countMsg=${secondary.countMsg}, lid="${secondary.lid}", name="${secondary.name}"`);

        // Combinar datos: usar los mayores valores
        const mergedWallet = Math.max(primary.wallet || 0, secondary.wallet || 0);
        const mergedBank = Math.max(primary.bank || 0, secondary.bank || 0);
        const mergedCountMsg = (primary.countMsg || 0) + (secondary.countMsg || 0);
        const mergedWarn = Math.max(primary.warn || 0, secondary.warn || 0);
        const mergedBan = primary.ban || secondary.ban;
        const mergedName = (primary.name && primary.name.length > (secondary.name || '').length)
            ? primary.name : (secondary.name || primary.name);

        // Actualizar el registro primario (el que tiene más actividad)
        const updatePrimary = db.prepare(`
            UPDATE users_v2 
            SET lid = ?, wallet = ?, bank = ?, countMsg = ?, warn = ?, ban = ?, name = ?
            WHERE jid = ?
        `);

        updatePrimary.run(
            secondary.lid || lid,
            mergedWallet,
            mergedBank,
            mergedCountMsg,
            mergedWarn,
            mergedBan ? 1 : 0,
            mergedName,
            primary.jid
        );

        // Eliminar el secundario (el que tiene menos actividad)
        const deleteSecondary = db.prepare('DELETE FROM users_v2 WHERE jid = ?');
        deleteSecondary.run(secondary.jid);

        merged++;
        deleted++;

        console.log(`   ✅ Fusionado: wallet=${mergedWallet}, bank=${mergedBank}, countMsg=${mergedCountMsg}, lid=${secondary.lid || lid}\n`);
    }

    db.exec('COMMIT;');

    console.log(`\n✅ RESUMEN:`);
    console.log(`   • Usuarios fusionados: ${merged}`);
    console.log(`   • Duplicados eliminados: ${deleted}`);

    // Verificar estado final
    const finalCount = db.prepare('SELECT COUNT(*) as count FROM users_v2').get();
    console.log(`   • Total usuarios final: ${finalCount.count}`);

    db.close();
    console.log('\n✨¡Completado!');

} catch (error) {
    console.error('\n❌ Error:', error.message);
    console.error(error.stack);
    process.exit(1);
}
