/**
 * Resetear solo la tabla de usuarios
 * Mantiene: grupos, stickers, configuración
 */

const Database = require('better-sqlite3');

const dbPath = './src/database/database.db';
const db = new Database(dbPath);

console.log('=== RESETEANDO USUARIOS ===\n');

// Contar antes
const userCount = db.prepare('SELECT COUNT(*) as c FROM users_v2').get();
console.log(`Usuarios actuales: ${userCount.c}`);

// Borrar usuarios
db.prepare('DELETE FROM users_v2').run();

console.log('✓ Usuarios eliminados');

// Verificar
const newCount = db.prepare('SELECT COUNT(*) as c FROM users_v2').get();
console.log(`Usuarios restantes: ${newCount.c}`);

// Ver que grupos siguen ahí
const groupCount = db.prepare('SELECT COUNT(*) as c FROM groups_v2').get();
console.log(`Grupos restantes: ${groupCount.c}`);

db.close();
console.log('\n=== COMPLETADO ===');
console.log('La economía de usuarios se ha borrado. Los grupos se mantienen.');
