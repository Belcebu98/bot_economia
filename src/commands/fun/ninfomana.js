const { getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');
const { resolveJid } = require('../../utils/db');

module.exports = {
    name: 'ninfomana',
    aliases: ['ninfomano', 'salido', 'salida', 'pervertido', 'pervertida', 'satidori'],
    description: 'Calcula el nivel de perversión de alguien',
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

        const isMasculine = usedCommand.endsWith('o') || usedCommand === 'satidori';
        const title = isMasculine ? 'Test de Salido (Satidori)' : 'Test de Ninfomanía';

        const percentage = Math.floor(Math.random() * 101);

        const commentsFeminine = {
            n1: [
                '👼 Eres un ángel caído del cielo. ¡Pura inocencia! ✨',
                '👼 ¿Ninfómana? Si te pones roja solo por dar la mano.',
                '🧊 Nivel de calentura: Bajo cero en la Antártida.',
                '⛪ Creo que te has equivocado de bot, ve a rezar un rato.',
                '🕊️ Santa Rita, lo que se da no se quita... pero es que tú no das nada.'
            ],
            n2: [
                '😈 Tienes tus momentos de picardía. Un susto y te calientas.',
                '😏 Tienes cara de que te gusta el salseo... pero poco.',
                '🤫 En el fondo eres una diablilla, pero lo ocultas bien.',
                '🔥 Un par de copas y ya te pones juguetona.',
                '😈 Pervertida nivel: Principiante.'
            ],
            n3: [
                '🔥 ¡Cuidado! Estás que ardes. Se te huele el celo desde aquí.',
                '🌡️ Estás en el punto de ebullición. Alguien va a salir herido.',
                '🐈 Tienes un instinto animal que da miedo. ¡Fiera!',
                '💣 Eres una bomba de relojería a punto de estallar.',
                '🥵 Ya te has pasado el juego de la seducción. Muy top.'
            ],
            n4: [
                '🔞 NINFÓMANA TOTAL. No dejas títere con cabeza. 🚀',
                '🌪️ Eres un huracán de lujuria. ¡Pobres de tus vecinos!',
                '🌋 ¡VOLCÁN EN ERUPCIÓN! Necesitas un extinguidor ahí abajo.',
                '🧱 No hay muro que te pare. Te tiras a todo lo que se mueve.',
                '🔞 Nivel: Secretaria de Brazzers. ¡Qué barbaridad!'
            ]
        };

        const commentsMasculine = {
            n1: [
                '👼 Un santo varón. Tu mente está más limpia que una patena.',
                '🧊 Tienes la libido de un carámbano de hielo.',
                '⛪ A este paso te hacen Papa. Ni un pensamiento impuro.',
                '🧊 Estás en hibernación permanente.',
                '🕊️ Inocencia pura.'
            ],
            n2: [
                '😈 Un poco picarón sí que eres. Te ríes con los chistes verdes.',
                '😏 Se te nota el brillo en los ojos cuando ves a alguien.',
                '🤫 Eres un pervertido encubierto, pillín.',
                '🍺 Con una cerveza ya te crees Casanova.',
                '😈 Salido nivel: Aprendiz.'
            ],
            n3: [
                '🔥 ¡RECOJAN A ESTE HOMBRE! Está en celo perpetuo.',
                '🌡️ Estás echando humo por las orejas. Peligro público.',
                '🐺 ¡LOBO DETECTADO! Aulla a la luna y a todo lo que pase.',
                '💣 Eres una amenaza para la moralidad del grupo.',
                '🥵 Tu historial del navegador da miedo.'
            ],
            n4: [
                '🔞 SALIDO MÁXIMO. No puedes ni ver un cartel de publicidad. 🚀',
                '🌪️ Eres el motivo por el que se inventaron las leyes de acoso.',
                '🌋 ¡FUSIÓN NUCLEAR! Tu sola presencia sube la temperatura 10 grados.',
                '🧱 Estás para que te encierren en una celda de hielo.',
                '🔞 Nivel: El Maestro de los Sims de adultos.'
            ]
        };

        const currentComments = isMasculine ? commentsMasculine : commentsFeminine;

        let comment = '';
        if (percentage < 20) comment = currentComments.n1[Math.floor(Math.random() * currentComments.n1.length)];
        else if (percentage < 55) comment = currentComments.n2[Math.floor(Math.random() * currentComments.n2.length)];
        else if (percentage < 85) comment = currentComments.n3[Math.floor(Math.random() * currentComments.n3.length)];
        else comment = currentComments.n4[Math.floor(Math.random() * currentComments.n4.length)];


        const content = `👤 USUARIO: ${getDisplayNumber(realVictim, participants)}\n📊 NIVEL: ${percentage}%\n\n${comment}`;
        const text = style.createCard(title, content);

        const sender = m.sender || m.key.participant || m.participant || chat;
        await professionalResponse(sock, chat, text, [victim, realVictim, sender], { quoted: m });
    }
};
