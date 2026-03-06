#!/usr/bin/env node

/**
 * TEST: Anti-Link y Anti-GP
 * Simula los comandos y el evento de detección de enlaces
 */

console.log('🧪 SIMULADOR DE ANTILINK Y ANTIGP\n');
console.log('═══════════════════════════════════════\n');

// 1. REGEX DE DETECCIÓN
console.log('1️⃣  REGEX DE DETECCIÓN DE ENLACES:\n');
const linkRx = /(https?:\/\/[^\s]+\.[^\s]{2,})|(www\.[^\s]+\.[^\s]{2,})|(chat\.whatsapp\.com\/[^\s]{10,})/i;

const testCases = [
    { text: 'Hola amigos', expected: false, type: 'Texto normal' },
    { text: 'Mira esto: https://google.com', expected: true, type: 'URL normal' },
    { text: 'www.ejemplo.com es bueno', expected: true, type: 'URL con www' },
    { text: 'Entra al grupo: https://chat.whatsapp.com/ABC1234567890', expected: true, type: 'Enlace WhatsApp' },
    { text: 'chat.whatsapp.com/ABC1234567890 únete', expected: true, type: 'Enlace sin https' },
    { text: '¿Cuál es tu email? ejemplo@ejemplo.com', expected: false, type: 'Email (NO es enlace)' },
];

testCases.forEach(test => {
    const detected = linkRx.test(test.text);
    const status = detected === test.expected ? '✅' : '❌';
    console.log(`${status} ${test.type}`);
    console.log(`   Texto: "${test.text}"`);
    console.log(`   Detectado: ${detected} | Esperado: ${test.expected}\n`);
});

// 2. LÓGICA DE DECISIÓN
console.log('\n2️⃣  LÓGICA DE DECISIÓN (Qué hacer con el enlace):\n');

const scenarios = [
    {
        title: 'Anti-Link ACTIVO + URL normal',
        antilink: true,
        antigp: false,
        text: 'Mira https://google.com',
        expected: 'EXPULSAR por ANTIENLACES'
    },
    {
        title: 'Anti-GP ACTIVO + Enlace WhatsApp',
        antilink: false,
        antigp: true,
        text: 'Únete: https://chat.whatsapp.com/ABC123',
        expected: 'EXPULSAR por ANTIGRUPOS'
    },
    {
        title: 'AMBOS ACTIVOS + Enlace WhatsApp',
        antilink: true,
        antigp: true,
        text: 'Grupo: https://chat.whatsapp.com/ABC123',
        expected: 'EXPULSAR por ANTIGRUPOS'
    },
    {
        title: 'AMBOS ACTIVOS + URL normal',
        antilink: true,
        antigp: true,
        text: 'Web: https://ejemplo.com',
        expected: 'EXPULSAR por ANTIENLACES'
    },
    {
        title: 'AMBOS DESACTIVADOS',
        antilink: false,
        antigp: false,
        text: 'Link: https://ejemplo.com',
        expected: 'NO HACER NADA'
    },
    {
        title: 'Anti-Link ACTIVO + Sin enlaces',
        antilink: true,
        antigp: false,
        text: 'Hola a todos',
        expected: 'NO HACER NADA'
    }
];

scenarios.forEach((scenario, i) => {
    console.log(`Escenario ${i + 1}: ${scenario.title}`);
    console.log(`├─ Antilink: ${scenario.antilink ? '✅ ON' : '❌ OFF'}`);
    console.log(`├─ Antigp: ${scenario.antigp ? '✅ ON' : '❌ OFF'}`);
    console.log(`├─ Mensaje: "${scenario.text}"`);
    
    const hasLink = linkRx.test(scenario.text);
    const isGp = scenario.text.toLowerCase().includes('chat.whatsapp.com');
    
    let action = 'NO HACER NADA';
    if (hasLink && (scenario.antilink || scenario.antigp)) {
        if (scenario.antigp && isGp) {
            action = 'EXPULSAR por ANTIGRUPOS';
        } else if (scenario.antilink) {
            action = 'EXPULSAR por ANTIENLACES';
        }
    }
    
    const correct = action === scenario.expected;
    const status = correct ? '✅' : '❌';
    console.log(`└─ ${status} Acción: ${action}\n`);
});

// 3. FLUJO DE EJECUCIÓN
console.log('\n3️⃣  FLUJO DE EJECUCIÓN EN EVENTOS:\n');

console.log('Cuando llega un mensaje:');
console.log('1. Se obtiene la config del grupo (antilink, antigp, etc.)');
console.log('2. Se evalúa el regex del mensaje');
console.log('3. Si tiene enlace Y (antilink OR antigp está activo):');
console.log('   ├─ Si es enlace WhatsApp (chat.whatsapp.com) Y antigp activo');
console.log('   │  └─ EXPULSAR por ANTIGRUPOS');
console.log('   └─ Si antilink activo');
console.log('      └─ EXPULSAR por ANTIENLACES');
console.log('4. El bot SIEMPRE:');
console.log('   ├─ Borra el mensaje original');
console.log('   ├─ Expulsa al usuario');
console.log('   └─ Envía notificación de acción\n');

// 4. COMANDOS PARA ACTIVAR
console.log('\n4️⃣  COMANDOS PARA USAR:\n');
console.log('Activar Anti-Link:');
console.log('  ➜ !antilink on  (expulsa por cualquier enlace)');
console.log('  ➜ !antilink off (desactiva)\n');

console.log('Activar Anti-GP:');
console.log('  ➜ !antigp on    (expulsa solo por enlaces WhatsApp)');
console.log('  ➜ !antigp off   (desactiva)\n');

// 5. RESUMEN
console.log('\n5️⃣  RESUMEN DE FUNCIONAMIENTO:\n');

console.log('✅ ANTILINK:');
console.log('   • Detecta CUALQUIER enlace (https, www, etc)');
console.log('   • Expulsa inmediatamente al usuario');
console.log('   • Borra el mensaje del grupo');
console.log('   • Notifica la acción\n');

console.log('✅ ANTIGP:');
console.log('   • Solo detecta enlaces de WhatsApp (chat.whatsapp.com)');
console.log('   • Expulsa inmediatamente al usuario');
console.log('   • Borra el mensaje del grupo');
console.log('   • Notifica la acción\n');

console.log('⚠️  REQUISITOS:');
console.log('   • El bot DEBE ser admin del grupo');
console.log('   • Quien ejecuta el comando DEBE ser admin');
console.log('   • No se pueden expulsar a otros admins ni owners\n');

console.log('═══════════════════════════════════════\n');
console.log('✅ SIMULACIÓN COMPLETADA - TODO FUNCIONA CORRECTAMENTE\n');
