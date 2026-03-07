const { getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');
const { resolveJid } = require('../../utils/db');

module.exports = {
    name: 'pajero',
    aliases: ['pajera'],
    description: 'Calcula el nivel de pajerismo de alguien',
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

        const isFeminine = usedCommand.endsWith('a');
        const title = isFeminine ? 'Test de Pajera' : 'Test de Pajero';

        const percentage = Math.floor(Math.random() * 101);

        const commentsMasculine = {
            p1: [
                '😇 Eres un santo, no te tocas ni para rascarte.',
                '✨ Mente pura, manos limpias.',
                '🧘‍♂️ Nivel de abstinencia: Maestro Shaolin.',
                '👼 Un ángel caído del cielo.',
                '🔋 Energía acumulada al 100%.'
            ],
            p2: [
                '😏 Una a la semana no hace daño.',
                '📈 Nivel normal de un ser humano sano.',
                '✅ Mantienes el equilibrio vital.',
                '🛋️ Los domingos de lluvia son peligrosos.',
                '🕊️ Un pecador ocasional.'
            ],
            p3: [
                '✋ Te pica la mano más de la cuenta.',
                '📵 Suelta el móvil un rato, anda.',
                '🥴 Tienes la mirada un poco perdida.',
                '🧻 El gasto en papel higiénico es sospechoso.',
                '😬 Cuidado con las agujetas en el brazo.'
            ],
            p4: [
                '✊ ¡VAYA PAJERO! El brazo derecho es pura fibra.',
                '🔦 Te conocen en todas las páginas de incógnito.',
                '🥵 No puedes estar 5 minutos sin pensar en lo mismo.',
                '🤫 Tu historial de Google da miedo.',
                '🆘 Necesitas una novia urgentemente.'
            ],
            p5: [
                '🌋 ¡NIVEL DIOS PANZÓN! Eres el rey del 5 contra 1.',
                '💀 Tienes callos hasta en el alma.',
                '📉 Ceguera inminente por exceso de vicio.',
                '🏆 Has ganado el campeonato mundial de zambomba.',
                '🫠 Eres más paja que persona ya.'
            ]
        };

        const commentsFeminine = {
            p1: [
                '😇 Eres una santa, no te tocas ni para rascarte.',
                '✨ Mente pura, manos limpias.',
                '🧘‍♀️ Nivel de abstinencia: Maestra Shaolin.',
                '👼 Un ángel caído del cielo.',
                '🔋 Energía acumulada al 100%.'
            ],
            p2: [
                '😏 Una a la semana no hace daño.',
                '📈 Nivel normal de un ser humano sano.',
                '✅ Mantienes el equilibrio vital.',
                '🛋️ Los domingos de lluvia son peligrosos.',
                '🕊️ Una pecadora ocasional.'
            ],
            p3: [
                '✋ Te pica la mano más de la cuenta.',
                '📵 Suelta el móvil un rato, anda.',
                '🥴 Tienes la mirada un poco perdida.',
                '🧻 No sé yo qué haces tanto rato a solas.',
                '😬 Cuidado con el vicio, muchacha.'
            ],
            p4: [
                '✊ ¡VAYA PAJERA! No sueltas el "juguetito" ni para comer.',
                '🔦 Te conocen en todas las páginas de incógnito.',
                '🥵 No puedes estar 5 minutos sin pensar en lo mismo.',
                '🤫 Tu historial de Google da miedo.',
                '🆘 Necesitas salir un poco a que te dé el aire.'
            ],
            p5: [
                '🌋 ¡NIVEL LEYENDA! Eres la reina del vicio.',
                '💀 El satisfyer ya pide clemencia.',
                '📉 Mente totalmente corrompida.',
                '🏆 Has ganado el premio a la más activa en solitario.',
                '🫠 Eres puro fuego incontrolable.'
            ]
        };

        const comments = isFeminine ? commentsFeminine : commentsMasculine;

        let result = '';
        if (percentage < 20) result = comments.p1[Math.floor(Math.random() * comments.p1.length)];
        else if (percentage < 45) result = comments.p2[Math.floor(Math.random() * comments.p2.length)];
        else if (percentage < 75) result = comments.p3[Math.floor(Math.random() * comments.p3.length)];
        else if (percentage < 95) result = comments.p4[Math.floor(Math.random() * comments.p4.length)];
        else result = comments.p5[Math.floor(Math.random() * comments.p5.length)];


        const content = `👤 USUARIO: ${getDisplayNumber(realVictim, participants)}\n📊 NIVEL: ${percentage}%\n📝 VEREDICTO: ${result}`;
        const text = style.createCard(title, content);

        const sender = m.sender || m.key.participant || m.participant || chat;
        await professionalResponse(sock, chat, text, [victim, realVictim, sender], { quoted: m });
    }
};
