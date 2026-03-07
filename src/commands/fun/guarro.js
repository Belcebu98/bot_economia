const { getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');
const { resolveJid } = require('../../utils/db');

module.exports = {
    name: 'guarro',
    aliases: ['guarra', 'puerco', 'puerca', 'cochino', 'cochina'],
    description: 'Calcula el nivel de guarrería de alguien',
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

        // Determinar género basado en el comando usado
        const isFeminine = usedCommand.endsWith('a');
        const title = isFeminine ? 'Test de Guarra' : 'Test de Guarro';

        const percentage = Math.floor(Math.random() * 101);

        const commentsMasculine = {
            g1: [
                '🧼 Eres más limpio que un quirófano.',
                '✨ Hueles a flores silvestres recién cortadas.',
                '🚿 El agua y el jabón son tus mejores amigos.',
                '🧼 Impecable, ni una mancha de polvo.',
                '🧤 Eres el Don Limpio del grupo.'
            ],
            g2: [
                '👕 Te duchas a diario, vas bien.',
                '🧼 Un nivel de higiene aceptable.',
                '✅ No hueles mal, pero tampoco a colonia cara.',
                '👕 Te cambias de calzoncillos cada día, un logro.',
                '🚿 Mantienes el tipo.'
            ],
            g3: [
                '🤢 Empiezas a oler un poco a cerrao.',
                '🧦 Esos calcetines llevan 3 días puestos.',
                '🚮 Te vendría bien una ducha de 2 horas.',
                '🤢 Un poco guarrete sí que eres.',
                '🧼 El jabón es tu enemigo natural.'
            ],
            g4: [
                '🐷 ¡MENUDA CERDADA! Tienes mugre hasta en las orejas.',
                '🤮 Hueles a alcantarilla en verano.',
                '🪰 Las moscas te siguen allá donde vas.',
                '🧀 Tus pies fabrican queso de cabrales.',
                '🆘 La higiene no está en tu vocabulario.'
            ],
            g5: [
                '🌋 ¡NIVEL SHREK! Eres el rey de la pocilga.',
                '🦨 Una mofeta a tu lado huele a Chanel Nº5.',
                '🏜️ ¿Agua? ¿Qué es eso? ¿Se come?',
                '🏆 Has ganado el premio al más guarro del año.',
                '💀 Han tenido que desalojar el barrio por tu olor.'
            ]
        };

        const commentsFeminine = {
            g1: [
                '🧼 Eres más limpia que un quirófano.',
                '✨ Hueles a flores silvestres recién cortadas.',
                '🚿 El agua y el jabón son tus mejores amigos.',
                '🧼 Impecable, ni una mancha de polvo.',
                '🧤 Eres la Doña Limpia del grupo.'
            ],
            g2: [
                '👕 Te duchas a diario, vas bien.',
                '🧼 Un nivel de higiene aceptable.',
                '✅ No hueles mal, pero tampoco a colonia cara.',
                '👕 Te cambias la ropa interior cada día, un logro.',
                '🚿 Mantienes el tipo.'
            ],
            g3: [
                '🤢 Empiezas a oler un poco a cerrao.',
                '🧦 Esa ropa lleva 3 días puesta.',
                '🚮 Te vendría bien una ducha de 2 horas.',
                '🤢 Un poco guarrete sí que eres.',
                '🧼 El jabón es tu enemigo natural.'
            ],
            g4: [
                '🐷 ¡MENUDA CERDADA! Tienes mugre hasta en las orejas.',
                '🤮 Hueles a alcantarilla en verano.',
                '🪰 Las moscas te siguen allá donde vas.',
                '🧀 Tus pies fabrican queso de cabrales.',
                '🆘 La higiene no está en tu vocabulario.'
            ],
            g5: [
                '🌋 ¡NIVEL SHREK! Eres la reina de la pocilga.',
                '🦨 Una mofeta a tu lado huele a Chanel Nº5.',
                '🏜️ ¿Agua? ¿Qué es eso? ¿Se come?',
                '🏆 Has ganado el premio a la más guarra del año.',
                '💀 Han tenido que desalojar el barrio por tu olor.'
            ]
        };

        const comments = isFeminine ? commentsFeminine : commentsMasculine;

        let result = '';
        if (percentage < 20) result = comments.g1[Math.floor(Math.random() * comments.g1.length)];
        else if (percentage < 45) result = comments.g2[Math.floor(Math.random() * comments.g2.length)];
        else if (percentage < 75) result = comments.g3[Math.floor(Math.random() * comments.g3.length)];
        else if (percentage < 95) result = comments.g4[Math.floor(Math.random() * comments.g4.length)];
        else result = comments.g5[Math.floor(Math.random() * comments.g5.length)];


        const content = `👤 USUARIO: ${getDisplayNumber(realVictim, participants)}\n📊 NIVEL: ${percentage}%\n📝 VEREDICTO: ${result}`;
        const text = style.createCard(title, content);

        const sender = m.sender || m.key.participant || m.participant || chat;
        await professionalResponse(sock, chat, text, [victim, realVictim, sender], { quoted: m });
    }
};
