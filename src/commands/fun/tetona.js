const { getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');
const { resolveJid } = require('../../utils/db');

module.exports = {
    name: 'tetona',
    aliases: ['tetas', 'pechos', 'pechotes', 'pectoral', 'pectorales'],
    description: 'Calcula el nivel de pecho de alguien',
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

        const isMasculine = usedCommand.includes('pectoral');
        const title = isMasculine ? 'Test de Pectorales' : 'Test de Pecho';

        const percentage = Math.floor(Math.random() * 101);

        const commentsFeminine = {
            t1: [
                '🥚 Huevos fritos (A)',
                '🧹 Plana como una tabla de planchar.',
                '🍋 Limoncitos recién salidos.',
                '📏 Nivel: Espalda con pezones.',
                '🍳 Se te han pegado los huevos a la sartén.'
            ],
            t2: [
                '🍊 Manzanitas (B)',
                '👊 Tamaño puño, lo justo para la mano.',
                '🍐 Peras de San Juan, pequeñitas pero dulces.',
                '✅ Lo suficiente para no dormir boca abajo.',
                '🍊 Un par de mandarinas bien puestas.'
            ],
            t3: [
                '🥥 Cocos (C)',
                '🍈 Melones gallegos, muy buen ver.',
                '🏐 Un par de balones de voley.',
                '🔥 ¡Vaya par de razones para quedarse!',
                '🥥 Dos cocos bien hermosos.'
            ],
            t4: [
                '🍉 Sandías gigantes (D/E)',
                '🚛 ¡Cuidado que vuelcas! ¡Vaya airbags!',
                '🐄 Nivel: Central Lechera Asturiana.',
                '🏗️ Necesitas un arnés de seguridad para eso.',
                '🐋 ¡Eso no son tetas, son dos planetas!'
            ]
        };

        const commentsMasculine = {
            t1: [
                '💀 Estás en los huesos, compañero.',
                '🦴 Nivel: Esqueleto de museo.',
                '📏 Pecho palomo, pero hacia dentro.',
                '💨 Un soplido y sales volando.',
                '🚫 Musculatura no encontrada.'
            ],
            t2: [
                '💪 Algo de forma hay, pero falta gimnasio.',
                '✅ Pecho normal, de persona que camina.',
                '📈 En proceso de carga...',
                '🧱 Tienes una base, ahora mete kilos.',
                '👍 Marcando un poco el torso.'
            ],
            t3: [
                '🦍 ¡Vaya gorila! Esos pectorales tienen vida propia.',
                '🔥 ¡Eso sí es un buen muro de contención!',
                '🧱 Tienes dos placas de acero ahí puestas.',
                '🏛️ Pareces una estatua griega tallada a mano.',
                '🏋️‍♂️ Se nota que le das fuerte al press de banca.'
            ],
            t4: [
                '🌋 ¡NIVEL ARNOLD! Vas a reventar la camiseta.',
                '🚛 ¡Cuidado que no cabes por la puerta!',
                '🏗️ Necesitas licencia de obras para llevar ese torso.',
                '🦖 ¡Es un T-Rex! ¡Qué barbaridad de pecho!',
                '🪐 Tienes tu propio campo gravitatorio de puro músculo.'
            ]
        };

        const comments = isMasculine ? commentsMasculine : commentsFeminine;

        let size = '';
        if (percentage < 20) size = comments.t1[Math.floor(Math.random() * comments.t1.length)];
        else if (percentage < 45) size = comments.t2[Math.floor(Math.random() * comments.t2.length)];
        else if (percentage < 75) size = comments.t3[Math.floor(Math.random() * comments.t3.length)];
        else size = comments.t4[Math.floor(Math.random() * comments.t4.length)];


        const content = `👤 USUARIO: ${getDisplayNumber(realVictim, participants)}\n📊 NIVEL: ${percentage}%\n🍒 RESULTADO: ${size}`;
        const text = style.createCard(title, content);

        const sender = m.sender || m.key.participant || m.participant || chat;
        await professionalResponse(sock, chat, text, [victim, realVictim, sender], { quoted: m });
    }
};
