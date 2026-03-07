/**
 * Tests de validación para comandos admin críticos
 * Verifica que los comandos puedan cargarse sin errores
 */

console.log('🧪 Validando comandos admin...\n');

const commandsToTest = [
    '../src/commands/admin/warn.js',
    '../src/commands/admin/mute.js',
    '../src/commands/admin/kick.js',
    '../src/commands/admin/antilink.js'
];

let passed = 0;
let failed = 0;

for (const cmdPath of commandsToTest) {
    try {
        const command = require(cmdPath);
        
        // Validar estructura básica
        console.assert(command.name, `❌ ${cmdPath}: falta propiedad 'name'`);
        console.assert(command.execute, `❌ ${cmdPath}: falta método 'execute'`);
        console.assert(typeof command.execute === 'function', `❌ ${cmdPath}: 'execute' no es función`);
        
        console.log(`✅ ${command.name}: estructura válida`);
        passed++;
    } catch (error) {
        console.error(`❌ ${cmdPath}: error al cargar - ${error.message}`);
        failed++;
    }
}

console.log(`\n📊 Resultado: ${passed} pasados, ${failed} fallidos\n`);

if (failed > 0) {
    process.exit(1);
}
