#!/usr/bin/env node
/**
 * Script de Rollback / Restauración
 * Ejecutar si algo sale mal: node restore_backup.js
 * 
 * Restaura la BD desde el último backup
 */

const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');

let dbPath = path.join(process.cwd(), 'src', 'database', 'database.db');
if (!fs.existsSync(dbPath)) {
    dbPath = path.join(process.cwd(), 'database', 'database.db');
}

const backupDir = path.join(path.dirname(dbPath), 'backups');

if (!fs.existsSync(backupDir)) {
    console.error('❌ No hay carpeta de backups en:', backupDir);
    process.exit(1);
}

console.log('🔄 RESTAURACIÓN DE BASE DE DATOS');
console.log('═'.repeat(70) + '\n');

// Listar backups disponibles
const backups = fs.readdirSync(backupDir)
    .filter(f => f.startsWith('database_backup_') && f.endsWith('.db'))
    .sort()
    .reverse();

if (backups.length === 0) {
    console.error('❌ No hay backups disponibles');
    process.exit(1);
}

console.log('📦 Backups disponibles:\n');
backups.forEach((backup, i) => {
    const fullPath = path.join(backupDir, backup);
    const size = (fs.statSync(fullPath).size / 1024 / 1024).toFixed(2);
    const timestamp = backup.replace('database_backup_', '').replace('.db', '');
    console.log(`${i}. ${backup}`);
    console.log(`   Fecha: ${timestamp.replace(/-/g, ':')}`);
    console.log(`   Tamaño: ${size} MB\n`);
});

const latest = backups[0];
const latestPath = path.join(backupDir, latest);

console.log('═'.repeat(70));
console.log(`\n⚠️  CUIDADO: Esto restaurará la BD desde:\n`);
console.log(`   Archivo: ${latest}`);
console.log(`   Ruta: ${latestPath}`);
console.log(`   Base de datos actual: ${dbPath}\n`);

console.log('⏸️  PAUSA: Verifica los datos arriba.\n');

// Opción: permitir elegir backup diferente
if (process.argv[2]) {
    const index = parseInt(process.argv[2]);
    if (index >= 0 && index < backups.length) {
        const chosen = backups[index];
        const chosenPath = path.join(backupDir, chosen);
        console.log(`📍 Usando backup #${index}: ${chosen}`);
        restore(chosenPath, dbPath);
    } else {
        console.error('❌ Índice inválido');
        process.exit(1);
    }
} else {
    console.log('Para restaurar el backup más reciente:');
    console.log(`   node restore_backup.js\n`);
    
    console.log('Para restaurar un backup específico:');
    console.log(`   node restore_backup.js 1  (índice del backup)\n`);
    
    console.log('👇 CONFIRMA escribiendo el comando:');
    console.log(`   node restore_backup.js 0\n`);
    
    process.exit(0);
}

function restore(backupPath, dbPath) {
    try {
        console.log('\n⏳ Restaurando...\n');

        // Hacer backup del estado actual antes de restaurar
        const currentBackup = path.join(path.dirname(dbPath), 'backups', `database_broken_${Date.now()}.db`);
        fs.copyFileSync(dbPath, currentBackup);
        console.log(`   Respaldo del estado actual: ${path.basename(currentBackup)}`);

        // Restaurar
        fs.copyFileSync(backupPath, dbPath);
        console.log(`   ✅ Restaurado desde: ${path.basename(backupPath)}`);
        console.log(`   ✅ Base de datos: ${dbPath}\n`);

        // Validar integridad
        const Database = require('better-sqlite3');
        const db = new Database(dbPath);
        
        try {
            const check = db.prepare('PRAGMA integrity_check').all();
            if (check[0].integrity_check === 'ok') {
                console.log('✅ Integridad verificada: OK\n');
                console.log('═'.repeat(70));
                console.log('\n✨ Restauración completada exitosamente\n');
                console.log('Nota: El estado actual se guardó en:');
                console.log(`   ${currentBackup}\n`);
            } else {
                console.error('❌ PROBLEMA de integridad después de restaurar');
                db.close();
                process.exit(1);
            }
        } finally {
            db.close();
        }

    } catch (error) {
        console.error('❌ Error durante restauración:', error.message);
        process.exit(1);
    }
}
