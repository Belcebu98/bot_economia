const { getCleanNumber, getTarget, getDisplayNumber, getCachedMetadata, professionalResponse } = require('../../utils/group');
const style = require('../../utils/style');

/**
 * Generador de comandos de "Trolleo" por porcentaje.
 */
const createTrollCommand = (name, title, emoji, comments, aliases = []) => ({
    name,
    aliases,
    description: `Calcula el nivel de ${name} de alguien`,
    async execute(sock, m, args) {
        const chat = m.key.remoteJid;
        let victim = getTarget(m);

        let participants = [];
        if (chat.endsWith('@g.us')) {
            const meta = await getCachedMetadata(sock, chat);
            participants = meta?.participants || [];
        }

        // --- 🔎 RESOLUCIÓN DE IDENTIDAD (LID -> PN) ---
        const { resolveJid } = require('../../utils/db');
        let realVictim = resolveJid(victim);
        if (realVictim.endsWith('@lid') && participants.length > 0) {
            const p = participants.find(p => p.lid === realVictim || p.id === realVictim);
            if (p && p.id.endsWith('@s.whatsapp.net')) realVictim = p.id;
        }

        // m.body ya está inyectado desde index.js
        const usedCommand = m.body.slice(1).trim().split(' ')[0].toLowerCase();

        // Determinar género (si termina en 'a' o 'as' suele ser femenino)
        const isFeminine = usedCommand.endsWith('a') || usedCommand.endsWith('as');

        let finalTitle = title;
        if (isFeminine && title.endsWith('o')) {
            finalTitle = title.slice(0, -1) + 'a';
        } else if (isFeminine && title.endsWith('ón')) {
            finalTitle = title.slice(0, -2) + 'ona';
        } else if (isFeminine && title.endsWith('os')) {
            finalTitle = title.slice(0, -2) + 'as';
        }

        const percentage = Math.floor(Math.random() * 101);
        let comment = '';
        if (percentage < 30) comment = comments[0];
        else if (percentage < 70) comment = comments[1];
        else comment = comments[2];



        const content = `👤 USUARIO: ${getDisplayNumber(realVictim, participants)}\n📊 NIVEL: ${percentage}%\n\n${comment}`;

        const sender = m.sender || m.key.participant || m.participant || chat;
        const text = style.createCard(`Test de ${finalTitle} ${emoji}`, content, '');

        await professionalResponse(sock, chat, text, [victim, realVictim, sender], { quoted: m });
    }
});

