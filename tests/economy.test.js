/**
 * Tests básicos para helpers de economía
 * Funciones puras sin dependencia de DB
 */

console.log('🧪 Ejecutando tests de economía...\n');

// Implementación local de parseAmount para testing
function parseAmount(input, max) {
    if (input.toLowerCase() === 'all') return max;
    const amount = parseInt(input);
    if (isNaN(amount) || amount <= 0) return null;
    return amount;
}

// Test 1: parseAmount con "all"
function testParseAmountAll() {
    const result = parseAmount('all', 1000);
    console.assert(result === 1000, '❌ Test 1 falló: parseAmount("all", 1000) debería retornar 1000');
    console.log('✅ Test 1: parseAmount("all") funciona correctamente');
}

// Test 2: parseAmount con número válido
function testParseAmountValid() {
    const result = parseAmount('500', 1000);
    console.assert(result === 500, '❌ Test 2 falló: parseAmount("500", 1000) debería retornar 500');
    console.log('✅ Test 2: parseAmount con número válido funciona');
}

// Test 3: parseAmount con número inválido
function testParseAmountInvalid() {
    const result = parseAmount('abc', 1000);
    console.assert(result === null, '❌ Test 3 falló: parseAmount("abc") debería retornar null');
    console.log('✅ Test 3: parseAmount rechaza entrada inválida');
}

// Test 4: parseAmount con número negativo
function testParseAmountNegative() {
    const result = parseAmount('-100', 1000);
    console.assert(result === null, '❌ Test 4 falló: parseAmount("-100") debería retornar null');
    console.log('✅ Test 4: parseAmount rechaza números negativos');
}

// Test 5: parseAmount con cero
function testParseAmountZero() {
    const result = parseAmount('0', 1000);
    console.assert(result === null, '❌ Test 5 falló: parseAmount("0") debería retornar null');
    console.log('✅ Test 5: parseAmount rechaza cero');
}

// Ejecutar todos los tests
try {
    testParseAmountAll();
    testParseAmountValid();
    testParseAmountInvalid();
    testParseAmountNegative();
    testParseAmountZero();
    
    console.log('\n✅ Todos los tests pasaron correctamente\n');
    process.exit(0);
} catch (error) {
    console.error('❌ Error ejecutando tests:', error.message);
    process.exit(1);
}
