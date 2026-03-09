const { professionalResponse, getCleanNumber, getDisplayNumber, getCachedMetadataOnly } = require('../../utils/group');
const style = require('../../utils/style');
const { getUserEconomy, parseAmount, executeTransactionSafe } = require('../../utils/economy');
const logger = require('../../utils/logger');

// Almacenamiento en memoria para partidas activas
// Estructura: { chatId: { status: 'waiting|playing', bet: number, players: { jid: { cartón, aciertos } }, balls: [], timer: null } }
const activeBingos = new Map();

module.exports = {
    name: 'bingo',
    aliases: ['bg'],
    description: 'Juego de Bingo grupal con apuestas.',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const sender = m.sender || m.key.participant || m.participant;
        const userNum = getCleanNumber(sender);

        if (!chat.endsWith('@g.us')) {
            return professionalResponse(sock, chat, '❌ El Bingo solo está disponible en grupos.', [sender], { quoted: m });
        }

        const subCommand = args[0]?.toLowerCase();

        // --- 1. LÓGICA DE INICIO ---
        if (!subCommand || !isNaN(parseInt(subCommand))) {
            if (activeBingos.has(chat)) {
                const game = activeBingos.get(chat);
                return professionalResponse(sock, chat, `⚠️ Hay un Bingo en curso (${game.status === 'waiting' ? 'Inscripciones' : 'Sorteo'}).\nUsa *!bingo join* para unirte o espera a que termine.`, [sender], { quoted: m });
            }

            const bet = parseAmount(args[0] || '500', 1000000); // Default 500, max 1M
            if (!bet || bet < 100) return professionalResponse(sock, chat, '❌ La apuesta mínima es de 100 🪙.', [sender], { quoted: m });

            const userProfile = getUserEconomy(userNum);
            if (!userProfile || userProfile.economy.wallet < bet) {
                return professionalResponse(sock, chat, `❌ No tienes suficiente dinero. Necesitas ${bet.toLocaleString()} 🪙.`, [sender], { quoted: m });
            }

            // Iniciar partida
            activeBingos.set(chat, {
                status: 'waiting',
                bet,
                players: {},
                balls: [],
                host: sender,
                startTime: Date.now()
            });

            // Unir al creador automáticamente
            await joinPlayer(sock, chat, sender, userNum, bet, m);

            const timerSecs = 60;
            const text = style.createCard('🎰 NUEVO BINGO 🎰',
                `💰 Apuesta: ${bet.toLocaleString()} 🪙\n` +
                `⏳ Tiempo para unirse: ${timerSecs} segundos\n\n` +
                `Escribe *!bingo join* para participar.`
            );

            await sock.sendMessage(chat, { text }, { quoted: m });

            // Timer de inicio
            setTimeout(() => startGame(sock, chat), timerSecs * 1000);
            return;
        }

        // --- 2. LÓGICA DE UNIRSE ---
        if (subCommand === 'join') {
            const game = activeBingos.get(chat);
            if (!game) return professionalResponse(sock, chat, '❌ No hay ningún Bingo iniciado. Usa *!bingo [apuesta]* para empezar uno.', [sender], { quoted: m });
            if (game.status !== 'waiting') return professionalResponse(sock, chat, '❌ Ya no puedes unirte, el sorteo ha comenzado.', [sender], { quoted: m });
            if (game.players[sender]) return professionalResponse(sock, chat, '⚠️ Ya estás en la partida.', [sender], { quoted: m });

            const userProfile = getUserEconomy(userNum);
            if (!userProfile || userProfile.economy.wallet < game.bet) {
                return professionalResponse(sock, chat, `❌ Saldo insuficiente. Necesitas ${game.bet.toLocaleString()} 🪙.`, [sender], { quoted: m });
            }

            await joinPlayer(sock, chat, sender, userNum, game.bet, m);
            return;
        }

        // --- 3. VER CARTÓN ---
        if (subCommand === 'card' || subCommand === 'carton') {
            const game = activeBingos.get(chat);
            if (!game || !game.players[sender]) return;

            const cardStr = renderCard(game.players[sender].card, game.balls);
            await professionalResponse(sock, chat, style.createCard('📄 TU CARTÓN', cardStr), [sender], { quoted: m });
            return;
        }
    }
};

/**
 * Une a un jugador a la partida
 */
async function joinPlayer(sock, chat, sender, userNum, bet, m) {
    const game = activeBingos.get(chat);
    if (!game) return;

    // Cobrar apuesta
    await executeTransactionSafe(userNum, { wallet: -bet });

    // Generar cartón (5x5, números 1-75)
    const card = generateBingoCard();
    game.players[sender] = { card, hits: 0, lineWon: false };

    const participants = getCachedMetadataOnly(chat)?.participants || [];
    const name = getDisplayNumber(sender, participants);

    logger.info(`[Bingo] ${name} se unió con ${bet} en ${chat}`);

    if (m.message?.conversation?.includes('join')) {
        await sock.sendMessage(chat, { react: { text: '🎟️', key: m.key } });
    }
}

/**
 * Genera un cartón de bingo 5x5 estándar (B-I-N-G-O)
 */
