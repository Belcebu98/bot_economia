#!/usr/bin/env node

const Database = require('better-sqlite3');
const path = require('path');

// Obtener número del usuario desde argumentos
const userNumber = process.argv[2];

if (!userNumber) {
    console.log(`
❌ USO: node reset_message_counter.js <NUMERO>

Ejemplo:
  node reset_message_counter.js 5491234567

Esta herramienta resetea el contador de mensajes de un usuario a 0.
`);
    process.exit(1);
}

const cleanNumber = userNumber.replace(/\D/g, '');
const jid = cleanNumber + '@s.whatsapp.net';

console.log(`🔄 Reseteando contador de mensajes para: ${cleanNumber}`);

try {
    const dbPath = path.join(__dirname, '../src/database/database.db');
    const db = new Database(dbPath);

    // Actualizar en users_v2 (tabla nueva)
    const result = db.prepare(`
        UPDATE users_v2 
        SET countMsg = 0 
        WHERE jid = ?
    `).run(jid);

    if (result.changes > 0) {
        console.log(`✅ Contador reseteado para ${cleanNumber}: 0 mensajes`);
    } else {
        console.log(`⚠️  No se encontró el usuario ${cleanNumber} en users_v2`);
    }

    // Limpiar también de caché global si existe
    const config = require('../src/config/index.js');
    console.log(`✅ Script completado. El nuevo contador entrará en efecto en el próximo mensaje.`);

    db.close();

} catch (e) {
    console.error('❌ Error:', e.message);
    process.exit(1);
}
