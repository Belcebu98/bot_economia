const { getCleanNumber, getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');

module.exports = {
    name: 'tonto',
    aliases: ['tonta', 'idiota', 'estupido', 'estupida'],
    description: 'Calcula el nivel de tontería de alguien',
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        const victim = getTarget(m);
        const usedCommand = m.body.slice(1).trim().split(' ')[0].toLowerCase();

        // Determinar género basado en el comando usado
        const isFeminine = usedCommand.endsWith('a');
        const title = isFeminine ? 'Test de Tonta' : 'Test de Tonto';

        const percentage = Math.floor(Math.random() * 101);

        const commentsMasculine = {
            t1: [
                '🧠 Eres un genio incomprendido.',
                '📚 Inteligencia nivel NASA.',
                '🤓 Tu cerebro brilla por su ausencia... de fallos.',
                '🧠 Casi superas a Einstein.',
                '✨ Mente brillante, nada de tonto.'
            ],
            t2: [
                '🤔 Tienes tus momentos, pero vas bien.',
                '💡 Una bombilla que a veces parpadea.',
                '✅ Nivel de tontería aceptable para la vida diaria.',
                '😅 A veces se te olvida dónde dejas las llaves.',
                '📉 Inteligencia estable.'
            ],
            t3: [
                '🤡 Ya estás empezando a decir tonterías.',
                '🛹 Te falta un hervor, chaval.',
                '🥴 ¿Te caíste de la cuna de pequeño?',
                '🧱 Tienes la inteligencia de un ladrillo.',
                '🤦‍♂️ A veces das un poco de pena.'
            ],
            t4: [
                '🤪 ¡MENUDO TONTO! No sabes ni atarte los cordones.',
                '🍭 Te regalan un caramelo y te lo comes con papel.',
                '🧠 Tu cerebro está de vacaciones permanentes.',
                '🎪 Ere el payaso oficial del grupo.',
                '🆘 Necesitas ayuda urgente para cruzar la calle.'
            ],
            t5: [
                '🌋 ¡NIVEL LEYENDA! Eres el rey de los tontos.',
                '🦤 Tienes menos luces que un barco pirata.',
                '🚫 No te cabe una tontería más en el cuerpo.',
                '🏆 Has ganado el premio Nobel a la estupidez.',
                '🫠 Eres tonto hasta para respirar.'
            ]
        };

        const commentsFeminine = {
            t1: [
                '🧠 Eres una genia incomprendida.',
                '📚 Inteligencia nivel NASA.',
                '🤓 Tu cerebro brilla por su ausencia... de fallos.',
                '🧠 Casi superas a Marie Curie.',
                '✨ Mente brillante, nada de tonta.'
            ],
            t2: [
                '🤔 Tienes tus momentos, pero vas bien.',
                '💡 Una bombilla que a veces parpadea.',
                '✅ Nivel de tontería aceptable para la vida diaria.',
                '😅 A veces se te olvida dónde dejas las llaves.',
                '📉 Inteligencia estable.'
            ],
            t3: [
                '🤡 Ya estás empezando a decir tonterías.',
                '🛹 Te falta un hervor, muchacha.',
                '🥴 ¿Te caíste de la cuna de pequeña?',
                '🧱 Tienes la inteligencia de un ladrillo.',
                '🤦‍♀️ A veces das un poco de pena.'
            ],
            t4: [
                '🤪 ¡MENUDA TONTA! No sabes ni atarte los cordones.',
                '🍭 Te regalan un caramelo y te lo comes con papel.',
                '🧠 Tu cerebro está de vacaciones permanentes.',
                '🎪 Eres la payasa oficial del grupo.',
                '🆘 Necesitas ayuda urgente para cruzar la calle.'
            ],
            t5: [
                '🌋 ¡NIVEL LEYENDA! Eres la reina de las tontas.',
                '🦤 Tienes menos luces que un barco pirata.',
                '🚫 No te cabe una tontería más en el cuerpo.',
                '🏆 Has ganado el premio Nobel a la estupidez.',
                '🫠 Eres tonta hasta para respirar.'
            ]
        };

        const comments = isFeminine ? commentsFeminine : commentsMasculine;

        let result = '';
        if (percentage < 20) result = comments.t1[Math.floor(Math.random() * comments.t1.length)];
        else if (percentage < 45) result = comments.t2[Math.floor(Math.random() * comments.t2.length)];
        else if (percentage < 75) result = comments.t3[Math.floor(Math.random() * comments.t3.length)];
        else if (percentage < 95) result = comments.t4[Math.floor(Math.random() * comments.t4.length)];
        else result = comments.t5[Math.floor(Math.random() * comments.t5.length)];

        let participants = [];
        if (chat.endsWith('@g.us')) {
            const meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
        }

        const content = `👤 USUARIO: ${getDisplayNumber(victim, participants)}\n📊 NIVEL: ${percentage}%\n📝 VEREDICTO: ${result}`;
        const text = style.createCard(title, content);

        await professionalResponse(sock, chat, text, [victim], { quoted: m });
    }
};
