const { getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');
const { resolveJid } = require('../../utils/db');

module.exports = {
    name: 'micropene',
    aliases: ['pene', 'rabo', 'pito', 'pochola', 'micropochola'],
    description: 'Calcula el tamaño del rabo/pochola de alguien',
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

        const isFeminine = usedCommand.includes('pochola');
        const title = isFeminine ? 'Test de Pochola' : 'Test de Rabo';

        // Generar tamaño al azar entre 1 y 35 cm para más rango
        const size = Math.floor(Math.random() * 35) + 1;

        const commentsMasculine = {
            tiny: [
                '🤏 ¡HAY QUE USAR MICROSCOPIO! 🔬',
                '🧐 ¿Seguro que no es un grano de arroz?',
                '🤏 Eso no es un rabo, es un botón de encendido.',
                '👀 He visto hormigas con más rabo que tú.',
                '📉 El mercado está a la baja, pero lo tuyo es excesivo.'
            ],
            small: [
                '🤏 Bueno, algo es algo...',
                '🧱 Al menos sirve para hacer puntería.',
                '🌭 Un perrito caliente... tamaño cocktail.',
                '📏 No llega a los dos dígitos, qué pena.',
                '🤏 Chiquita pero juguetona (dicen).'
            ],
            average: [
                '🍆 Promedio, nada mal.',
                '⚖️ En el equilibrio está la virtud.',
                '✅ No asusta, pero cumple.',
                '🥖 Una barra de pan normalita.',
                '👍 Lo estándar, ni más ni menos.'
            ],
            big: [
                '🚀 ¡Vaya manguera llevas ahí!',
                '🔥 ¡Eso sí es un buen brazo de gitano!',
                '🔨 ¿Necesitas licencia de armas para eso?',
                '🐎 Alguien ha estado comiendo mucha alfalfa.',
                '🍌 ¡Eso no es una banana, es un plátano de Canarias!'
            ],
            monster: [
                '🐋 ¡DIOS MÍO! ¿CÓMO CAMINAS CON ESO? 🏗️',
                '🚒 ¡Llamen a los bomberos! ¡Se le ha caído un tronco encima!',
                '🐘 ¿Es una trompa o qué es eso?',
                '🏗️ Necesitas un remolque para llevar eso.',
                '🪐 Tiene su propio campo gravitatorio.'
            ]
        };

        const commentsFeminine = {
            tiny: [
                '🤏 ¡HAY QUE USAR MICROSCOPIO! 🔬',
                '🧐 ¿Seguro que no es una picadura de mosquito?',
                '🤏 Eso no es una pochola, es un punto y aparte.',
                '👀 He visto hormigas con más profundidad que tú.',
                '📉 Nivel de relieve: Llanura de Castilla.'
            ],
            small: [
                '🤏 Bueno, algo es algo...',
                '🧱 Discreta y elegante.',
                '🍑 Un melocotón... tamaño uva.',
                '📏 Pequeñita pero matona.',
                '✨ Todo cabe en un tarro pequeño.'
            ],
            average: [
                '🍑 Promedio, nada mal.',
                '⚖️ En el equilibrio está la virtud.',
                '✅ No asusta, pero cumple.',
                '🍩 Un donut bien horneado.',
                '👍 Lo estándar, ni más ni menos.'
            ],
            big: [
                '🚀 ¡Vaya entrada triunfal!',
                '🔥 ¡Eso sí es un buen pozo de los deseos!',
                '🔨 ¿Necesitas un mapa para moverte por ahí?',
                '🌊 Cuidado no se pierda nadie ahí dentro.',
                '🍑 ¡Vaya monumento llevas delante!'
            ],
            monster: [
                '🐋 ¡DIOS MÍO! ¿CÓMO CAMINAS CON ESO? 🏗️',
                '🚒 ¡Llamen a los guardacostas! ¡Se ha abierto una falla tectónica!',
                '🕳️ ¿Eso es el Gran Cañón del Colorado?',
                '🏗️ Necesitas señales de tráfico para orientar al personal.',
                '🪐 Tiene su propio código postal.'
            ]
        };

        const currentComments = isFeminine ? commentsFeminine : commentsMasculine;

        let comment = '';
        if (size < 5) comment = currentComments.tiny[Math.floor(Math.random() * currentComments.tiny.length)];
        else if (size < 12) comment = currentComments.small[Math.floor(Math.random() * currentComments.small.length)];
        else if (size < 19) comment = currentComments.average[Math.floor(Math.random() * currentComments.average.length)];
        else if (size < 28) comment = currentComments.big[Math.floor(Math.random() * currentComments.big.length)];
        else comment = currentComments.monster[Math.floor(Math.random() * currentComments.monster.length)];


        const label = isFeminine ? 'PROFUNDIDAD' : 'TAMAÑO';
        const content = `👤 USUARIO: ${getDisplayNumber(realVictim, participants)}\n📏 ${label}: ${size} cm\n\n${comment}`;
        const text = style.createCard(title, content);

        const sender = m.sender || m.key.participant || m.participant || chat;
        await professionalResponse(sock, chat, text, [victim, realVictim, sender], { quoted: m });
    }
};
