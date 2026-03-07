const { getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');
const { resolveJid } = require('../../utils/db');

module.exports = {
    name: 'goticas',
    aliases: ['gotica', 'goth', 'gotico', 'emo'],
    description: 'Calcula el nivel de gótico/a de alguien',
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

        const isMasculine = usedCommand === 'gotico' || usedCommand === 'emo';
        const title = isMasculine ? 'Test de Gótico' : 'Test de Gótica';

        const percentage = Math.floor(Math.random() * 101);

        const commentsFeminine = {
            g1: [
                '🍭 Eres más de Disney Channel que de The Cure... ¡Puro brillo! ✨',
                '🌈 Tu armario tiene más colores que un arcoíris. Gótica Nivel: 0.',
                '🦄 ¿Gótica tú? Si duermes con un peluche de Hello Kitty.',
                '💖 Eres un "cupcake" andante. Lo más oscuro que tienes es el chocolate.',
                '🎀 Tu nivel de oscuridad es equiparable al de un Teletubbie.'
            ],
            g2: [
                '🕯️ Te pusiste delineador negro una vez y ya te crees alternativa. Falta actitud. 🖤',
                '🥀 Eres gótica de Instagram, solo para las fotos.',
                '🖤 Te gusta el negro porque adelgaza, no por la cultura.',
                '💿 Escuchas a Billie Eilish y ya crees que invocas demonios.',
                '🕯️ Posees una vela negra, pero te da miedo encenderla.'
            ],
            g3: [
                '蝙 ¡Cuidado! Si te acercas, empieza a sonar Evanescence de fondo. Muy top. 🔥',
                '⛓️ Tienes más cadenas que un taller mecánico. Vas por buen camino.',
                '🦇 Tu lista de Spotify empieza a dar miedo. Buen nivel.',
                '🌙 Te gusta pasear por cementerios y el olor a incienso. Respetable.',
                '🕷️ Ya has empezado a odiar el sol de forma sincera.'
            ],
            g4: [
                '💀 REINA DE LAS TINIEBLAS. Tu ropa es más negra que mi futuro y vives en un cementerio. 🧟‍♀️',
                '⚰️ Tienes el carnet de socia del Inframundo. ¡Vaya estilo!',
                '💀 Si te cortas, te sale tinta de calamar. Oscuridad total.',
                '🦇 Los murciélagos te piden autógrafos por la calle.',
                '🏚️ Tu casa parece el escenario de una película de Tim Burton.'
            ],
            g5: [
                '🧛‍♀️ NIVEL MORTICIA ADDAMS. Duermes en un ataúd, bebes Monster y no has visto el sol en décadas. 🌑',
                '⚰️ El mismísimo Drácula te tiene miedo. Eres la oscuridad hecha persona.',
                '🌑 Eres un agujero negro de estilo gótico. Nada escapa a tu sombra.',
                '🧛‍♀️ Tu piel es tan blanca que brillas en la oscuridad.',
                '🕯️ Has alcanzado la iluminación... pero en negro.'
            ]
        };

        const commentsMasculine = {
            g1: [
                '🍭 Eres un sol de persona. Demasiada luz para ser gótico. ✨',
                '🌈 Tu camiseta más oscura es azul marina. Nivel: 0.',
                '🕶️ Te pones gafas de sol para ir a misa. Cero oscuridad.',
                '💖 Eres un "soft boy". Lo más gordo que escuchas es a Camilo.',
                '🎀 Te da miedo la oscuridad y duermes con la luz del pasillo encendida.'
            ],
            g2: [
                '🕯️ Te has dejado el flequillo largo y ya te crees Emo. 🖤',
                '💿 Escuchas My Chemical Romance una vez al año.',
                '🔌 Te gusta la electrónica "oscura", pero solo para bailar.',
                '🌑 Tienes una sudadera negra con Batman. Casi, pero no.',
                '🕯️ Te has comprado un libro de Edgar Allan Poe pero no has pasado de la portada.'
            ],
            g3: [
                '🦇 ¡Cuidado! Ya te estás pareciendo al cuervo. 🔥',
                '⛓️ Llevas pinchos en la muñequera, vas en serio.',
                '🦇 Sabes quién es Robert Smith y no te ríes.',
                '🌙 Te gusta el silencio de la noche y las calaveras.',
                '🕷️ Ya odias el reggaeton apasionadamente.'
            ],
            g4: [
                '💀 SEÑOR DE LAS SOMBRAS. Eres la pesadilla de tus vecinos. 🧛‍♂️',
                '⚰️ Tienes el carnet VIP de la sala gótica más chunga.',
                '💀 Tu alma es un pozo de petróleo. Oscuridad pura.',
                '🦇 Las sombras te saludan al pasar.',
                '🏚️ Tu cuarto es un mausoleo.'
            ],
            g5: [
                '🧛‍♂️ NIVEL NOSFERATU. No reflejas en los espejos y bebes sangre de unicornio. 🌑',
                '⚰️ El Cuervo te pide consejos de moda.',
                '🌑 Eres la noche misma transformada en kani oscuro.',
                '🧛‍♂️ Te alimentas de la tristeza de los demás. Máximo nivel.',
                '🕯️ Eres el mismísimo rey de Halloween.'
            ]
        };

        const currentComments = isMasculine ? commentsMasculine : commentsFeminine;

        let result = '';
        if (percentage < 20) result = currentComments.g1[Math.floor(Math.random() * currentComments.g1.length)];
        else if (percentage < 45) result = currentComments.g2[Math.floor(Math.random() * currentComments.g2.length)];
        else if (percentage < 75) result = currentComments.g3[Math.floor(Math.random() * currentComments.g3.length)];
        else if (percentage < 95) result = currentComments.g4[Math.floor(Math.random() * currentComments.g4.length)];
        else result = currentComments.g5[Math.floor(Math.random() * currentComments.g5.length)];


        const content = `👤 USUARIO: ${getDisplayNumber(realVictim, participants)}\n📊 NIVEL GOTH: ${percentage}%\n📝 VEREDICTO: ${result}`;
        const text = style.createCard(title, content);

        const sender = m.sender || m.key.participant || m.participant || chat;
        await professionalResponse(sock, chat, text, [victim, realVictim, sender], { quoted: m });
    }
};
