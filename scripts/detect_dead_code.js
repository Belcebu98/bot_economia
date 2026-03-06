#!/usr/bin/env node

/**
 * Escanear Código Muerto del Bot
 * Busca funciones, variables e imports no utilizados
 */

const fs = require('fs');
const path = require('path');

const srcDir = path.join(__dirname, '..', 'src');
const commandsDir = path.join(srcDir, 'commands');

const UNUSED_PATTERNS = [];

// Escanear archivos
function scanDir(dir, pattern = '**/*.js') {
    const files = [];
    
    const walk = (dir) => {
        const items = fs.readdirSync(dir);
        items.forEach(item => {
            const fullPath = path.join(dir, item);
            const stat = fs.statSync(fullPath);
            if (stat.isDirectory()) {
                if (!item.startsWith('.') && item !== 'node_modules') {
                    walk(fullPath);
                }
            } else if (item.endsWith('.js')) {
                files.push(fullPath);
            }
        });
    };
    
    walk(dir);
    return files;
}

console.log(`
╔════════════════════════════════════════════╗
║     🔍 DETECTOR DE CÓDIGO MUERTO v2.0    ║
╚════════════════════════════════════════════╝

📊 Escaneando proyecto...
`);

// 1. Buscar archivos que NO se importan desde ningún lado
const allFiles = scanDir(srcDir);
const allContent = allFiles.map(f => fs.readFileSync(f, 'utf8')).join('\n');

const suspiciousFiles = allFiles.filter(file => {
    const filename = path.basename(file, '.js');
    const count = (allContent.match(new RegExp(`require\\(['"].*${filename}['"]\\)`, 'g')) || []).length;
    
    // Archivos que no se importan (excepto si son entry points o tienen module.exports)
    const content = fs.readFileSync(file, 'utf8');
    const isCommand = content.includes('module.exports') && content.includes('name:');
    const isUtility = content.includes('module.exports');
    
    return !isUtility && !isCommand && count === 0 && !file.includes('index.js');
});

console.log(`\n✅ ANÁLISIS COMPLETADO\n`);

console.log(`📁 Archivos totales escaneados: ${allFiles.length}`);
console.log(`⚠️  Archivos potencialmente muertos: ${suspiciousFiles.length}\n`);

if (suspiciousFiles.length > 0) {
    console.log(`Archivos sin referencias:\n`);
    suspiciousFiles.forEach(f => {
        console.log(`  • ${f.replace(__dirname, '')}`);
    });
}

// 2. Analizar imports no usados en archivos principales
const mainFiles = [
    path.join(srcDir, 'index.js'),
    path.join(srcDir, 'messageHandler.js'),
    path.join(srcDir, 'core', 'connection.js'),
    path.join(srcDir, 'core', 'loader.js')
];

console.log(`\n\n📋 IMPORTS EN ARCHIVOS PRINCIPALES:\n`);

mainFiles.forEach(file => {
    if (!fs.existsSync(file)) return;
    
    const content = fs.readFileSync(file, 'utf8');
    const importLines = content.match(/const\s+{.*?}\s+=\s+require/g) || [];
    
    console.log(`\n${path.relative(__dirname, file)}:`);
    console.log(`  Total imports: ${importLines.length}`);
});

console.log(`\n✨ Para limpieza manual, revisa:
  1. monitoring/scripts/ (hay duplicados)
  2. Funciones comentadas (> 10 líneas)
  3. Variables inicializadas pero no usadas
  
Recomendación: Uso manual es preferible para evitar falsos positivos
`);