function generateBingoCard() {
    const ranges = [
        [1, 15], [16, 30], [31, 45], [46, 60], [61, 75]
    ];
    const card = [];
    for (let i = 0; i < 5; i++) {
        const col = [];
        const [min, max] = ranges[i];
        while (col.length < 5) {
            const num = Math.floor(Math.random() * (max - min + 1)) + min;
            if (!col.includes(num)) col.push(num);
        }
        col.sort((a, b) => a - b);
        card.push(col);
    }
    // Espacio libre en el centro (opcional, aquí lo pondremos como 0)
    card[2][2] = 0;
    return card;
}

/**
 * Renderiza el cartón con los aciertos marcados
 */
function renderCard(card, balls) {
    let text = ' B     I     N     G     O\n';
    text += '---------------------------\n';
    for (let r = 0; r < 5; r++) {
        let row = '';
        for (let c = 0; c < 5; c++) {
            const num = card[c][r];
            if (num === 0) {
                row += ' ✨  ';
            } else {
                const isHit = balls.includes(num);
                row += (isHit ? '✅' : num.toString().padStart(2, '0')) + '  ';
            }
        }
        text += row + '\n';
    }
    return text;
}

/**
 * Inicia el sorteo de números
 */
async function startGame(sock, chat) {
    const game = activeBingos.get(chat);
    if (!game) return;

    const playerCount = Object.keys(game.players).length;
    if (playerCount < 2) {
        // Cancelar si solo hay uno
        const hostNum = getCleanNumber(game.host);
        await executeTransactionSafe(hostNum, { wallet: game.bet });
        activeBingos.delete(chat);
        return sock.sendMessage(chat, { text: '⚠️ Bingo cancelado por falta de participantes (mínimo 2). Se ha devuelto la apuesta.' });
    }

    game.status = 'playing';
    const totalPot = game.bet * playerCount;

    await sock.sendMessage(chat, { text: style.createCard('🎱 EL SORTEO COMIENZA', `Total Jugadores: ${playerCount}\n💰 Bote Total: ${totalPot.toLocaleString()} 🪙\n\n¡Mucha suerte a todos!`) });

    const availableBalls = Array.from({ length: 75 }, (_, i) => i + 1);

    const interval = setInterval(async () => {
        if (!activeBingos.has(chat)) return clearInterval(interval);

        const ballIdx = Math.floor(Math.random() * availableBalls.length);
        const ball = availableBalls.splice(ballIdx, 1)[0];
        game.balls.push(ball);

        // Verificar ganadores
        let winnerBingo = null;
        let winnerLine = null;

        for (const [jid, data] of Object.entries(game.players)) {
            const card = data.card;

            // Comprobar Bingo
            let hasBingo = true;
            for (let c = 0; c < 5; c++) {
                for (let r = 0; r < 5; r++) {
                    const num = card[c][r];
                    if (num !== 0 && !game.balls.includes(num)) hasBingo = false;
                }
            }
            if (hasBingo) { winnerBingo = jid; break; }

            // Comprobar Línea (solo si no se ha ganado ya)
            if (!game.lineWon) {
                for (let r = 0; r < 5; r++) {
                    let hasLine = true;
                    for (let c = 0; c < 5; c++) {
                        const num = card[c][r];
                        if (num !== 0 && !game.balls.includes(num)) hasLine = false;
                    }
                    if (hasLine) { winnerLine = jid; break; }
                }
            }
        }

        // --- EVENTOS DE PREMIO ---
        if (winnerLine && !game.lineWon) {
            game.lineWon = true;
            const linePrize = Math.floor(totalPot * 0.2);
            await executeTransactionSafe(getCleanNumber(winnerLine), { wallet: linePrize });
            const name = getDisplayNumber(winnerLine, []);
            await sock.sendMessage(chat, { text: `🎉 *¡LÍNEA!* @${winnerLine.split('@')[0]} ha completado una línea y gana ${linePrize.toLocaleString()} 🪙!`, mentions: [winnerLine] });
        }

        if (winnerBingo) {
            clearInterval(interval);
            const bingoPrize = game.lineWon ? Math.floor(totalPot * 0.8) : totalPot;
            await executeTransactionSafe(getCleanNumber(winnerBingo), { wallet: bingoPrize });
            const name = getDisplayNumber(winnerBingo, []);

            const winText = style.createCard('🏆 ¡BINGO! 🏆',
                `Ganador: @${winnerBingo.split('@')[0]}\n` +
                `Premio: ${bingoPrize.toLocaleString()} 🪙\n\n` +
                `Números cantados: ${game.balls.length}`
            );

            await sock.sendMessage(chat, { text: winText, mentions: [winnerBingo] });
            activeBingos.delete(chat);
            return;
        }

        // Notificar bola
        if (game.balls.length % 5 === 0 || game.balls.length === 1) {
            await sock.sendMessage(chat, { text: `🎱 Bola cantada: *[ ${ball} ]*\nÚltimas: ${game.balls.slice(-5).join(' - ')}` });
        }

    }, 10000); // Cada 10 segundos una bola
}
