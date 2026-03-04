const axios = require('axios');

async function testConnectivity() {
    const apis = [
        { name: 'Lolhuman (Free)', url: 'https://api.lolhuman.xyz/api/ytplay?apikey=free&query=despacito' },
        { name: 'Botcahx', url: 'https://api.botcahx.eu.org/api/download/ytmp3?url=https://www.youtube.com/watch?v=kJQP7kiw5Fk' },
        { name: 'Yanzbotz', url: 'https://api.yanzbotz.my.id/api/downloader/youtube?url=https://www.youtube.com/watch?v=kJQP7kiw5Fk' },
        { name: 'Betabotz', url: 'https://api.betabotz.org/api/download/ytmp3?url=https://www.youtube.com/watch?v=kJQP7kiw5Fk' },
        { name: 'Google (DNS Test)', url: 'https://8.8.8.8' }
    ];

    console.log('🚀 Iniciando Diagnóstico de Red en VPS...\n');

    for (const api of apis) {
        try {
            console.log(`📡 Probando ${api.name}...`);
            const start = Date.now();
            const res = await axios.get(api.url, { timeout: 10000 });
            const duration = Date.now() - start;
            console.log(`✅ ${api.name} responde en ${duration}ms (Estado: ${res.status})`);
        } catch (e) {
            console.log(`❌ ${api.name} FALLÓ: ${e.message}`);
            if (e.response) {
                console.log(`   Detalle: Código ${e.response.status}`);
            }
        }
    }

    console.log('\n--- Fin del Diagnóstico ---');
}

testConnectivity();
