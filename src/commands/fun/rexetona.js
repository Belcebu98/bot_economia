const { getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');
const { resolveJid } = require('../../utils/db');

module.exports = {
    name: 'rexetona',
    aliases: ['reshetona', 'reichetona', 'rechetona', 'rexeton', 'resheton', 'reichetón', 'recheton'],
    description: 'Calcula el nivel de Rexetona/Rexetón de alguien',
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
        const isFeminine = usedCommand.endsWith('a') || usedCommand.includes('ona');
        const title = isFeminine ? 'Test de Rexetona' : 'Test de Rexetón';

        const percentage = Math.floor(Math.random() * 101);

        const commentsFeminine = {
            c1: [
                '🎵 Escuchas a Mozart y te parece "movidito".',
                '🕯️ El reggaetón te da alergia.',
                '✨ Pura clase, nada de perreos en el suelo.',
                '🎼 Tu nivel de rexetona es inexistente.',
                '👼 Un ángel caído del cielo sin flow.'
            ],
            c2: [
                '✨ Escuchas la radio y no cambias cuando sale Maluma.',
                '👗 Te mueves un poco con el "Despacito", pero poco.',
                '✅ Tienes ritmo, pero te falta el "pikete".',
                '🎵 Alguna de Bad Bunny tienes en tu playlist.',
                '🌅 Reggaetón playero, nada fuerte.'
            ],
            c3: [
                '🍑 Ya te pones a perrear cuando llevas dos copas.',
                '🔊 Conoces los clásicos de Don Omar de memoria.',
                '🎵 El autotune es tu mejor amigo los sábados noche.',
                '💃 Tienes un flow interesante, sí señora.',
                '🔥 Empieza a notarse la rexetona que llevas dentro.'
            ],
            c4: [
                '🔥 ¡HASTA ABAJO! No perdonas un viernes de perreo.',
                '🍑 Tienes el doctorado en "Twerk" avanzado.',
                '🔊 Tu coche retumba con los bajos del último tema de Feid.',
                '🥵 Eres la pesadilla de los vecinos a las 3 AM.',
                '🔥 El suelo es tu mejor amigo cuando escuchas a Anuel.'
            ],
            c5: [
                '👑 ¡REICHETONA MÁXIMA! La brilla-brilla del barrio.',
                '🍑 Perreas hasta con el ruido del microondas.',
                '🔊 Eres la estrella de todos los vídeos de TikTok perreando.',
                '🥵 Tienes el flow tan pesado que necesitan grúa para moverte.',
                '🏆 Has completado el curso de "Rexetona de Oro". ¡Real hasta la muerte!'
            ]
        };

        const commentsMasculine = {
            c1: [
                '🎵 Escuchas a Mozart y te parece "movidito".',
                '🕯️ El reggaetón te da alergia.',
                '✨ Pura clase, nada de perreos en el suelo.',
                '🎼 Tu nivel de rexetón es inexistente.',
                '👼 Un ángel caído del cielo sin flow.'
            ],
            c2: [
                '✨ Escuchas la radio y no cambias cuando sale Maluma.',
                '🧱 Te mueves un poco con el "Despacito", pero poco.',
                '✅ Tienes ritmo, pero te falta el "pikete".',
                '🎵 Alguna de Bad Bunny tienes en tu playlist.',
                '🌅 Reggaetón playero, nada fuerte.'
            ],
            c3: [
                '🍑 Ya te pones a perrear cuando llevas dos copas.',
                '🔊 Conoces los clásicos de Don Omar de memoria.',
                '🎵 El autotune es tu mejor amigo los sábados noche.',
                '🕺 Tienes un flow interesante, sí señor.',
                '🔥 Empieza a notarse el rexetón que llevas dentro.'
            ],
            c4: [
                '🔥 ¡HASTA ABAJO! No perdonas un viernes de perreo.',
                '🍑 Tienes el doctorado en "Perreo" avanzado.',
                '🔊 Tu coche retumba con los bajos del último tema de Feid.',
                '🥵 Eres la pesadilla de los vecinos a las 3 AM.',
                '🔥 El suelo es tu mejor amigo cuando escuchas a Anuel.'
            ],
            c5: [
                '👑 ¡REICHETÓN MÁXIMO! El brilla-brilla del barrio.',
                '🍑 Perreas hasta con el ruido del microondas.',
                '🔊 Eres la estrella de todos los vídeos de TikTok perreando.',
                '🥵 Tienes el flow tan pesado que necesitan grúa para moverte.',
                '🏆 Has completado el curso de "Rexetón de Oro". ¡Real hasta la muerte!'
            ]
        };

        const comments = isFeminine ? commentsFeminine : commentsMasculine;

        let result = '';
        if (percentage < 20) result = comments.c1[Math.floor(Math.random() * comments.c1.length)];
        else if (percentage < 45) result = comments.c2[Math.floor(Math.random() * comments.c2.length)];
        else if (percentage < 75) result = comments.c3[Math.floor(Math.random() * comments.c3.length)];
        else if (percentage < 95) result = comments.c4[Math.floor(Math.random() * comments.c4.length)];
        else result = comments.c5[Math.floor(Math.random() * comments.c5.length)];

        const content = `👤 USUARIO: ${getDisplayNumber(realVictim, participants)}\n📊 NIVEL: ${percentage}%\n📝 VEREDICTO: ${result}`;
        const text = style.createCard(title, content, '¿Real hasta la muerte, oíste?');

        const sender = m.sender || m.key.participant || m.participant || chat;
        await professionalResponse(sock, chat, text, [victim, realVictim, sender], { quoted: m });
    }
};
