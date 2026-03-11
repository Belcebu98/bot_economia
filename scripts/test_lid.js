console.log('=== TEST LOGICA ===\n');

const testCases = [
    '69896650100962@lid',           // El LID del problema
    '34668574925@s.whatsapp.net',   // Un JID normal
    '69896650100962',               // Solo el número
];

for (const input of testCases) {
    console.log(`Input: ${input}`);
    const isJid = input.includes('@s.whatsapp.net');
    const isLid = input.includes('@lid');
    console.log(`  isJid: ${isJid}, isLid: ${isLid}`);
    console.log(`  -> jid: ${isJid ? input : (isLid ? 'null' : 'number@s.whatsapp.net')}`);
    console.log(`  -> lid: ${isLid ? input : 'null'}`);
    console.log('');
}
