/**
 * Simulación local de usuarios (sin SQLite/VPS)
 *
 * Objetivo:
 * - Validar concurrencia de transferencias
 * - Validar serialización de operaciones por usuario
 * - Validar guardas de cooldown (doble claim)
 */

console.log('🧪 Simulación local de usuarios (in-memory)\n');

const users = new Map([
    ['u1', { wallet: 10000, bank: 0, gems: 0, cooldowns: {} }],
    ['u2', { wallet: 0, bank: 0, gems: 0, cooldowns: {} }],
    ['u3', { wallet: 5000, bank: 0, gems: 0, cooldowns: {} }]
]);

const locks = new Map();

async function withLocks(keys, fn) {
    const normalized = [...new Set(keys)].sort();
    const chain = [];

    for (const key of normalized) {
        const prev = locks.get(key) || Promise.resolve();
        let release;
        const current = new Promise(resolve => { release = resolve; });
        const queued = prev.then(() => current);
        locks.set(key, queued);
        chain.push({ key, prev, queued, release });
    }

    await Promise.all(chain.map(c => c.prev));

    try {
        return await fn();
    } finally {
        for (const c of chain) c.release();
        for (const c of chain) {
            Promise.resolve(c.queued).finally(() => {
                if (locks.get(c.key) === c.queued) locks.delete(c.key);
            });
        }
    }
}

function getUser(id) {
    const u = users.get(id);
    if (!u) throw new Error(`USER_NOT_FOUND:${id}`);
    return u;
}

async function tx(id, delta) {
    return withLocks([id], async () => {
        const u = getUser(id);
        u.wallet += (delta.wallet || 0);
        u.bank += (delta.bank || 0);
        u.gems += (delta.gems || 0);
        return { ...u };
    });
}

async function transfer(from, to, amount) {
    return withLocks([from, to], async () => {
        const a = getUser(from);
        const b = getUser(to);
        if (amount <= 0) throw new Error('INVALID_AMOUNT');
        if (a.wallet < amount) throw new Error('INSUFFICIENT_FUNDS');
        a.wallet -= amount;
        b.wallet += amount;
        return { from: { ...a }, to: { ...b } };
    });
}

async function claimDaily(userId, amount = 300) {
    return withLocks([`cooldown:${userId}:daily`, userId], async () => {
        const u = getUser(userId);
        const now = Date.now();
        const last = u.cooldowns.lastDaily || 0;
        const cd = 24 * 60 * 60 * 1000;

        if (now - last < cd) {
            return { ok: false, reason: 'COOLDOWN' };
        }

        u.wallet += amount;
        u.cooldowns.lastDaily = now;
        return { ok: true, wallet: u.wallet };
    });
}

async function testConcurrentTransfer() {
    console.log('1) Transferencias concurrentes...');

    // 100 transferencias de 50 (total 5000)
    const jobs = Array.from({ length: 100 }, () => transfer('u1', 'u2', 50));
    await Promise.all(jobs);

    const u1 = getUser('u1');
    const u2 = getUser('u2');

    console.assert(u1.wallet === 5000, `❌ u1 esperado 5000, actual ${u1.wallet}`);
    console.assert(u2.wallet === 5000, `❌ u2 esperado 5000, actual ${u2.wallet}`);
    console.log('✅ OK\n');
}

async function testNoOverspend() {
    console.log('2) Sin sobregiro en concurrencia...');

    // u3 tiene 5000. Lanzamos 20 intentos de 400 => solo 12 deben pasar (4800)
    const attempts = Array.from({ length: 20 }, async () => {
        try {
            await transfer('u3', 'u2', 400);
            return 1;
        } catch {
            return 0;
        }
    });

    const results = await Promise.all(attempts);
    const success = results.reduce((a, b) => a + b, 0);

    const u3 = getUser('u3');
    console.assert(success === 12, `❌ transferencias exitosas esperadas 12, actuales ${success}`);
    console.assert(u3.wallet === 200, `❌ u3 esperado 200, actual ${u3.wallet}`);
    console.assert(u3.wallet >= 0, `❌ u3 quedó negativo: ${u3.wallet}`);
    console.log('✅ OK\n');
}

async function testDailyDoubleClaim() {
    console.log('3) Doble claim daily simultáneo...');

    // 2 claims al mismo tiempo: solo 1 debe aplicar
    const [a, b] = await Promise.all([claimDaily('u1'), claimDaily('u1')]);
    const okCount = [a, b].filter(x => x.ok).length;

    console.assert(okCount === 1, `❌ claims exitosos esperados 1, actuales ${okCount}`);
    console.log('✅ OK\n');
}

async function main() {
    await testConcurrentTransfer();
    await testNoOverspend();
    await testDailyDoubleClaim();

    console.log('📊 Estado final simulado:');
    for (const [id, u] of users.entries()) {
        console.log(`- ${id}: wallet=${u.wallet}, bank=${u.bank}, gems=${u.gems}`);
    }

    console.log('\n✅ Simulación completada sin VPS/SQLite.');
}

main().catch((e) => {
    console.error('❌ Error en simulación:', e.message);
    process.exit(1);
});
