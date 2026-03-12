import { einfoPromiseResolvers, bankPromiseResolvers, betPromiseResolvers } from '../state.js';
import { winPhrases, lossPhrases } from '../phrases.js';

let isFarming = false;
let stopFarming = false;

const PREFIX = '.';
const FARM_COMMANDS = ['work', 'crime', 'slut'];

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// --- FUNCIÓN DE PARSEO (VERSIÓN FINAL Y ROBUSTA) ---

function parseCooldowns(text) {
    const cooldowns = {};
    const lines = text.split('\n');

    FARM_COMMANDS.forEach(cmd => {
        // 1. Buscar la línea específica para el comando actual.
        const commandLine = lines.find(line => {
            const cmdRegex = new RegExp(`^\\s*(?:-\\s*)?${cmd}\\b`, 'i');
            return cmdRegex.test(line);
        });

        // 2. Si se encuentra la línea, procesarla.
        if (commandLine) {
            // 2a. Comprobar si está lista.
            if (commandLine.toUpperCase().includes('LISTO') || commandLine.toUpperCase().includes('READY')) {
                cooldowns[cmd] = 0;
            } else {
                // 2b. Si no está lista, extraer el tiempo.
                const timeMatch = commandLine.match(/(?:(\d+)h\s*)?(?:(\d+)m\s*)?(?:(\d+)s)/);
                if (timeMatch) {
                    const hours = parseInt(timeMatch[1]) || 0;
                    const minutes = parseInt(timeMatch[2]) || 0;
                    const seconds = parseInt(timeMatch[3]) || 0;
                    cooldowns[cmd] = (hours * 3600 + minutes * 60 + seconds) * 1000;
                } else {
                    // Fallback por si la línea existe pero no se puede parsear el tiempo.
                    cooldowns[cmd] = 60000; // Esperar 1 min por seguridad.
                }
            }
        } else {
            // 3. Si no se encuentra la línea del comando, asumir que está listo.
            cooldowns[cmd] = 0;
        }
    });

    console.log(`[DEBUG] Cooldowns parseados: ${JSON.stringify(cooldowns)}`);
    return cooldowns;
}

function parseWalletBalance(text) {
    const match = text.match(/(?:Cartera|Wallet):\s*\$?([\d,]+)/i);
    return match ? parseInt(match[1].replace(/,/g, '')) : 0;
}

// --- FUNCIÓN DE COMUNICACIÓN ---

async function getBotResponse(sock, chatJid, command, promiseResolvers, timeout = 15000) {
    return new Promise(async (resolve) => {
        promiseResolvers.set(chatJid, resolve);
        console.log(`[COMANDO] Enviando: ${command}`);
        await sock.sendMessage(chatJid, { text: command });
        setTimeout(() => {
            if (promiseResolvers.has(chatJid)) {
                console.warn(`[TIMEOUT] No hubo respuesta para "${command}" en ${timeout / 1000}s.`);
                promiseResolvers.delete(chatJid);
                resolve('');
            }
        }, timeout);
    });
}

// --- LÓGICA DE APUESTAS ---

async function bettingCycle(sock, chatJid) {
    console.log('[APUESTA] Iniciando ciclo de apuestas...');
    let keepBetting = true;

    while (keepBetting && !stopFarming) {
        const bankText = await getBotResponse(sock, chatJid, `${PREFIX}bank`, bankPromiseResolvers);
        if (!bankText) {
            console.log('[APUESTA] No se recibió respuesta de .bank. Abortando ciclo de apuestas.');
            break;
        }

        const walletBalance = parseWalletBalance(bankText);
        if (walletBalance < 100) {
            console.log('[APUESTA] Fondos en cartera insuficientes (< 100). Finalizando ciclo de apuestas.');
            break;
        }

        const betAmount = Math.floor(walletBalance / 2);
        console.log(`[APUESTA] Saldo en cartera: ${walletBalance}. Apostando ${betAmount}`);

        const betResponse = await getBotResponse(sock, chatJid, `${PREFIX}bet ${betAmount}`, betPromiseResolvers);

        if (betResponse.includes('ganas') || betResponse.includes('won')) {
            console.log('[APUESTA] ¡Victoria!');
            const winPhrase = winPhrases[Math.floor(Math.random() * winPhrases.length)];
            await sleep(1000);
            await sock.sendMessage(chatJid, { text: winPhrase });
            await sleep(3000);
        } else {
            console.log('[APUESTA] Derrota.');
            const lossPhrase = lossPhrases[Math.floor(Math.random() * lossPhrases.length)];
            await sleep(1000);
            await sock.sendMessage(chatJid, { text: lossPhrase });
            keepBetting = false;
        }
    }
    console.log('[APUESTA] Ciclo de apuestas terminado.');
}

