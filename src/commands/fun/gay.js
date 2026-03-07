const { getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');
const { resolveJid } = require('../../utils/db');

module.exports = {
    name: 'gay',
    aliases: ['maricon', 'maricona', 'lesbiana'],
    description: 'Calcula el nivel de gay/lesbiana de alguien',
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

        const isFeminine = usedCommand.endsWith('a') || usedCommand === 'lesbiana';
        const title = isFeminine ? 'Test de Lesbiana' : 'Test de Gay';

        const percentage = Math.floor(Math.random() * 101);

        const commentsMasculine = {
            g1: [
                '🏳️‍🌈 Casi hetero, pero te vigilo... 🤨',
                '🧐 Macho alfa pecho peludo (o eso dices).',
                '🛡️ El escudo de la heterosexualidad es fuerte en ti.',
                '🦾 Nivel de masculinidad: Tanque soviético.',
                '🤨 Te gusta el fútbol y la cerveza, nada sospechoso.'
            ],
            g2: [
                '🏳️‍🌈 Tienes tus dudas, ¿eh? Te gusta el rosa a escondidas.',
                '🌈 Escuchas a Taylor Swift cuando nadie te ve.',
                '👀 Un poco sospechoso... ese peinado es demasiado perfecto.',
                '🤔 Mmmm, ese "no homo" sonó un poco flojo.',
                '💅 Ya has empezado a cuidar tu skin care.'
            ],
            g3: [
                '🏳️‍🌈 El arcoíris fluye por tus venas. ¡Sal del armario ya!',
                '🦄 Te falta el unicornio y ya tienes el kit completo.',
                '🌈 Tu radar está a tope. Te gusta el brillo y lo sabes.',
                '💖 Ya no puedes ocultarlo más, ¡el estilo te delata!',
                '🧜‍♂️ Eres la sirenita del grupo, ¡qué divinidad!'
            ],
            g4: [
                '🏳️‍🌈 ¡Súper Gay! Eres la reina del desfile. 👑',
                '👑 La corona de diamantes te queda espectacular.',
                '🌈 ¡FANTASÍA TOTAL! Brillas más que una bola de discoteca.',
                '🌟 Eres oficialmente el icono LGTB del grupo.',
                '🎭 ¡Arriba esas plumas! Eres puro espectáculo.'
            ]
        };

        const commentsFeminine = {
            g1: [
                '🏳️‍🌈 Casi hetero, pero te vigilo... 🤨',
                '🌸 Muy femenina, nada sospechoso por aquí.',
                '🛡️ El escudo de la heterosexualidad es fuerte en ti.',
                '👗 Nivel de feminidad: Princesa de cuento.',
                '🤨 Te gusta el maquillaje y las románticas, nada sospechoso.'
            ],
            g2: [
                '🏳️‍🌈 Tienes tus dudas, ¿eh? Te gustan las camisas de cuadros.',
                '🌈 Escuchas a Girl in Red cuando nadie te ve.',
                '👀 Un poco sospechoso... ese corte de pelo es muy "moderno".',
                '🤔 Mmmm, ese "solo somos amigas" sonó poco convincente.',
                '⚽ Te está empezando a gustar demasiado el fútbol femenino.'
            ],
            g3: [
                '🏳️‍🌈 El arcoíris fluye por tus venas. ¡Sal del armario ya!',
                '✂️ Te falta el kit de tijeras y ya tienes el pack completo.',
                '🌈 Tu radar está a tope. Te gusta la "comodidad" y lo sabes.',
                '💖 Ya no puedes ocultarlo más, ¡tu estilo te delata!',
                '🧜‍♀️ Eres la sirenita del grupo, ¡qué divinidad!'
            ],
            g4: [
                '🏳️‍🌈 ¡Súper Lesbiana! Eres la reina del orgullo. 👑',
                '👑 La corona de diamantes te queda espectacular.',
                '🌈 ¡FANTASÍA TOTAL! Brillas más que una bola de discoteca.',
                '🌟 Eres oficialmente el icono LGTB del grupo.',
                '🎭 ¡Arriba las banderas! Eres puro espectáculo.'
            ]
        };

        const comments = isFeminine ? commentsFeminine : commentsMasculine;

        let comment = '';
        if (percentage < 20) comment = comments.g1[Math.floor(Math.random() * comments.g1.length)];
        else if (percentage < 55) comment = comments.g2[Math.floor(Math.random() * comments.g2.length)];
        else if (percentage < 85) comment = comments.g3[Math.floor(Math.random() * comments.g3.length)];
        else comment = comments.g4[Math.floor(Math.random() * comments.g4.length)];


        const content = `👤 USUARIO: ${getDisplayNumber(realVictim, participants)}\n📊 NIVEL: ${percentage}%\n\n${comment}`;

        const sender = m.sender || m.key.participant || m.participant || chat;
        const text = style.createCard(title, content, 'Detector Arcoíris');

        await professionalResponse(sock, chat, text, [victim, realVictim, sender], { quoted: m });
    }
};
