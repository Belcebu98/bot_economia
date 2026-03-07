/**
 * Simulación local de comandos admin (sin VPS/SQLite/Baileys)
 *
 * Cubre:
 * - warn/unwarn con maxWarns dinámico
 * - deduplicación por número (LID/PN)
 * - comportamiento de expulsión al alcanzar límite
 */

console.log('🧪 Simulación admin local (warn/unwarn)\n');

const group = {
    id: '123@g.us',
    maxWarns: 4,
    warns: {},
    mutedUsers: []
};

function cleanNumber(input) {
    const s = String(input || '');
    const m = s.match(/(\d{7,20})/);
    return m ? m[1] : '';
}

function toWarnKey(id) {
    const num = cleanNumber(id);
    return num ? `${num}@s.whatsapp.net` : '';
}

function addWarn(groupConfig, userId) {
    const key = toWarnKey(userId);
    if (!key) return { ok: false, error: 'INVALID_USER' };

    const limit = Math.max(1, parseInt(groupConfig.maxWarns, 10) || 3);
    const current = parseInt(groupConfig.warns[key] || 0, 10);
    const next = current + 1;

    if (next >= limit) {
        delete groupConfig.warns[key];
        return { ok: true, kicked: true, count: limit, limit };
    }

    groupConfig.warns[key] = next;
    return { ok: true, kicked: false, count: next, limit };
}

function removeWarn(groupConfig, userId) {
    const key = toWarnKey(userId);
    if (!key) return { ok: false, error: 'INVALID_USER' };

    const limit = Math.max(1, parseInt(groupConfig.maxWarns, 10) || 3);
    const current = parseInt(groupConfig.warns[key] || 0, 10);
    if (current <= 0) return { ok: false, error: 'NO_WARNS' };

    const next = current - 1;
    if (next <= 0) delete groupConfig.warns[key];
    else groupConfig.warns[key] = next;

    return { ok: true, count: next, limit };
}

function aggregatedWarns(groupConfig) {
    const out = {};
    for (const key of Object.keys(groupConfig.warns || {})) {
        const normalized = toWarnKey(key);
        if (!normalized) continue;
        const count = parseInt(groupConfig.warns[key] || 0, 10);
        if (count > 0) out[normalized] = Math.max(out[normalized] || 0, count);
    }
    return out;
}

function testWarnLimitDynamic() {
    console.log('1) maxWarns dinámico...');
    const g = { ...group, warns: {} };

    let r;
    r = addWarn(g, '5491111111111@s.whatsapp.net');
    console.assert(r.ok && !r.kicked && r.count === 1 && r.limit === 4, '❌ warn #1 incorrecto');
    r = addWarn(g, '5491111111111@s.whatsapp.net');
    console.assert(r.ok && !r.kicked && r.count === 2, '❌ warn #2 incorrecto');
    r = addWarn(g, '5491111111111@s.whatsapp.net');
    console.assert(r.ok && !r.kicked && r.count === 3, '❌ warn #3 incorrecto');
    r = addWarn(g, '5491111111111@s.whatsapp.net');
    console.assert(r.ok && r.kicked && r.count === 4, '❌ warn #4 debería expulsar');

    console.assert(!g.warns['5491111111111@s.whatsapp.net'], '❌ warns no limpiado tras expulsión');
    console.log('✅ OK\n');
}

function testUnwarnFlow() {
    console.log('2) flujo unwarn...');
    const g = { ...group, warns: { '5492222222222@s.whatsapp.net': 2 } };

    let r = removeWarn(g, '5492222222222@s.whatsapp.net');
    console.assert(r.ok && r.count === 1, '❌ unwarn 2->1 incorrecto');

    r = removeWarn(g, '5492222222222@s.whatsapp.net');
    console.assert(r.ok && r.count === 0, '❌ unwarn 1->0 incorrecto');
    console.assert(!g.warns['5492222222222@s.whatsapp.net'], '❌ warn no eliminado en 0');

    r = removeWarn(g, '5492222222222@s.whatsapp.net');
    console.assert(!r.ok && r.error === 'NO_WARNS', '❌ debería marcar NO_WARNS');

    console.log('✅ OK\n');
}

function testLegacyDedupAggregation() {
    console.log('3) agregación LID/PN legacy...');
    const g = {
        ...group,
        warns: {
            '5493333333333': 2,
            '5493333333333@s.whatsapp.net': 3,
            'abc@lid': 2,
            '5494444444444@s.whatsapp.net': 1
        }
    };

    const agg = aggregatedWarns(g);
    console.assert(agg['5493333333333@s.whatsapp.net'] === 3, '❌ dedupe max para mismo usuario falló');
    console.assert(agg['5494444444444@s.whatsapp.net'] === 1, '❌ usuario adicional faltante');
    console.log('✅ OK\n');
}

try {
    testWarnLimitDynamic();
    testUnwarnFlow();
    testLegacyDedupAggregation();
    console.log('✅ Simulación admin completada correctamente.');
} catch (e) {
    console.error('❌ Error simulación admin:', e.message);
    process.exit(1);
}
