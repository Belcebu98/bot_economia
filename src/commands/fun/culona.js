const { getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');
const { resolveJid } = require('../../utils/db');

module.exports = {
    name: 'culona',
    aliases: ['culo', 'ass', 'culon'],
    description: 'Calcula el nivel de culo de alguien',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const victim = getTarget(m);

        let participants = [];
        if (chat.endsWith('@g.us')) {
            const meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
        }

        // --- 🔎 RESOLUCIÓN DE IDENTIDAD ---
        let realVictim = resolveJid(victim);
        if (realVictim.endsWith('@lid') && participants.length > 0) {
            const p = participants.find(p => p.lid === realVictim || p.id === realVictim);
            if (p && p.id.endsWith('@s.whatsapp.net')) realVictim = p.id;
        }
        const usedCommand = m.body.slice(1).trim().split(' ')[0].toLowerCase();

        const isMasculine = usedCommand === 'culon';
        const title = isMasculine ? 'Test de Culón' : 'Test de Culona';

        const percentage = Math.floor(Math.random() * 101);

        const commentsFeminine = {
            c1: [
                '🕳️ ¡No tienes nada! Pareces una tabla de planchar... 🧹',
                '🕳️ Tienes el culo para dentro, compañera.',
                '🧹 Nivel: Carpeta de 500 folios.',
                '💨 Te sientas en un banco y te deslizas por el hueco.',
                '📏 ¿Dónde acaba la espalda? No lo tengo claro.'
            ],
            c2: [
                '🍑 Un culito discreto, pero apañado. ✨',
                '🍑 Tamaño estándar, práctico para el día a día.',
                '✅ No destaca, pero tampoco falta.',
                '🍑 Un par de uvas pasas con futuro.',
                '👊 Pequeñito pero matón.'
            ],
            c3: [
                '🍑 ¡Vaya melocotón! Está en su punto. 🔥',
                '🔥 ¡Eso sí es una buena defensa!',
                '🍐 Tienes buena "retaguardia", sí señora.',
                '🍑 Un culito que da gusto ver.',
                '📈 Los valores del mercado están subiendo por tu culpa.'
            ],
            c4: [
                '🚛 ¡Cuidado que viene el camión! ¡Vaya culazo! 💨',
                '📦 ¡Vaya paquete llevas detrás!',
                '🔥 ¡Eso no es un culo, es un monumento nacional!',
                '🚛 Tienes que llevar la señal de "vehículo largo" pegada.',
                '📦 ¡Vaya estantería para dejar las copas!'
            ],
            c5: [
                '🌋 ¡ES UN VOLCÁN! ¡Eso tiene gravedad propia! 🪐',
                '🪐 ¡Acabo de ver a un satélite orbitando tu culo!',
                '🏗️ Necesitas dos sillas para sentarte.',
                '🐋 ¡Es una ballena azul! ¡Qué barbaridad!',
                '🛑 ¡PELIGRO! ¡Derrumbes posibles por exceso de peso!'
            ]
        };

        const commentsMasculine = {
            c1: [
                '🕳️ ¡No tienes nada! Pareces una tabla de planchar... 🧹',
                '🕳️ Tienes el culo para dentro, compañero.',
                '🧹 Nivel: Carpeta de 500 folios.',
                '💨 Te sientas en un banco y te deslizas por el hueco.',
                '📏 Tu espalda llega hasta los talones.'
            ],
            c2: [
                '🍑 Un culito discreto, pero apañado. ✨',
                '🍑 Tamaño estándar, práctico para el día a día.',
                '✅ No destaca, pero tampoco falta.',
                '👊 Pequeñito pero matón.'
            ],
            c3: [
                '🍑 ¡Vaya melocotón! Está en su punto. 🔥',
                '🔥 ¡Eso sí es una buena defensa!',
                '🍐 Tienes buena "retaguardia", sí señor.',
                '📈 Los valores del mercado están subiendo por tu culpa.'
            ],
            c4: [
                '🚛 ¡Cuidado que viene el camión! ¡Vaya culazo! 💨',
                '📦 ¡Vaya paquete llevas detrás!',
                '🔥 ¡Eso no es un culo, es un monumento nacional!',
                '🚛 Tienes que llevar la señal de "vehículo largo" pegada.'
            ],
            c5: [
                '🌋 ¡ES UN VOLCÁN! ¡Eso tiene gravedad propia! 🪐',
                '🏗️ Necesitas dos sillas para sentarte.',
                '🐋 ¡Es una ballena azul! ¡Qué barbaridad!',
                '🛑 ¡PELIGRO! ¡Derrumbes posibles por exceso de peso!'
            ]
        };

        const currentComments = isMasculine ? commentsMasculine : commentsFeminine;

        let result = '';
        if (percentage < 20) result = currentComments.c1[Math.floor(Math.random() * currentComments.c1.length)];
        else if (percentage < 45) result = currentComments.c2[Math.floor(Math.random() * currentComments.c2.length)];
        else if (percentage < 75) result = currentComments.c3[Math.floor(Math.random() * currentComments.c3.length)];
        else if (percentage < 95) result = currentComments.c4[Math.floor(Math.random() * currentComments.c4.length)];
        else result = currentComments.c5[Math.floor(Math.random() * currentComments.c5.length)];


        const content = `👤 USUARIO: ${getDisplayNumber(realVictim, participants)}\n📊 NIVEL: ${percentage}%\n📝 VEREDICTO: ${result}`;
        const text = style.createCard(title, content);

        const sender = m.sender || m.key.participant || m.participant || chat;
        await professionalResponse(sock, chat, text, [victim, realVictim, sender], { quoted: m });
    }
};