// --- LÓGICA PRINCIPAL DE FARMEO ---

async function mainFarmLoop(sock, chatJid) {
    console.log('[FARM] Iniciando ciclo de farmeo principal...');
    while (!stopFarming) {
        try {
            console.log('[FARM] Verificando cooldowns con .einfo...');
            const einfoText = await getBotResponse(sock, chatJid, `${PREFIX}einfo`, einfoPromiseResolvers);
            if (!einfoText) {
                console.warn('[FARM] No se obtuvo respuesta de .einfo. Reintentando en 1 minuto.');
                await sleep(60000);
                continue;
            }

            const cooldowns = parseCooldowns(einfoText);
            const allReady = FARM_COMMANDS.every(cmd => (cooldowns[cmd] || 0) === 0);

            if (allReady) {
                console.log('[FARM] ¡Todos los comandos listos! Ejecutando secuencia de farmeo.');
                for (const cmd of FARM_COMMANDS) {
                    if (stopFarming) break;
                    console.log(`[FARM] Ejecutando: ${PREFIX}${cmd}`)
                    await sock.sendMessage(chatJid, { text: `${PREFIX}${cmd}` });
                    await sleep(3000);
                }

                if (!stopFarming) {
                    await sleep(5000);
                    await bettingCycle(sock, chatJid);
                }

                console.log('[FARM] Ciclo de acción completado. Asegurando ganancias finales.');
                await sock.sendMessage(chatJid, { text: `${PREFIX}deposit all` });
                console.log('[FARM] Esperando 10s para el próximo ciclo de verificación...');
                await sleep(10000);

            } else {
                const waitTimes = FARM_COMMANDS.map(cmd => cooldowns[cmd] || 0);
                const maxWait = Math.max(...waitTimes);
                const waitMinutes = Math.ceil(maxWait / 60000);
                
                console.log(`[FARM] Comandos en cooldown. Esperando ~${waitMinutes} minuto(s) para el siguiente ciclo.`);
                await sleep(maxWait + 5000);
            }

        } catch (error) {
            console.error('[ERROR] Error en el ciclo principal de farmeo:', error);
            console.log('[REINTENTO] El ciclo se reanudará en 1 minuto.');
            await sleep(60000);
        }
    }
    isFarming = false;
    stopFarming = false;
    console.log('[FARM] Bucle de farmeo detenido por el usuario.');
}

// --- COMANDO DE INICIO/DETENCIÓN ---

export default {
    name: 'farm',
    description: 'Inicia o detiene el farmeo automático y el ciclo de apuestas.',
    async execute(sock, chatJid) {
        if (!isFarming) {
            isFarming = true;
            stopFarming = false;
            await sock.sendMessage(chatJid, { text: '✅ Ciclo de farmeo y apuestas iniciado.' });
            mainFarmLoop(sock, chatJid).catch(err => {
                console.error("Error fatal en mainFarmLoop:", err);
                isFarming = false;
            });
        } else {
            stopFarming = true;
            await sock.sendMessage(chatJid, { text: '🛑 El ciclo de farmeo se detendrá. Espera a que termine la acción actual.' });
        }
    },
};