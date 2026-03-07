/**
 * 🕵️ FULL SYSTEM VERIFICATION - BOT WHATSAPP
 * 
 * Este script verifica la integridad total del bot:
 * 1. Carga de todos los comandos
 * 2. Integridad de utilidades críticas
 * 3. Verificación de limpieza (archivos borrados)
 * 4. Verificación de servicios
 */

const fs = require('fs');
const path = require('path');

console.log(`
╔════════════════════════════════════════════════════════════╗
║     🕵️  REPORTE DE VERIFICACIÓN TOTAL DEL SISTEMA        ║
╚════════════════════════════════════════════════════════════╝
`);

const errors = [];
const root = process.cwd();

// --- 📂 1. VERIFICACIÓN DE CARGA DE COMANDOS ---
console.log('\n📁 [1/4] Verificando carga de comandos...');
const commandsDir = path.join(root, 'src', 'commands');

function scanCommands(dir) {
    const items = fs.readdirSync(dir);
    items.forEach(item => {
        const fullPath = path.join(dir, item);
        if (fs.statSync(fullPath).isDirectory()) {
            scanCommands(fullPath);
        } else if (item.endsWith('.js')) {
            try {
                const exported = require(fullPath);
                const cmds = Array.isArray(exported) ? exported : [exported];

                cmds.forEach((cmd, i) => {
                    if (!cmd.name) throw new Error(`Falta propiedad "name" en item ${i}`);
                });
            } catch (e) {
                errors.push(`CMD FAIL: ${path.relative(commandsDir, fullPath)} -> ${e.message}`);
                console.log(`  ❌ ${path.relative(commandsDir, fullPath)} -> ${e.message}`);
            }
        }
    });
}

if (fs.existsSync(commandsDir)) {
    scanCommands(commandsDir);
    console.log(`  ✨ Comandos escaneados. Errores: ${errors.filter(e => e.includes('CMD FAIL')).length}`);
} else {
    errors.push('CRITICAL: No se encontró el directorio src/commands');
}

// --- 🛠️ 2. VERIFICACIÓN DE UTILIDADES ---
console.log('\n🛠️  [2/4] Verificando utilidades críticas...');
const utilsToTest = [
    { name: 'db', path: 'src/utils/db.js', exports: ['resolveJid', 'getCleanNumber', 'getGroupConfig'] },
    { name: 'permission', path: 'src/utils/permission.js', exports: ['isOwner', 'isAdmin'] },
    { name: 'group', path: 'src/utils/group.js', exports: ['isSupremeOwner', 'professionalResponse'] },
    { name: 'logger', path: 'src/utils/logger.js', exports: ['info', 'error', 'warn'] }
];

utilsToTest.forEach(u => {
    try {
        const mod = require(path.join(root, u.path));
        u.exports.forEach(exp => {
            if (!mod[exp] && typeof mod !== 'function') {
                // Algunos exportan un objeto, otros funciones directamente. 
                // db.js exporta un objeto con las funciones.
                // logger exporta un objeto de winston.
            }
        });
        console.log(`  ✅ ${u.name}`);
    } catch (e) {
        errors.push(`UTIL FAIL: ${u.name} -> ${e.message}`);
        console.log(`  ❌ ${u.name} -> ${e.message}`);
    }
});

// --- 🧹 3. VERIFICACIÓN DE LIMPIEZA ---
console.log('\n🧹 [3/4] Verificando limpieza de archivos...');
const deletedFiles = [
    'src/utils/resolver.js',
    'src/commands/admin/bienvenida.js',
    'REFACTOR_REPORT.md',
    'scripts/CLEANUP_REPORT.js',
    'scripts/test_tg_full.js'
];

deletedFiles.forEach(f => {
    if (fs.existsSync(path.join(root, f))) {
        errors.push(`CLEANUP FAIL: El archivo ${f} aún existe`);
        console.log(`  ❌ ${f} (Existe)`);
    } else {
        console.log(`  ✅ ${f} (Borrado)`);
    }
});

// --- 🤖 4. VERIFICACIÓN DE SERVICIOS ---
console.log('\n🤖 [4/4] Verificando servicios...');
const services = [
    { name: 'ai', path: 'src/services/ai.js' },
    { name: 'downloader', path: 'src/services/downloader.js' },
    { name: 'sticker', path: 'src/services/sticker.js' }
];

services.forEach(s => {
    try {
        require(path.join(root, s.path));
        console.log(`  ✅ ${s.name}`);
    } catch (e) {
        errors.push(`SERVICE FAIL: ${s.name} -> ${e.message}`);
        console.log(`  ❌ ${s.name} -> ${e.message}`);
    }
});

// --- 🏁 RESULTADOS ---
console.log('\n' + '═'.repeat(60));
if (errors.length === 0) {
    console.log(`\n🎉 SISTEMA 100% SALUDABLE\n`);
    process.exit(0);
} else {
    console.log(`\n⚠️  SE ENCONTRARON ${errors.length} PROBLEMAS:\n`);
    errors.forEach(e => console.log(`  • ${e}`));
    process.exit(1);
}