module.exports = [
    createTrollCommand('aborteras', 'abortera', '🤰', ['Tranquila, no pasa nada.', 'Cuidado con lo que haces...', '¡ASESINA DE CUNAS! 💀']),
    createTrollCommand('adictos', 'adicto', '💉', ['Solo lo pruebas los findes.', 'Ya estás enganchado.', '¡CENTRO DE REHABILITACIÓN YA! 🏥'], ['adicta', 'adicto']),
    createTrollCommand('babosos', 'baboso', '🤤', ['Eres respetuoso.', 'Un poco pesado ya eres.', '¡LIMPIATE LA BABA, SALIDO! 💦'], ['babosa']),
    createTrollCommand('borrachos', 'borracho', '🍺', ['Te bebes un agua y te mareas.', 'Hoy te lías seguro.', '¡MÍRALO, NO SABE NI ANDAR! 🥴'], ['borracha']),
    createTrollCommand('cagon', 'cagón', '💩', ['Valiente.', 'Te tiemblan las piernas.', '¡SE HA CAGADO ENCIMA! 🧻'], ['cagona']),
    createTrollCommand('carroneros', 'carroñero', '🦅', ['Comes de menú.', 'Aprovechas las sobras.', '¡BUSCANDO EN LA BASURA ESTÁS! 🗑️'], ['carronera', 'carroñera', 'carroñero']),
    createTrollCommand('castrar', 'castrado', '✂️', ['Todo en orden.', 'Te falta un aire.', '¡EUNUCO CONFIRMADO! 🥚'], ['castrada']),
    createTrollCommand('folladores', 'follador', '🔥', ['Vírgen nivel experto.', 'Algún día ocurrirá.', '¡EL REY DE LA CAMA! 🧊'], ['folladora']),
    createTrollCommand('friendzone', 'friendzone', '💔', ['Hay esperanza.', 'Solo como amigos...', '¡SOLDADO CAÍDO! F EN EL CHAT. 🪖']),
    createTrollCommand('frikis', 'friki', '🤓', ['Persona normal.', 'Ves demasiado anime.', '¡NO SABES LO QUE ES UNA DUCHA! 🚿'], ['frikia', 'friki']),
    createTrollCommand('gordo', 'gordo', '🍔', ['Estás fino.', 'Cuidado con el pan.', '¡EL BOTÓN DEL PANTALÓN VA A EXPLOTAR! 💥'], ['gorda']),
    createTrollCommand('huevones', 'huevón', '🥚', ['Activo.', 'Un poco vago.', '¡TIENES LOS HUEVOS POR EL SUELO! 🐢'], ['huevona']),
    createTrollCommand('infiel', 'infiel', '🐍', ['Fiel como un perro.', 'Has mirado a otro lado.', '¡PEOR QUE JUDAS! 🗡️'], ['infiela', 'infiel']),
    createTrollCommand('lloron', 'llorón', '😭', ['Fuerte como una roca.', 'Se te saltan las lágrimas.', '¡DAME UN PAÑUELO PARA ESTA NENA! 🍼'], ['llorona']),
    createTrollCommand('masturbadora', 'masturbadora', '👋', ['Manos limpias.', 'Un ratito a solas.', '¡TIENES CALLOS EN LAS MANOS! 🧴'], ['masturbador']),
    createTrollCommand('mentirosas', 'mentirosa', '🤥', ['Dices la verdad.', 'Un poco exagerada.', '¡PINOCHO ES TU HERMANO! 🪵'], ['mentiroso']),
    createTrollCommand('maltratadores', 'maltratador', '👊', ['Un ángel.', 'Cuidado con esa mano.', '¡A LA CÁRCEL DIRECTO! 🚔'], ['maltratadora']),
    createTrollCommand('otaku', 'otaku', '⛩️', ['Antianime.', 'Ves One Piece.', '¡HUELES A CONVENCIÓN DE ANIME! 🤢']),
    createTrollCommand('payasos', 'payaso', '🤡', ['Serio.', 'Graciosillo.', '¡EL CIRCO TE ESTÁ BUSCANDO! 🎪'], ['payasa']),
    createTrollCommand('pescanova', 'pescanova', '🐟', ['Fresco.', 'Hueles a mar.', '¡CONGELADO Y POR LAS RAMAS! ❄️']),
    createTrollCommand('psicopata', 'psicopata', '🔪', ['Sano mentalmente.', 'Miedo me das.', '¡HANNIBAL LECTER SE QUEDA CORTO! 🩸'], ['psicopata']),
    createTrollCommand('pickme', 'pickme', '🙋', ['Personalidad propia.', 'Buscas atención.', '¡ALGUIEN QUE LE HAGA CASO POR FAVOR! 📢']),
    createTrollCommand('puta', 'puta', '👠', ['De su casa.', 'Le gusta la noche.', '¡LA ESQUINA ES TUYA! 🔦'], ['puto']),
    createTrollCommand('rata', 'rata', '🐀', ['Generoso.', 'Suelta la pasta.', '¡TE COBRAS HASTA LOS SALUDOS! 🧀'], ['rato']),
    createTrollCommand('toxicos', 'tóxico', '☢️', ['Pura paz.', 'Celoso un rato.', '¡ERES PEOR QUE CHERNOBYL! ☣️'], ['toxica']),
    createTrollCommand('trans', 'trans', '🏳️‍⚧️', ['Cisgénero.', 'En transición.', '¡NUEVA IDENTIDAD DESBLOQUEADA! ✨']),
    createTrollCommand('vagos', 'vago', '🛌', ['Trabajador.', 'Mañana lo haces.', '¡NO TE MUEVES NI AUNQUE SE QUEME LA CASA! 🔥'], ['vaga']),
    createTrollCommand('virgen', 'virgen', '👼', ['Ya has pecado.', 'Te falta calle.', '¡TU HIMEN ESTÁ BLINDADO! 🛡️']),
    createTrollCommand('yonkie', 'yonkie', '💊', ['Limpio.', 'Una raya no es nada.', '¡VENDE EL COBRE PARA LA DOSIS! ⚡'], ['yonki']),
    createTrollCommand('zorra', 'zorra', '🦊', ['Santa.', 'Pillina.', '¡EL BOSQUE SE TE QUEDA PEQUEÑO! 🌲'], ['zorro'])
];
